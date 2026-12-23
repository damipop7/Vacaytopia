/**
 * Email sign-up with "Confirm email" on: signUp() returns no session, so the
 * page must say "check your inbox" instead of navigating to /interests (which
 * is protected and bounced new users back to a blank /auth form).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { signupOutcome, isFreshAccount, NEW_ACCOUNT_WINDOW_MS, authLinkError } from '../lib/authFlow'

// ── Pure helpers ──────────────────────────────────────────────────────────────

describe('signupOutcome', () => {
  it('is signed-in when a session comes back', () => {
    expect(signupOutcome({ user: { id: 'u', identities: [{}] }, session: { access_token: 't' } })).toBe('signed-in')
  })
  it('is confirm-email when the user exists but there is no session', () => {
    expect(signupOutcome({ user: { id: 'u', identities: [{ provider: 'email' }] }, session: null })).toBe('confirm-email')
  })
  it('is already-registered when Supabase returns a user with no identities', () => {
    expect(signupOutcome({ user: { id: 'u', identities: [] }, session: null })).toBe('already-registered')
  })
  it('defaults to confirm-email for an empty result', () => {
    expect(signupOutcome(undefined)).toBe('confirm-email')
    expect(signupOutcome({ user: { id: 'u' }, session: null })).toBe('confirm-email')
  })
})

describe('isFreshAccount', () => {
  const now = Date.parse('2026-12-23T12:00:00Z')
  const ago = ms => new Date(now - ms).toISOString()

  it('is true for an account created a moment ago (Google)', () => {
    expect(isFreshAccount({ created_at: ago(30_000) }, now)).toBe(true)
  })
  it('is true for an old sign-up whose email was just confirmed', () => {
    expect(isFreshAccount({ created_at: ago(60 * 60_000), email_confirmed_at: ago(10_000) }, now)).toBe(true)
  })
  it('is false for an existing account', () => {
    expect(isFreshAccount({ created_at: ago(86_400_000), email_confirmed_at: ago(86_400_000) }, now)).toBe(false)
  })
  it('is false right at the window edge, for bad dates, and for no user', () => {
    expect(isFreshAccount({ created_at: ago(NEW_ACCOUNT_WINDOW_MS) }, now)).toBe(false)
    expect(isFreshAccount({ created_at: 'not a date' }, now)).toBe(false)
    expect(isFreshAccount(null, now)).toBe(false)
  })
})

describe('authLinkError', () => {
  it('is null for a normal callback URL', () => {
    expect(authLinkError('?code=abc', '')).toBeNull()
    expect(authLinkError('', '#access_token=x&type=signup')).toBeNull()
  })
  it('explains expired or used confirmation links (hash or query)', () => {
    expect(authLinkError('', '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired'))
      .toMatch(/expired or was already used/i)
    expect(authLinkError('?error=access_denied&error_description=Email%20link%20is%20invalid', ''))
      .toMatch(/expired or was already used/i)
  })
  it('passes other provider errors through', () => {
    expect(authLinkError('?error=access_denied&error_description=User+denied+access', '')).toBe('User denied access')
  })
})

// ── AuthPage ─────────────────────────────────────────────────────────────────

const store = {
  user: null,
  loading: false,
  signUp: vi.fn(),
  signIn: vi.fn(),
  signInWithIdToken: vi.fn(),
  resendConfirmation: vi.fn(),
}

vi.mock('../store/authStore', () => ({
  useAuthStore: sel => (typeof sel === 'function' ? sel(store) : store),
}))

const { default: AuthPage } = await import('../pages/AuthPage')

function renderAuth() {
  // Stub Google Identity Services so the page doesn't inject a script
  window.google = { accounts: { id: { initialize: vi.fn(), renderButton: vi.fn() } } }
  return render(
    <MemoryRouter initialEntries={['/auth']}>
      <Routes>
        <Route path="/auth" element={<AuthPage />} />
        <Route path="/interests" element={<div>INTERESTS PAGE</div>} />
      </Routes>
    </MemoryRouter>
  )
}

function fillAndSubmit() {
  fireEvent.change(screen.getByPlaceholderText('Alex'), { target: { value: 'Test' } })
  fireEvent.change(screen.getByPlaceholderText('you@email.com'), { target: { value: 'new@example.com' } })
  fireEvent.change(screen.getByPlaceholderText('Min. 8 characters'), { target: { value: 'longenough' } })
  fireEvent.click(screen.getByRole('button', { name: /create my account/i }))
}

describe('AuthPage email sign-up', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    sessionStorage.clear()
  })

  it('shows "check your inbox" when confirmation is required, and does not navigate', async () => {
    store.signUp.mockResolvedValue({ user: { id: 'u', identities: [{}] }, session: null })
    renderAuth()
    fillAndSubmit()

    expect(await screen.findByText('Check your inbox')).toBeInTheDocument()
    expect(screen.getByText('new@example.com')).toBeInTheDocument()
    expect(screen.queryByText('INTERESTS PAGE')).not.toBeInTheDocument()
    expect(sessionStorage.getItem('vtopia_onboarding_interests')).toBeNull()
  })

  it('resends the confirmation email to the same address', async () => {
    store.signUp.mockResolvedValue({ user: { id: 'u', identities: [{}] }, session: null })
    store.resendConfirmation.mockResolvedValue()
    renderAuth()
    fillAndSubmit()

    fireEvent.click(await screen.findByRole('button', { name: /resend the email/i }))
    await waitFor(() => expect(store.resendConfirmation).toHaveBeenCalledWith('new@example.com'))
    expect(await screen.findByRole('button', { name: /sent/i })).toBeDisabled()
  })

  it('shows the resend error and lets the person try again', async () => {
    store.signUp.mockResolvedValue({ user: { id: 'u', identities: [{}] }, session: null })
    store.resendConfirmation.mockRejectedValue(new Error('Too many requests'))
    renderAuth()
    fillAndSubmit()

    fireEvent.click(await screen.findByRole('button', { name: /resend the email/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Too many requests')
    expect(screen.getByRole('button', { name: /resend the email/i })).toBeEnabled()
  })

  it('"use a different email" returns to the form', async () => {
    store.signUp.mockResolvedValue({ user: { id: 'u', identities: [{}] }, session: null })
    renderAuth()
    fillAndSubmit()

    fireEvent.click(await screen.findByRole('button', { name: /use a different email/i }))
    expect(screen.getByRole('button', { name: /create my account/i })).toBeInTheDocument()
  })

  it('goes to /interests when sign-up returns a session', async () => {
    store.signUp.mockResolvedValue({ user: { id: 'u', identities: [{}] }, session: { access_token: 't' } })
    renderAuth()
    fillAndSubmit()

    expect(await screen.findByText('INTERESTS PAGE')).toBeInTheDocument()
  })

  it('an already-registered email gets the same inbox screen (no account-existence leak)', async () => {
    store.signUp.mockResolvedValue({ user: { id: 'u', identities: [] }, session: null })
    renderAuth()
    fillAndSubmit()

    expect(await screen.findByText('Check your inbox')).toBeInTheDocument()
    expect(screen.queryByText(/already exists/i)).not.toBeInTheDocument()
    // the way to Sign in is always offered, for everyone
    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }))
    expect(screen.getByRole('button', { name: /^sign in →$/i })).toBeInTheDocument()
  })
})
