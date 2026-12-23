/**
 * Minimal Formspree client. Replaces @formspree/react, which depends on Stripe:
 * importing it on the home page downloaded the Stripe bundle and injected
 * js.stripe.com for every visitor, just to post a newsletter email.
 */
export const FORMSPREE_ENDPOINT = 'https://formspree.io/f/'

/**
 * Posts form fields to a Formspree form.
 * Resolves { ok: true } or { ok: false, errors: [{ field?, message }] }; never throws.
 */
export async function submitFormspree(formId, fields, fetchImpl = globalThis.fetch) {
  try {
    const res = await fetchImpl(`${FORMSPREE_ENDPOINT}${formId}`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(fields),
    })
    if (res.ok) return { ok: true }
    let errors = []
    try {
      const body = await res.json()
      errors = Array.isArray(body?.errors) ? body.errors : []
    } catch { /* non-JSON error page */ }
    if (errors.length === 0) errors = [{ message: 'Something went wrong. Please try again.' }]
    return { ok: false, errors }
  } catch {
    return { ok: false, errors: [{ message: 'Network error. Check your connection and try again.' }] }
  }
}
