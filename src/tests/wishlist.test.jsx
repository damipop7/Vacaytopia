/**
 * useWishlist — the heart button.
 * Signed out, a tap must take you to sign in (it used to only log to the console).
 * Signed in, a failed insert/delete must fail the save (Supabase returns { error }
 * instead of throwing, and the hook used to ignore it).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor, act } from '@testing-library/react'
import { useEffect } from 'react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const db = vi.hoisted(() => ({
  saved: [],          // rows the select returns
  writeError: null,   // what insert/delete resolve with
  calls: [],
}))

vi.mock('../lib/supabase', () => ({
  supabase: {
    from: (table) => ({
      select: () => ({
        eq: () => ({ order: () => Promise.resolve({ data: db.saved, error: null }) }),
      }),
      insert: (row) => {
        db.calls.push(['insert', table, row])
        return Promise.resolve({ data: null, error: db.writeError })
      },
      delete: () => {
        const chain = {
          eq: (col, val) => {
            db.calls.push(['delete.eq', col, val])
            return db.calls.filter(c => c[0] === 'delete.eq').length % 2 === 0
              ? Promise.resolve({ data: null, error: db.writeError })
              : chain
          },
        }
        return chain
      },
    }),
  },
}))

const auth = vi.hoisted(() => ({ user: null }))
vi.mock('../store/authStore', () => ({
  useAuthStore: () => ({ user: auth.user }),
}))

import { useWishlist } from '../hooks/useWishlist'

const where = { seen: null } // the router location the test ends up on
function Spy() {
  const loc = useLocation()
  useEffect(() => { where.seen = loc }, [loc])
  return null
}

function setup(start = '/browse') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  const wrapper = ({ children }) => (
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[start]}>
        <Routes><Route path="*" element={<><Spy />{children}</>} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>
  )
  return renderHook(() => useWishlist(), { wrapper })
}

beforeEach(() => {
  db.saved = []
  db.writeError = null
  db.calls = []
  auth.user = null
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('signed out', () => {
  it('sends you to sign in, and back to this page afterwards', async () => {
    const { result } = setup('/experience/abc')
    act(() => result.current.toggleSave('abc'))
    await waitFor(() => expect(where.seen.pathname).toBe('/auth'))
    expect(where.seen.state.from.pathname).toBe('/experience/abc')
    expect(where.seen.state.reason).toBe('save')
    expect(where.seen.state.tab).toBe('login')
    expect(db.calls).toEqual([])
    expect(console.error).not.toHaveBeenCalled()
  })
})

describe('signed in', () => {
  beforeEach(() => { auth.user = { id: 'u1' } })

  it('saves an unsaved listing', async () => {
    const { result } = setup()
    act(() => result.current.toggleSave('e1'))
    await waitFor(() => expect(db.calls).toContainEqual(['insert', 'wishlists', { user_id: 'u1', experience_id: 'e1' }]))
    await waitFor(() => expect(result.current.isSaving).toBe(false))
    expect(result.current.saveError).toBeNull()
    expect(where.seen.pathname).toBe('/browse')
  })

  it('reports a failed save instead of pretending it worked', async () => {
    db.writeError = { message: 'permission denied for table wishlists' }
    const { result } = setup()
    act(() => result.current.toggleSave('e1'))
    await waitFor(() => expect(result.current.saveError).toMatch(/couldn.t update your saved list/i))
    expect(console.error).toHaveBeenCalledWith('Wishlist toggle failed:', 'permission denied for table wishlists')
  })

  it('removes a saved listing, and reports a failed removal', async () => {
    db.saved = [{ experience_id: 'e1', experiences: { id: 'e1' } }]
    db.writeError = { message: 'network down' }
    const { result } = setup()
    await waitFor(() => expect(result.current.isSaved('e1')).toBe(true))
    act(() => result.current.toggleSave('e1'))
    await waitFor(() => expect(result.current.saveError).toMatch(/couldn.t update/i))
    expect(db.calls).toEqual([['delete.eq', 'user_id', 'u1'], ['delete.eq', 'experience_id', 'e1']])
    expect(result.current.isSaved('e1')).toBe(true)
  })
})
