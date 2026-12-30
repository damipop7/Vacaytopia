import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuthStore } from '../../store/authStore'
import { supabase } from '../../lib/supabase'
import { getAuthCallbackUrl } from '../../lib/appUrl'
import { exportMyData, exportFileName, downloadJson, deleteMyAccount, clearDeviceData } from '../../lib/accountData'

// Profile → Account. Every control here does what it says (the old tab had
// toggles that saved nothing and buttons with no handler). What we store is
// listed in docs/legal/data-inventory.md and on /privacy.

const card = 'bg-white rounded-card border border-blue-brand/10 p-6'
const h2 = 'font-display font-bold text-lg text-navy mb-4'

function EmailRow({ user }) {
  const [open, setOpen] = useState(false)
  const [email, setEmail] = useState('')
  const [state, setState] = useState({ busy: false, msg: '', error: '' })

  const submit = async e => {
    e.preventDefault()
    const next = email.trim()
    if (!/^\S+@\S+\.\S+$/.test(next)) return setState({ busy: false, msg: '', error: 'Enter a valid email address.' })
    if (next.toLowerCase() === (user?.email ?? '').toLowerCase()) return setState({ busy: false, msg: '', error: "That's already your email." })
    setState({ busy: true, msg: '', error: '' })
    const { error } = await supabase.auth.updateUser({ email: next }, { emailRedirectTo: getAuthCallbackUrl() })
    if (error) return setState({ busy: false, msg: '', error: error.message || 'Could not change your email.' })
    setState({ busy: false, error: '', msg: `Check ${next} (and your current inbox) for a link to confirm the change.` })
    setOpen(false)
  }

  return (
    <div className="py-3.5">
      <div className="flex items-center justify-between gap-4">
        <div><div className="font-semibold text-sm text-navy">Email</div><div className="text-xs text-gray-400">{user?.email}</div></div>
        <button type="button" onClick={() => setOpen(o => !o)} className="btn-outline text-xs px-3 py-1.5" aria-expanded={open}>
          {open ? 'Cancel' : 'Change'}
        </button>
      </div>
      {open && (
        <form onSubmit={submit} className="mt-3 flex flex-wrap gap-2">
          <label htmlFor="new-email" className="sr-only">New email address</label>
          <input id="new-email" type="email" value={email} onChange={e => setEmail(e.target.value)}
            placeholder="New email address" className="input-field flex-1 min-w-[12rem] text-sm" autoComplete="email" />
          <button type="submit" disabled={state.busy} className="btn-primary text-xs px-3 py-1.5">
            {state.busy ? 'Sending…' : 'Send confirmation'}
          </button>
        </form>
      )}
      {state.error && <p role="alert" className="mt-2 text-xs text-red-600">{state.error}</p>}
      {state.msg && <p role="status" className="mt-2 text-xs text-green-700">{state.msg}</p>}
    </div>
  )
}

function PasswordRow({ user }) {
  const requestPasswordReset = useAuthStore(s => s.requestPasswordReset)
  const [state, setState] = useState({ busy: false, msg: '', error: '' })
  const send = async () => {
    setState({ busy: true, msg: '', error: '' })
    try {
      await requestPasswordReset(user.email)
      setState({ busy: false, error: '', msg: `We emailed a reset link to ${user.email}.` })
    } catch (err) {
      setState({ busy: false, msg: '', error: err.message || 'Could not send the reset email.' })
    }
  }
  return (
    <div className="py-3.5">
      <div className="flex items-center justify-between gap-4">
        <div><div className="font-semibold text-sm text-navy">Password</div><div className="text-xs text-gray-400">Get an email with a link to set a new one</div></div>
        <button type="button" onClick={send} disabled={state.busy || !user?.email} className="btn-outline text-xs px-3 py-1.5">
          {state.busy ? 'Sending…' : 'Send reset link'}
        </button>
      </div>
      {state.error && <p role="alert" className="mt-2 text-xs text-red-600">{state.error}</p>}
      {state.msg && <p role="status" className="mt-2 text-xs text-green-700">{state.msg}</p>}
    </div>
  )
}

