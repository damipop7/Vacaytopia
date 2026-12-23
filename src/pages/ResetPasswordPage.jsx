/**
 * /reset-password — where the "Forgot password?" email link lands.
 *
 * Supabase signs the visitor in from the link (detectSessionInUrl reads the
 * #access_token… hash), so with a session we ask for the new password and save it
 * with updateUser. An expired or reused link arrives as #error=…; no session at
 * all means the link is gone, so offer to send a new one.
 */
import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuthStore } from '../store/authStore'
import { readResetLinkError, validateNewPassword, MIN_PASSWORD_LENGTH } from '../lib/passwordReset'
import VtopiaLogo from '../components/ui/VtopiaLogo'

export default function ResetPasswordPage() {
  const navigate    = useNavigate()
  const user        = useAuthStore(s => s.user)
  const authLoading = useAuthStore(s => s.loading)
  const updatePassword = useAuthStore(s => s.updatePassword)

  // read once: Supabase clears the hash after it handles the link
  const [linkError] = useState(() => readResetLinkError(window.location.hash))
  const [password, setPassword] = useState('')
  const [confirm,  setConfirm]  = useState('')
  const [error,    setError]    = useState('')
  const [saving,   setSaving]   = useState(false)
  const [done,     setDone]     = useState(false)

  useEffect(() => {
    if (!done) return
    const t = setTimeout(() => navigate('/browse', { replace: true }), 1500)
    return () => clearTimeout(t)
  }, [done, navigate])

  async function save(e) {
    e.preventDefault()
    setError('')
    const problem = validateNewPassword(password, confirm)
    if (problem) return setError(problem)
    setSaving(true)
    try {
      await updatePassword(password)
      setDone(true)
    } catch (err) {
      setError(err.message || 'Couldn’t save your new password. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  let body
  if (!linkError && authLoading) {
    body = <p className="text-gray-400 text-sm text-center animate-pulse">Checking your reset link…</p>
  } else if (linkError || !user) {
    body = (
      <div className="text-center">
        <h1 className="font-display font-bold text-xl text-[#0D1B3E] mb-2">Reset link not valid</h1>
        <p className="text-gray-500 text-sm mb-6">
          {linkError || 'This reset link has expired or was already used.'} Ask for a new one from the sign-in page.
        </p>
        <Link to="/auth" state={{ tab: 'login' }} className="btn-primary inline-block">Send a new link</Link>
      </div>
    )
  } else if (done) {
    body = (
      <div className="text-center" role="status">
        <h1 className="font-display font-bold text-xl text-[#0D1B3E] mb-2">Password updated</h1>
        <p className="text-gray-500 text-sm">You’re signed in. Taking you to Browse…</p>
      </div>
    )
  } else {
    body = (
      <form onSubmit={save} noValidate>
        <h1 className="font-display font-bold text-xl text-[#0D1B3E] mb-1 text-center">Set a new password</h1>
        <p className="text-gray-400 text-sm mb-6 text-center">for {user.email}</p>

        {error && (
          <div role="alert" className="bg-red-50 border border-red-200 text-red-700 rounded-[9px] px-4 py-2.5 text-sm mb-4">
            {error}
          </div>
        )}

        <label htmlFor="new-password" className="block text-[11px] font-bold text-gray-400 mb-1 uppercase tracking-wide">New password</label>
        <input id="new-password" className="input-field mb-3" type="password" autoComplete="new-password"
          placeholder={`Min. ${MIN_PASSWORD_LENGTH} characters`} value={password} onChange={e => setPassword(e.target.value)} />

        <label htmlFor="confirm-password" className="block text-[11px] font-bold text-gray-400 mb-1 uppercase tracking-wide">Confirm new password</label>
        <input id="confirm-password" className="input-field mb-5" type="password" autoComplete="new-password"
          value={confirm} onChange={e => setConfirm(e.target.value)} />

        <button type="submit" disabled={saving}
          className="btn-primary w-full disabled:opacity-60 disabled:cursor-not-allowed disabled:transform-none">
          {saving ? 'Saving…' : 'Save new password'}
        </button>
      </form>
    )
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-12 bg-gradient-to-br from-blue-50 via-white to-amber-50/30">
      <div className="w-full max-w-md bg-white rounded-card border border-blue-brand/10 p-6 md:p-10 shadow-[0_4px_24px_-4px_rgba(3,70,148,0.10)]">
        <div className="flex justify-center mb-7"><VtopiaLogo size="lg" variant="dark" /></div>
        {body}
      </div>
    </div>
  )
}
