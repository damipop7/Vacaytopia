/**
 * "Been here" in the For You feed: an explicit, synced history (migration 044).
 * Places you've been leave the feed; places like the ones you loved move up,
 * with an honest reason. Only the user's own rows, deleted with the account.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, waitFor, renderHook } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { readFileSync } from 'node:fs'
import {
  historyProfile, combineProfiles, lovedMatch, nextBatch, reasonFor, emptyProfile,
} from '../lib/feedEngine'

const bbq1 = { id: 'b1', title: 'Joe’s BBQ', category: 'Food & Drink', vibe_tags: ['bbq', 'casual'], google_rating: 4.7, google_review_count: 900 }
const bbq2 = { id: 'b2', title: 'Q39', category: 'Food & Drink', vibe_tags: ['bbq', 'date-night'], google_rating: 4.6, google_review_count: 800 }
const sushi = { id: 's1', title: 'Sushi Spot', category: 'Food & Drink', vibe_tags: ['date-night'], google_rating: 4.6, google_review_count: 800 }
const park = { id: 'p1', title: 'Loose Park', category: 'Outdoors', vibe_tags: ['scenic'], google_rating: 4.8, google_review_count: 2000 }
const club = { id: 'c1', title: 'Loud Club', category: 'Nightlife', vibe_tags: ['dancing'], google_rating: 4.0, google_review_count: 100 }
const POOL = [bbq1, bbq2, sushi, park, club]
const byId = new Map(POOL.map(e => [e.id, e]))

describe('feed engine with "Been here" history', () => {
  it('loved = like, not for me = hide, no answer = opened', () => {
    const p = historyProfile(new Map([['b1', { loved: true }], ['c1', { loved: false }], ['p1', { loved: null }]]), byId)
    expect(p.cats['Food & Drink']).toBeGreaterThan(p.cats.Outdoors)
    expect(p.cats.Outdoors).toBeGreaterThan(0)
    expect(p.cats.Nightlife).toBeLessThan(0)
    expect(p.signals).toBe(3)
    expect(historyProfile(new Map([['gone', { loved: true }]]), byId)).toEqual(emptyProfile()) // unknown listing ignored
  })

  it('combines history and session taste within bounds', () => {
    const a = { cats: { X: 4 }, tags: {}, signals: 2 }
    const b = { cats: { X: 4, Y: -1 }, tags: { t: 1 }, signals: 3 }
    expect(combineProfiles(a, b)).toEqual({ cats: { X: 5, Y: -1 }, tags: { t: 1 }, signals: 5 })
  })

  it('places you have been leave the feed, unless nothing else is left', () => {
    const prefs = { visitedIds: new Set(['b1', 'p1']) }
    const ids = nextBatch(POOL, { prefs }, 5, () => 1).map(e => e.id)
    expect(ids).not.toContain('b1')
    expect(ids).not.toContain('p1')
    const all = nextBatch([bbq1], { prefs: { visitedIds: new Set(['b1']) } }, 1, () => 1)
    expect(all.map(e => e.id)).toEqual(['b1'])
  })

  it('a place like one you loved ranks first and says why', () => {
    const prefs = { visitedIds: new Set(['b1']), loved: [bbq1] }
    expect(lovedMatch(bbq2, prefs.loved)).toBe(bbq1)
    expect(lovedMatch(sushi, prefs.loved)).toBeNull() // same category, no shared vibe
    const [first] = nextBatch(POOL, { prefs }, 1, () => 1)
    expect(first.id).toBe('b2')
    expect(first._feedReason).toBe('Because you loved Joe’s BBQ')
    expect(reasonFor(park, { profile: emptyProfile(), prefs })).not.toMatch(/loved/)
  })
})

describe('migration 044', () => {
  const sql = readFileSync('supabase/migrations/044_experience_visits.sql', 'utf8')
  it('only the user can read or change their rows, and rows go with the account', () => {
    expect(sql).toMatch(/REFERENCES auth\.users\(id\) ON DELETE CASCADE/)
    expect(sql).toMatch(/ENABLE ROW LEVEL SECURITY/)
    for (const op of ['SELECT', 'INSERT', 'UPDATE', 'DELETE']) {
      expect(sql).toMatch(new RegExp(`FOR ${op} TO authenticated[^;]*user_id = auth\\.uid\\(\\)`))
    }
    expect(sql).toMatch(/REVOKE ALL ON public\.experience_visits FROM anon/)
  })
  it('is in Download my data', async () => {
    const { EXPORT_TABLES } = await import('../lib/accountData')
    expect(EXPORT_TABLES).toContainEqual(['places_been', 'experience_visits', 'user_id'])
  })
})

// ── useVisits ────────────────────────────────────────────────────────────────

const db = { rows: [], upsertReturns: null, deleted: [] }
vi.mock('../lib/supabase', () => {
  const q = table => {
    const b = {
      _op: 'select',
      select: () => (b._op === 'upsert' ? Promise.resolve({ data: db.upsertReturns, error: null }) : b),
      eq: (col, val) => {
        if (b._op === 'delete') { db.deleted.push([col, val]); return b }
        return b._op === 'select' && col === 'user_id' ? Promise.resolve({ data: db.rows, error: null }) : b
      },
      upsert: row => { b._op = 'upsert'; db.lastUpsert = { table, row }; return b },
      delete: () => { b._op = 'delete'; return b },
      then: (res) => res({ error: null }),
    }
    return b
  }
  return { supabase: { from: q } }
})
const auth = { user: { id: 'u1' } }
vi.mock('../store/authStore', () => ({ useAuthStore: () => auth }))

const { useVisits } = await import('../hooks/useVisits')

function wrapper({ children }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>
}

describe('useVisits', () => {
  beforeEach(() => { db.rows = []; db.upsertReturns = null; db.deleted = []; auth.user = { id: 'u1' } })

  it('loads your visits and saves a new one as your own row', async () => {
    db.rows = [{ experience_id: 'b1', loved: true, visited_at: 'x' }]
    const { result } = renderHook(() => useVisits(), { wrapper })
    await waitFor(() => expect(result.current.hasBeen('b1')).toBe(true))
    db.upsertReturns = [{ experience_id: 'p1', loved: null, visited_at: 'y' }]
    await act(() => result.current.markVisited('p1'))
    expect(db.lastUpsert).toEqual({ table: 'experience_visits', row: { user_id: 'u1', experience_id: 'p1', loved: null } })
    await waitFor(() => expect(result.current.hasBeen('p1')).toBe(true))
  })

  it('reports a save that came back empty (RLS) instead of pretending it worked', async () => {
    const { result } = renderHook(() => useVisits(), { wrapper })
    db.upsertReturns = []
    await expect(result.current.markVisited('p1')).rejects.toThrow(/Couldn’t save/)
  })

  it('guests can\'t sync', () => {
    auth.user = null
    const { result } = renderHook(() => useVisits(), { wrapper })
    expect(result.current.canSync).toBe(false)
  })
})

describe('feed pool', () => {
  it('pages past the 1,000-row cap, in a stable order', async () => {
    const { fetchFeedPool } = await import('../hooks/useFeedPool')
    const ranges = []
    const rows = Array.from({ length: 1300 }, (_, i) => ({ id: i }))
    const b = { select: () => b, eq: () => b, order: () => b,
      range: (from, to) => (ranges.push([from, to]), Promise.resolve({ data: rows.slice(from, to + 1), error: null })) }
    const out = await fetchFeedPool({ from: () => b })
    expect(out).toHaveLength(1300)
    expect(ranges).toEqual([[0, 999], [1000, 1999]])
  })
})
