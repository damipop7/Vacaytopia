import { getAppOrigin } from './appUrl'

export const MIN_PASSWORD_LENGTH = 8

// Same words whether or not the email has an account, so the form can't be used
// to find out who is signed up.
export const RESET_SENT_MESSAGE =
  'If an account exists for that email, we’ve sent a link to reset your password. Check your inbox (and spam).'

/** Where the emailed link lands. Must be in Supabase Auth → URL Configuration → Redirect URLs. */
export function getResetRedirectUrl() {
  return `${getAppOrigin()}/reset-password`
}

export function validateResetEmail(email) {
  if (!email || !email.trim()) return 'Enter your email above, then tap “Forgot password?”.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return 'Please enter a valid email.'
  return null
}

export function validateNewPassword(password, confirm) {
  if (!password || password.length < MIN_PASSWORD_LENGTH) return `Use at least ${MIN_PASSWORD_LENGTH} characters.`
  if (password !== confirm) return 'The two passwords don’t match.'
  return null
}

/**
 * Supabase puts link problems in the URL hash, e.g.
 * #error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired
 * Returns a sentence for the visitor, or null when the link carried no error.
 */
export function readResetLinkError(hash) {
  const params = new URLSearchParams((hash || '').replace(/^#/, ''))
  if (!params.get('error') && !params.get('error_code')) return null
  if (params.get('error_code') === 'otp_expired') return 'This reset link has expired or was already used.'
  return params.get('error_description') || 'This reset link isn’t valid.'
}
