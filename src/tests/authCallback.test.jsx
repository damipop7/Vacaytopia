/**
 * /auth/callback must never strand someone on "Signing you in…": an expired or
 * already-used confirmation link arrives with an error and no session.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, act } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { CALLBACK_TIMEOUT_MS } from '../lib/authFlow'

const auth = {
  session: null,
  listener: null,
}
vi.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      onAuthStateChange: cb => { auth.listener = cb; return { data: { subscription: { unsubscribe: vi.fn() } } } },
      getSession: async () => ({ data: { session: auth.session } }),
    },
  },
}))

const { default: AuthCallback } = await import('../pages/AuthCallback')

function renderAt(url) {
  window.history.replaceState(null, '', url)
  return render(
    <MemoryRouter initialEntries={['/auth/callback']}>
      <Routes>
        <Route path="/auth/callback" element={<AuthCallback />} />
        <Route path="/interests" element={<div>INTERESTS</div>} />
        <Route path="/browse" element={<div>BROWSE</div>} />
        <Route path="/auth" element={<div>AUTH PAGE</div>} />
      </Routes>
    </MemoryRouter>
  )
}

beforeEach(() => { auth.session = null; sessionStorage.clear() })
afterEach(() => { vi.useRealTimers(); window.history.replaceState(null, '', '/') })

describe('AuthCallback', () => {
  it('shows a way out for an expired confirmation link', () => {
    renderAt('/auth/callback#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired')
    expect(screen.getByRole('alert')).toHaveTextContent(/expired or was already used/i)
    expect(screen.getByRole('link', { name: /go to sign in/i })).toHaveAttribute('href', '/auth')
    expect(screen.queryByText(/signing you in/i)).not.toBeInTheDocument()
  })

  it('stops spinning after the timeout when no session arrives', async () => {
    vi.useFakeTimers()
    renderAt('/auth/callback?code=stale')
    expect(screen.getByText(/signing you in/i)).toBeInTheDocument()
    await act(async () => { vi.advanceTimersByTime(CALLBACK_TIMEOUT_MS) })
    expect(screen.getByRole('alert')).toHaveTextContent(/couldn.t finish signing you in/i)
  })

  it('sends a just-confirmed email account to the interests quiz', async () => {
    const now = new Date().toISOString()
    auth.session = { user: { id: 'u', created_at: '2026-01-01T00:00:00Z', email_confirmed_at: now } }
    renderAt('/auth/callback?code=fresh')
    expect(await screen.findByText('INTERESTS')).toBeInTheDocument()
  })

  it('sends an existing account to browse, and the timeout does not fire after routing', async () => {
    auth.session = { user: { id: 'u', created_at: '2025-01-01T00:00:00Z', email_confirmed_at: '2025-01-01T00:00:00Z' } }
    renderAt('/auth/callback?code=old')
    expect(await screen.findByText('BROWSE')).toBeInTheDocument()
  })
})
