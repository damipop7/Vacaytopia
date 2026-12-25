/**
 * AI cost caps: per-visitor limit + daily ceiling (supabase/functions/_shared/aiLimits.ts,
 * migration 039), wired into every edge function that calls Claude.
 */
import { describe, it, expect, vi } from 'vitest'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import process from 'node:process'
import { clientIp, clientKey, limitsFor, takeAiCall, DEFAULT_LIMITS } from '../../supabase/functions/_shared/aiLimits'
import { aiErrorMessage } from '../lib/aiErrors'

const ROOT = process.cwd()
const LIMITS = { perClient: 20, windowMinutes: 10, dailyCap: 1000 }

describe('clientKey / clientIp', () => {
  it('is a salted 64-char hash: stable, never the raw IP, different per function and per secret', async () => {
    const a = await clientKey('nl-search', '203.0.113.7', 's3cret')
    expect(a).toMatch(/^[0-9a-f]{64}$/)
    expect(a).not.toContain('203')
    expect(await clientKey('nl-search', '203.0.113.7', 's3cret')).toBe(a)
    expect(await clientKey('experience-chat', '203.0.113.7', 's3cret')).not.toBe(a)
    expect(await clientKey('nl-search', '203.0.113.7', 'other')).not.toBe(a)
  })
  it('takes the first x-forwarded-for hop', () => {
    expect(clientIp(new Headers({ 'x-forwarded-for': '203.0.113.7, 10.0.0.1' }))).toBe('203.0.113.7')
    expect(clientIp(new Headers({ 'cf-connecting-ip': '198.51.100.2' }))).toBe('198.51.100.2')
    expect(clientIp(new Headers())).toBe('unknown')
  })
})

describe('limitsFor', () => {
  it('uses defaults, overridable per function by secrets', () => {
    expect(limitsFor('experience-chat', () => undefined)).toEqual(DEFAULT_LIMITS['experience-chat'])
    const env = { AI_NL_SEARCH_DAILY_CAP: '50', AI_NL_SEARCH_PER_CLIENT: 'abc' }
    expect(limitsFor('nl-search', k => env[k])).toEqual({ ...DEFAULT_LIMITS['nl-search'], dailyCap: 50 })
  })
})

describe('takeAiCall', () => {
  const rpcReturning = result => vi.fn(async () => result)

  it('passes the limits to take_ai_call and allows "ok"', async () => {
    const rpc = rpcReturning({ data: 'ok', error: null })
    expect(await takeAiCall(rpc, 'nl-search', 'k'.repeat(64), LIMITS)).toEqual({ ok: true })
    expect(rpc).toHaveBeenCalledWith('take_ai_call', { p_fn: 'nl-search', p_client: 'k'.repeat(64), p_client_limit: 20, p_window_minutes: 10, p_daily_cap: 1000 })
  })
  it('429 with Retry-After for a busy visitor or the daily ceiling', async () => {
    const busy = await takeAiCall(rpcReturning({ data: 'client_limit', error: null }), 'f', 'k', LIMITS)
    expect(busy).toMatchObject({ ok: false, status: 429, retryAfter: 600, body: { reason: 'client_limit' } })
    const cap = await takeAiCall(rpcReturning({ data: 'daily_cap', error: null }), 'f', 'k', LIMITS)
    expect(cap).toMatchObject({ ok: false, status: 429, body: { reason: 'daily_cap' } })
  })
  it('fails closed on database errors, but not when the limiter is not installed yet', async () => {
    expect(await takeAiCall(rpcReturning({ data: null, error: { code: '57014', message: 'timeout' } }), 'f', 'k', LIMITS))
      .toMatchObject({ ok: false, status: 503 })
    expect(await takeAiCall(rpcReturning({ data: null, error: { code: 'PGRST202' } }), 'f', 'k', LIMITS)).toEqual({ ok: true })
  })
})

describe('every edge function that calls Claude is rate-limited', () => {
  const dir = join(ROOT, 'supabase/functions')
  const callsClaude = readdirSync(dir)
    .filter(f => !f.startsWith('_') && existsSync(join(dir, f, 'index.ts')))
    .filter(f => /api\.anthropic\.com|@anthropic-ai\/sdk/.test(readFileSync(join(dir, f, 'index.ts'), 'utf8')))

  it('finds the AI functions', () => {
    expect(callsClaude).toEqual(expect.arrayContaining(['experience-chat', 'nl-search', 'personalize-experience']))
  })
  it.each(['experience-chat', 'nl-search', 'personalize-experience', 'generate-ad-contract'])('%s checks takeAiCall before calling Claude', f => {
    const src = readFileSync(join(dir, f, 'index.ts'), 'utf8')
    const gate = src.indexOf('takeAiCall(')
    const claude = Math.max(src.indexOf('api.anthropic.com/v1/messages'), src.indexOf('anthropic.messages.'))
    expect(gate).toBeGreaterThan(0)
    expect(gate).toBeLessThan(claude)
    expect(src).toMatch(/"Retry-After": String\(gate\.retryAfter\)/)
  })
  it('generate-itinerary keeps its own per-user limit (migration 029)', () => {
    expect(readFileSync(join(dir, 'generate-itinerary', 'index.ts'), 'utf8')).toMatch(/itinerary_generation_log/)
  })
  it('every other function that calls Claude is limited one way or the other', () => {
    for (const f of callsClaude) {
      const src = readFileSync(join(dir, f, 'index.ts'), 'utf8')
      expect(/takeAiCall\(|itinerary_generation_log/.test(src), `${f} has no rate limit`).toBe(true)
    }
  })
})

describe('migration 039', () => {
  const sql = readFileSync(join(ROOT, 'supabase/migrations/039_ai_call_limits.sql'), 'utf8')
  it('service-role only tables and function', () => {
    expect(sql).toMatch(/ALTER TABLE public\.ai_daily_usage\s+ENABLE ROW LEVEL SECURITY/)
    expect(sql).toMatch(/ALTER TABLE public\.ai_client_usage ENABLE ROW LEVEL SECURITY/)
    expect(sql).not.toMatch(/CREATE POLICY/)
    expect(sql).toMatch(/REVOKE ALL ON FUNCTION public\.take_ai_call\(text, text, integer, integer, integer\) FROM PUBLIC, anon, authenticated/)
    expect(sql).toMatch(/GRANT EXECUTE ON FUNCTION public\.take_ai_call\(text, text, integer, integer, integer\) TO service_role/)
  })
  it('deletes old visitor counts (privacy)', () => {
    expect(sql).toMatch(/DELETE FROM ai_client_usage WHERE bucket < now\(\) - interval '2 days'/)
  })
})

describe('aiErrorMessage', () => {
  it('shows the friendly limit text for 429/503, else the fallback', () => {
    expect(aiErrorMessage(429, { error: 'Please try again in a few minutes.' }, 'x')).toBe('Please try again in a few minutes.')
    expect(aiErrorMessage(503, { error: 'AI is busy' }, 'x')).toBe('AI is busy')
    expect(aiErrorMessage(500, { error: 'stack trace…' }, 'Chat unavailable')).toBe('Chat unavailable')
    expect(aiErrorMessage(429, null, 'Chat unavailable')).toBe('Chat unavailable')
  })
})
