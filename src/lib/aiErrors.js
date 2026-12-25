/**
 * What to tell the visitor when an AI edge function says no. Rate-limit and
 * busy responses (429/503 from _shared/aiLimits.ts) carry a friendly message;
 * anything else gets the generic fallback.
 */
export function aiErrorMessage(status, body, fallback = 'Something went wrong — please try again.') {
  if ((status === 429 || status === 503) && typeof body?.error === 'string' && body.error.length < 200) return body.error
  return fallback
}
