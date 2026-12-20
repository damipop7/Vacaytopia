/**
 * LIVE: keepalive_ping() RPC (migration 030). Run with `npm run test:live`.
 * Skips when Supabase env vars are missing.
 */
import { describe, it, expect } from 'vitest'

const URL = import.meta.env.VITE_SUPABASE_URL || ''
const ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || ''
const HAS_ENV = URL.length > 0 && ANON_KEY.length > 20

describe.skipIf(!HAS_ENV)('keepalive_ping RPC (LIVE)', () => {
  it('returns a heartbeat no older than the 1-hour write throttle', async () => {
    const res = await fetch(`${URL}/rest/v1/rpc/keepalive_ping`, {
      method: 'POST',
      headers: {
        apikey: ANON_KEY,
        Authorization: `Bearer ${ANON_KEY}`,
        'Content-Type': 'application/json',
      },
      body: '{}',
    })
    expect(res.status).toBe(200)
    const pingedAt = new Date(await res.json())
    // Writes are throttled to once per hour, so the stored ping may be up to 1h old
    expect(Date.now() - pingedAt.getTime()).toBeLessThan(65 * 60 * 1000)
    expect(pingedAt.getTime()).toBeLessThanOrEqual(Date.now() + 60 * 1000)
  })

  it('does not let anon read the heartbeat table directly', async () => {
    const res = await fetch(`${URL}/rest/v1/keepalive?select=*`, {
      headers: { apikey: ANON_KEY, Authorization: `Bearer ${ANON_KEY}` },
    })
    // RLS with no policies → empty result (200 []) rather than the row
    if (res.status === 200) expect(await res.json()).toEqual([])
    else expect(res.status).toBeGreaterThanOrEqual(400)
  })
})