function DownloadData({ user }) {
  const [state, setState] = useState({ busy: false, msg: '', error: '' })
  const download = async () => {
    setState({ busy: true, msg: '', error: '' })
    try {
      const data = await exportMyData(supabase, user)
      downloadJson(data, exportFileName())
      setState({
        busy: false, error: '',
        msg: data.could_not_load ? `Downloaded. Some parts couldn't load (${data.could_not_load.join(', ')}); email privacy@vtopia.world for those.` : 'Downloaded.',
      })
    } catch (err) {
      setState({ busy: false, msg: '', error: err.message || 'Could not prepare your data.' })
    }
  }
  return (
    <div className="py-3.5">
      <div className="flex items-center justify-between gap-4">
        <div>
          <div className="font-semibold text-sm text-navy">Download my data</div>
          <div className="text-xs text-gray-400">A JSON file with your account, interests, saved places, itineraries, trips, reviews and bookings</div>
        </div>
        <button type="button" onClick={download} disabled={state.busy} className="btn-outline text-xs px-3 py-1.5 flex-shrink-0">
          {state.busy ? 'Preparing…' : 'Download'}
        </button>
      </div>
      {state.error && <p role="alert" className="mt-2 text-xs text-red-600">{state.error}</p>}
      {state.msg && <p role="status" className="mt-2 text-xs text-green-700">{state.msg}</p>}
    </div>
  )
}

function DeleteAccount() {
  const navigate = useNavigate()
  const signOut = useAuthStore(s => s.signOut)
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const [state, setState] = useState({ busy: false, error: '' })
  const ready = typed.trim().toUpperCase() === 'DELETE'

  const confirm = async () => {
    if (!ready) return
    setState({ busy: true, error: '' })
    const res = await deleteMyAccount(supabase)
    if (!res.ok) return setState({ busy: false, error: res.message })
    clearDeviceData()
    try { await signOut() } catch { /* the account is already gone */ }
    navigate('/', { replace: true, state: { notice: 'Your Vtopia account has been deleted.' } })
  }

  return (
    <div className="mt-4 p-4 bg-red-50 rounded-[9px] border border-red-200">
      <div className="flex items-center justify-between gap-4">
        <div>
          <div className="text-sm font-bold text-red-700">Delete account</div>
          <div className="text-xs text-red-700/80">Permanently removes your account, interests, saved places, itineraries, reviews and trip memberships. This can't be undone.</div>
        </div>
        {!open && (
          <button type="button" onClick={() => setOpen(true)} className="text-xs font-semibold text-red-600 border border-red-300 rounded-pill px-3 py-1.5 hover:bg-red-100 transition-colors flex-shrink-0">
            Delete account
          </button>
        )}
      </div>
      {open && (
        <div className="mt-3">
          <label htmlFor="confirm-delete" className="block text-xs text-red-700 mb-1.5">Type <strong>DELETE</strong> to confirm</label>
          <div className="flex flex-wrap gap-2">
            <input id="confirm-delete" value={typed} onChange={e => setTyped(e.target.value)} autoComplete="off"
              className="input-field flex-1 min-w-[10rem] text-sm" />
            <button type="button" onClick={confirm} disabled={!ready || state.busy}
              className="text-xs font-semibold text-white bg-red-600 rounded-pill px-3 py-1.5 disabled:opacity-40">
              {state.busy ? 'Deleting…' : 'Permanently delete'}
            </button>
            <button type="button" onClick={() => { setOpen(false); setTyped(''); setState({ busy: false, error: '' }) }}
              className="text-xs font-semibold text-gray-500 px-3 py-1.5">Cancel</button>
          </div>
        </div>
      )}
      {state.error && <p role="alert" className="mt-2 text-xs text-red-700">{state.error}</p>}
    </div>
  )
}

export default function AccountSettings() {
  const user = useAuthStore(s => s.user)
  return (
    <div className="space-y-4" data-testid="account-settings">
      <div className={card}>
        <h2 className={h2}>Account</h2>
        <div className="divide-y divide-blue-brand/8">
          <EmailRow user={user} />
          <PasswordRow user={user} />
        </div>
      </div>

      <div className={card}>
        <h2 className={h2}>Your data</h2>
        <p className="text-sm text-gray-500 leading-relaxed mb-2">
          We store only what you give us: your account, interest answers, saved places, itineraries, trips, reviews and bookings.
          What you browse, skip or swipe stays in this browser. We never sell your data.{' '}
          <Link to="/privacy" className="text-blue-brand underline">Privacy Policy</Link>
        </p>
        <div className="divide-y divide-blue-brand/8">
          <DownloadData user={user} />
        </div>
        <DeleteAccount />
      </div>
    </div>
  )
}
