/**
 * Per-visitor rate limit + daily ceiling for the AI edge functions.
 * Free of Deno APIs (uses Web Crypto + an injected rpc) so it is unit-tested
 * in Vitest. Backed by public.take_ai_call (migration 039).
 *
 * Privacy: the visitor key is an HMAC-SHA-256 of their IP (or user id) with a
 * server secret; the raw value is never stored.
 */

export interface AiLimits {
  perClient: number      // calls allowed per visitor per window
  windowMinutes: number
  dailyCap: number       // calls allowed per day for the whole site
}

/** Defaults; each can be overridden with a secret, e.g. AI_CHAT_DAILY_CAP. */
export const DEFAULT_LIMITS: Record<string, AiLimits> = {
  'experience-chat':        { perClient: 20, windowMinutes: 10, dailyCap: 1000 },
  'nl-search':              { perClient: 30, windowMinutes: 10, dailyCap: 2000 },
  'personalize-experience': { perClient: 30, windowMinutes: 60, dailyCap: 1000 },
  'generate-ad-contract':   { perClient: 20, windowMinutes: 60, dailyCap: 100 },
}

export function limitsFor(fn: string, env: (name: string) => string | undefined): AiLimits {
  const base = DEFAULT_LIMITS[fn] ?? { perClient: 10, windowMinutes: 10, dailyCap: 500 }
  const prefix = `AI_${fn.replace(/-/g, '_').toUpperCase()}`
  const num = (k: string, d: number) => {
    const v = Number(env(`${prefix}_${k}`))
    return Number.isFinite(v) && v > 0 ? Math.floor(v) : d
  }
  return { perClient: num('PER_CLIENT', base.perClient), windowMinutes: num('WINDOW_MINUTES', base.windowMinutes), dailyCap: num('DAILY_CAP', base.dailyCap) }
}

/** The caller's IP as seen by Supabase's edge (first x-forwarded-for hop). */
export function clientIp(headers: Headers): string {
  const fwd = headers.get('x-forwarded-for')?.split(',')[0]?.trim()
  return fwd || headers.get('cf-connecting-ip') || headers.get('x-real-ip') || 'unknown'
}

/** HMAC-SHA-256(secret, "<fn>|<identity>") as hex — the only thing stored. */
export async function clientKey(fn: string, identity: string, secret: string): Promise<string> {
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', enc.encode(secret || 'vtopia'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(`${fn}|${identity}`))
  return [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, '0')).join('')
}

type Rpc = (name: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { code?: string; message?: string } | null }>

export type LimitResult =
  | { ok: true }
  | { ok: false; status: 429 | 503; body: { error: string; reason: string }; retryAfter: number }

/**
 * Counts this call and decides whether it may go ahead. Fails closed (503) on
 * database errors, except when the limiter isn't installed yet (migration 039
 * not applied), so deploying code before the migration doesn't break the site.
 */
export async function takeAiCall(rpc: Rpc, fn: string, key: string, limits: AiLimits): Promise<LimitResult> {
  const { data, error } = await rpc('take_ai_call', {
    p_fn: fn, p_client: key, p_client_limit: limits.perClient,
    p_window_minutes: limits.windowMinutes, p_daily_cap: limits.dailyCap,
  })
  if (error) {
    if (error.code === 'PGRST202' || error.code === '42883') return { ok: true } // limiter not installed yet
    return { ok: false, status: 503, body: { error: 'AI is busy right now. Please try again shortly.', reason: 'limiter_unavailable' }, retryAfter: 60 }
  }
  if (data === 'ok') return { ok: true }
  if (data === 'daily_cap') {
    return { ok: false, status: 429, body: { error: 'AI help is paused for today. It will be back tomorrow.', reason: 'daily_cap' }, retryAfter: 3600 }
  }
  return {
    ok: false, status: 429,
    body: { error: `You've sent a lot of requests. Please try again in a few minutes.`, reason: 'client_limit' },
    retryAfter: limits.windowMinutes * 60,
  }
}
