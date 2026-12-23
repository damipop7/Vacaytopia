/**
 * /trips/join/:shareToken with an unknown token must resolve to "no trip"
 * right away — not a 406 from Supabase followed by three React Query retries.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const db = vi.hoisted(() => ({ row: null, calls: [] }))
vi.mock('../lib/supabase', () => {
  const q = {
    select: () => q,
    eq: (c, v) => { db.calls.push(['eq', c, v]); return q },
    maybeSingle: () => { db.calls.push(['maybeSingle']); return Promise.resolve({ data: db.row, error: null }) },
    // what PostgREST does for .single() with no row
    single: () => { db.calls.push(['single']); return Promise.resolve({ data: null, error: { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' } }) },
  }
  return { supabase: { from: () => q } }
})

import { useTripByToken } from '../hooks/useTrip'

function wrapper({ children }) {
  // retry left at React Query's default (3), as in the app
  const qc = new QueryClient({ defaultOptions: { queries: { retryDelay: 1 } } })
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>
}

beforeEach(() => { db.row = null; db.calls = [] })

describe('useTripByToken', () => {
  it('an unknown invite is "no trip", asked once, without an error', async () => {
    const { result } = renderHook(() => useTripByToken('not-a-real-invite'), { wrapper })
    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(result.current.data).toBeNull()
    expect(result.current.error).toBeNull()
    expect(db.calls.filter(c => c[0] === 'single' || c[0] === 'maybeSingle')).toEqual([['maybeSingle']])
  })

  it('a real invite returns its trip', async () => {
    db.row = { id: 't1', title: 'KC weekend' }
    const { result } = renderHook(() => useTripByToken('abc'), { wrapper })
    await waitFor(() => expect(result.current.data).toEqual({ id: 't1', title: 'KC weekend' }))
    expect(db.calls).toContainEqual(['eq', 'share_token', 'abc'])
  })
})
