/** Security #1: every saved itinerary was readable (and insertable) by anyone. */
import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'

import { fetchSharedItinerary } from '../lib/sharedItinerary'
const sql = readFileSync('supabase/migrations/041_itinerary_share_privacy.sql', 'utf8')

describe('migration 041', () => {
  it('drops the open read and insert policies', () => {
    expect(sql).toMatch(/DROP POLICY IF EXISTS "Public can read itineraries by id" ON public\.itineraries/)
    expect(sql).toMatch(/DROP POLICY IF EXISTS "Anyone can insert itineraries" ON public\.itineraries/)
  })
  it('share function reads one row by id and never returns user_id', () => {
    const fn = sql.slice(sql.indexOf('CREATE OR REPLACE FUNCTION'))
    expect(fn).toMatch(/WHERE i\.id = p_id/)
    expect(fn).not.toMatch(/user_id/)
    expect(fn).toMatch(/SECURITY DEFINER\s+SET search_path = public/)
    expect(sql).toMatch(/REVOKE ALL ON FUNCTION public\.get_shared_itinerary\(uuid\) FROM PUBLIC/)
  })
})

describe('fetchSharedItinerary', () => {
  const client = rpcResult => {
    const table = { select: () => table, eq: () => table, maybeSingle: async () => ({ data: { id: 'x', via: 'table' }, error: null }) }
    return { rpc: vi.fn(async () => rpcResult), from: vi.fn(() => table) }
  }
  it('reads through the RPC and returns the single row', async () => {
    const c = client({ data: [{ id: 'x', city: 'Kansas City' }], error: null })
    expect(await fetchSharedItinerary(c, 'x')).toEqual({ data: { id: 'x', city: 'Kansas City' }, error: null })
    expect(c.rpc).toHaveBeenCalledWith('get_shared_itinerary', { p_id: 'x' })
    expect(c.from).not.toHaveBeenCalled()
  })
  it('unknown id → null (the page shows not found)', async () => {
    expect((await fetchSharedItinerary(client({ data: [], error: null }), 'x')).data).toBeNull()
  })
  it('falls back to the table only while 041 is not applied', async () => {
    const c = client({ data: null, error: { code: 'PGRST202' } })
    expect((await fetchSharedItinerary(c, 'x')).data.via).toBe('table')
    const other = client({ data: null, error: { code: '500' } })
    expect((await fetchSharedItinerary(other, 'x')).error).toBeTruthy()
    expect(other.from).not.toHaveBeenCalled()
  })
})

describe('saving a plan', () => {
  it('the share page uses it', () => {
    expect(readFileSync('src/pages/ItineraryView.jsx', 'utf8')).toMatch(/await fetchSharedItinerary\(supabase, id\)/)
  })
  it('only saves for a signed-in user, never with a null owner', () => {
    const src = readFileSync('src/pages/ItineraryResults.jsx', 'utf8')
    expect(src).toMatch(/if \(!user\) throw new Error\("not signed in"\)/)
    expect(src).toMatch(/user_id: user\.id,/)
    expect(src).not.toMatch(/user_id: user\?\.id \?\? null/)
  })
})
