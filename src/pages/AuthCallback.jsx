import { useEffect, useRef, useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { ONBOARD_INTERESTS_KEY } from '../lib/appUrl'
import { isFreshAccount, authLinkError, CALLBACK_TIMEOUT_MS } from '../lib/authFlow'
import BrandMark from '../components/ui/BrandMark'

function routeAfterAuth(session, navigate) {
  if (!session?.user) return
  // New Google account, or an email sign-up whose confirmation link was just clicked
  if (isFreshAccount(session.user)) {
    sessionStorage.setItem(ONBOARD_INTERESTS_KEY, '1')
    navigate('/interests', { replace: true })
  } else {
    const savedFrom = sessionStorage.getItem('vtopia_oauth_from')
    sessionStorage.removeItem('vtopia_oauth_from')
    navigate(savedFrom || '/browse', { replace: true })
  }
}

export default function AuthCallback() {
  const navigate = useNavigate()
  const routedRef = useRef(false)
  // An expired / already-used link arrives with an error and never yields a session
  const [failure, setFailure] = useState(() =>
    typeof window === 'undefined' ? null : authLinkError(window.location.search, window.location.hash))

  useEffect(() => {
    if (failure) return undefined
    const go = session => {
      if (routedRef.current || !session) return
      routedRef.current = true
      routeAfterAuth(session, navigate)
    }

    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN' && session) go(session)
      if (event === 'SIGNED_OUT') navigate('/auth', { replace: true })
    })

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) go(session)
    })

    // Never leave someone on the spinner: offer a way out if no session arrives
    const timer = setTimeout(() => {
      if (!routedRef.current) setFailure('We couldn’t finish signing you in. The link may have expired.')
    }, CALLBACK_TIMEOUT_MS)

    return () => {
      clearTimeout(timer)
      authListener.subscription.unsubscribe()
    }
  }, [navigate, failure])

  if (failure) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4" style={{ background: 'var(--bg)' }}>
        <div role="alert" className="bg-white rounded-card border border-blue-brand/10 p-8 max-w-sm w-full text-center">
          <div className="text-3xl mb-3 flex justify-center"><BrandMark /></div>
          <h1 className="text-lg font-bold text-blue-brand mb-2">Sign-in link problem</h1>
          <p className="text-sm text-gray-500 mb-6">{failure}</p>
          <Link to="/auth" replace className="btn-primary w-full inline-block text-sm">Go to sign in</Link>
        </div>
      </div>
    )
  }

  return (
    <div
      className="min-h-screen flex items-center justify-center"
      style={{ background: 'var(--bg)' }}
    >
      <div className="text-center">
        <div className="text-3xl mb-3 flex justify-center">
          <BrandMark />
        </div>
        <div className="text-sm text-gray-400">Signing you in...</div>
        <div className="mt-4 flex justify-center gap-1">
          {[0, 1, 2].map(i => (
            <div
              key={i}
              className="w-2 h-2 bg-blue-brand rounded-full animate-bounce"
              style={{ animationDelay: `${i * 0.15}s` }}
            />
          ))}
        </div>
      </div>
    </div>
  )
}