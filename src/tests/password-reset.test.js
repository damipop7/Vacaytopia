import { describe, it, expect, vi, beforeEach } from 'vitest'

const auth = vi.hoisted(() => ({
  resetPasswordForEmail: vi.fn(),
  updateUser: vi.fn(),
}))
vi.mock('../lib/supabase', () => ({ supabase: { auth } }))

import {
  validateResetEmail, validateNewPassword, readResetLinkError, getResetRedirectUrl,
  RESET_SENT_MESSAGE, MIN_PASSWORD_LENGTH,
} from '../lib/passwordReset'
import { useAuthStore } from '../store/authStore'

beforeEach(() => { auth.resetPasswordForEmail.mockReset(); auth.updateUser.mockReset() })

describe('validateResetEmail', () => {
  it('asks for an email first', () => {
    expect(validateResetEmail('')).toMatch(/enter your email/i)
    expect(validateResetEmail('   ')).toMatch(/enter your email/i)
  })
  it('rejects something that is not an email', () => {
    expect(validateResetEmail('dami')).toMatch(/valid email/i)
    expect(validateResetEmail('a@b')).toMatch(/valid email/i)
  })
  it('accepts an email, with stray spaces', () => {
    expect(validateResetEmail(' someone@example.com ')).toBeNull()
  })
})

describe('validateNewPassword', () => {
  it(`needs at least ${MIN_PASSWORD_LENGTH} characters`, () => {
    expect(validateNewPassword('', '')).toMatch(/at least 8/)
    expect(validateNewPassword('1234567', '1234567')).toMatch(/at least 8/)
  })
  it('needs both boxes to match', () => {
    expect(validateNewPassword('longenough1', 'longenough2')).toMatch(/don.t match/)
  })
  it('accepts a matching, long-enough password', () => {
    expect(validateNewPassword('longenough1', 'longenough1')).toBeNull()
  })
})

describe('readResetLinkError', () => {
  it('no error in a good link', () => {
    expect(readResetLinkError('')).toBeNull()
    expect(readResetLinkError('#access_token=x&type=recovery')).toBeNull()
  })
  it('explains an expired or reused link', () => {
    expect(readResetLinkError('#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired'))
      .toBe('This reset link has expired or was already used.')
  })
  it('passes on any other reason Supabase gives', () => {
    expect(readResetLinkError('#error=server_error&error_description=Something+broke')).toBe('Something broke')
  })
})

describe('requestPasswordReset', () => {
  it('asks Supabase to email a link back to /reset-password', async () => {
    auth.resetPasswordForEmail.mockResolvedValue({ data: {}, error: null })
    await useAuthStore.getState().requestPasswordReset(' someone@example.com ')
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith('someone@example.com', { redirectTo: getResetRedirectUrl() })
    expect(getResetRedirectUrl()).toMatch(/\/reset-password$/)
  })
  it('explains a rate limit', async () => {
    auth.resetPasswordForEmail.mockResolvedValue({ data: null, error: { status: 429, message: 'email rate limit exceeded' } })
    await expect(useAuthStore.getState().requestPasswordReset('a@b.co')).rejects.toThrow(/too many reset requests/i)
  })
  it('the "sent" message does not say whether the account exists', () => {
    expect(RESET_SENT_MESSAGE).toMatch(/^If an account exists/)
  })
})

describe('updatePassword', () => {
  it('saves the new password, and surfaces a refusal', async () => {
    auth.updateUser.mockResolvedValueOnce({ data: {}, error: null })
    await useAuthStore.getState().updatePassword('longenough1')
    expect(auth.updateUser).toHaveBeenCalledWith({ password: 'longenough1' })
    auth.updateUser.mockResolvedValueOnce({ data: null, error: new Error('New password should be different from the old password.') })
    await expect(useAuthStore.getState().updatePassword('longenough1')).rejects.toThrow(/different/)
  })
})
