/**
 * Pure helpers for the sign-up / sign-in flow (no Supabase calls), so the
 * routing decisions can be unit-tested.
 */

/** How long after creating or confirming an account we still treat it as new. */
export const NEW_ACCOUNT_WINDOW_MS = 3 * 60 * 1000

/**
 * What a `supabase.auth.signUp()` result means for the page.
 *  - 'signed-in'          a session came back (email confirmation is off)
 *  - 'already-registered' Supabase hides existing accounts by returning a user
 *                         with no identities and no session
 *  - 'confirm-email'      account created; the person must click the emailed link
 */
export function signupOutcome(data) {
  if (data?.session) return 'signed-in'
  const identities = data?.user?.identities
  if (Array.isArray(identities) && identities.length === 0) return 'already-registered'
  return 'confirm-email'
}

/**
 * True for an account that was just created (Google) or whose email was just
 * confirmed: an email sign-up can be confirmed long after it was created, so
 * created_at alone would send it past the interests quiz.
 */
export function isFreshAccount(user, now = Date.now()) {
  if (!user) return false
  return [user.created_at, user.email_confirmed_at, user.confirmed_at].some(ts => {
    if (!ts) return false
    const t = new Date(ts).getTime()
    return Number.isFinite(t) && now - t >= 0 && now - t < NEW_ACCOUNT_WINDOW_MS
  })
}
