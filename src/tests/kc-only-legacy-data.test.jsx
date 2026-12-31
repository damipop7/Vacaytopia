/**
 * KC-only follow-ups (PR #60 review): data that still references listings or
 * cities Vtopia no longer serves must degrade cleanly, not render blanks,
 * mislabel items, or silently show Kansas City data.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, renderHook, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

// ── Supabase + auth mocks (wishlist hook) ───────────────────────────────────
const wishlistRows = vi.hoisted(() => ({ rows: [] }))
vi.mock('../lib/supabase', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({ order: () => Promise.resolve({ data: wishlistRows.rows, error: null }) }),
      }),
    }),
  },
}))
vi.mock('../store/authStore', () => ({
  useAuthStore: () => ({ user: { id: 'user-1' } }),
}))

import ExperienceSlotCard from '../components/trips/ExperienceSlotCard'
import { useWishlist } from '../hooks/useWishlist'

function renderSlot(item) {
  return render(
    <MemoryRouter>
      <ExperienceSlotCard item={{ status: 'suggested', ...item }} myVote={null} isOwner={false} />
    </MemoryRouter>
  )
}

describe('ExperienceSlotCard — hidden catalog listings', () => {
  it('says "Listing no longer available" when a catalog item lost its listing', () => {
    renderSlot({ id: 't1', experience_id: 'exp-hidden', experiences: null })
    expect(screen.getByText('Listing no longer available')).toBeInTheDocument()
    expect(screen.queryByText('Custom experience')).not.toBeInTheDocument()
  })

  it('still labels genuinely custom items as custom', () => {
    renderSlot({ id: 't2', experience_id: null, experiences: null })
    expect(screen.getByText('Custom experience')).toBeInTheDocument()
  })

  it('prefers the real title, then the custom name', () => {
    renderSlot({ id: 't3', experience_id: 'e', experiences: { title: 'Joe’s KC BBQ' } })
    expect(screen.getByText('Joe’s KC BBQ')).toBeInTheDocument()
  })
})

describe('useWishlist — RLS-hidden listings', () => {
  it('drops saved rows whose listing is hidden (null join)', async () => {
    wishlistRows.rows = [
      { experience_id: 'kc-1', experiences: { id: 'kc-1', title: 'KC spot' } },
      { experience_id: 'gone', experiences: null },
    ]
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const wrapper = ({ children }) => (
      <MemoryRouter><QueryClientProvider client={qc}>{children}</QueryClientProvider></MemoryRouter>
    )
    const { result } = renderHook(() => useWishlist(), { wrapper })
    await waitFor(() => expect(result.current.wishlist).toHaveLength(1))
    expect(result.current.wishlist[0].id).toBe('kc-1')
    expect(result.current.savedIds).toEqual(['kc-1'])
  })
})

describe('useWeather — unknown city slugs', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.stubEnv('VITE_OPENWEATHER_API_KEY', 'test-key')
    sessionStorage.clear()
    globalThis.fetch = vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve({ list: [] }) }))
  })
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('fetches nothing for a former city (never falls back to KC weather)', async () => {
    const { useWeather } = await import('../hooks/useWeather')
    const { result } = renderHook(() => useWeather('miami'))
    await new Promise(r => setTimeout(r, 20))
    expect(globalThis.fetch).not.toHaveBeenCalled()
    expect(result.current.weather).toBeNull()
  })

  it('still fetches Kansas City weather', async () => {
    const { useWeather } = await import('../hooks/useWeather')
    renderHook(() => useWeather('kansas-city'))
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalled())
    expect(String(globalThis.fetch.mock.calls[0][0])).toContain('lat=39.0997')
  })
})
