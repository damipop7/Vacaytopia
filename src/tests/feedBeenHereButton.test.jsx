/** FeedPage's "Been here" button and the "How was it?" prompt. */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { HelmetProvider } from 'react-helmet-async'

const POOL = [
  { id: 'b1', title: 'Joe’s BBQ', category: 'Food & Drink', vibe_tags: ['bbq'], google_rating: 4.7, google_review_count: 900 },
  { id: 'p1', title: 'Loose Park', category: 'Outdoors', vibe_tags: ['scenic'], google_rating: 4.8, google_review_count: 2000 },
  { id: 'c1', title: 'Loud Club', category: 'Nightlife', vibe_tags: ['dancing'], google_rating: 4.0, google_review_count: 100 },
]
vi.mock('../store/authStore', () => ({ useAuthStore: () => ({ user: { id: 'u1' } }) }))

const visitsApi = { canSync: true, visits: new Map(), hasBeen: () => false, markVisited: vi.fn(async () => ({})), unmarkVisited: vi.fn(async () => 'x') }
vi.mock('../hooks/useVisits', () => ({ useVisits: () => visitsApi }))
vi.mock('../hooks/useFeedPool', () => ({ useFeedPool: () => ({ data: POOL, isLoading: false, error: null }) }))
vi.mock('../hooks/useRecommendations', async importOriginal => ({ ...(await importOriginal()), useUserPrefs: () => ({ quizAnswers: null, savedIds: [] }) }))
vi.mock('../hooks/useWishlist', () => ({ useWishlist: () => ({ isSaved: () => false, toggleSave: vi.fn() }) }))

describe('FeedPage "Been here"', () => {
  beforeEach(() => {
    sessionStorage.clear()
    visitsApi.canSync = true
    visitsApi.markVisited.mockClear()
    globalThis.IntersectionObserver = class { observe() {} disconnect() {} }
    window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
    window.HTMLElement.prototype.scrollTo = vi.fn()
  })

  async function renderFeed() {
    const { default: FeedPage } = await import('../pages/FeedPage')
    render(<HelmetProvider><MemoryRouter><FeedPage /></MemoryRouter></HelmetProvider>)
    return (await screen.findAllByRole('button', { name: 'Been here' }))[0]
  }

  it('marks the place, then asks how it was and saves the answer', async () => {
    const btn = await renderFeed()
    await act(async () => { fireEvent.click(btn) })
    expect(visitsApi.markVisited).toHaveBeenCalledTimes(1)
    const prompt = screen.getByRole('group', { name: 'How was it?' })
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Loved it' })) })
    expect(visitsApi.markVisited).toHaveBeenLastCalledWith(visitsApi.markVisited.mock.calls[0][0], true)
    expect(prompt).not.toBeInTheDocument()
  })

  it('guests are asked to sign in and nothing is saved', async () => {
    visitsApi.canSync = false
    const btn = await renderFeed()
    await act(async () => { fireEvent.click(btn) })
    expect(visitsApi.markVisited).not.toHaveBeenCalled()
    expect(screen.getByRole('status')).toHaveTextContent(/Sign in/)
  })
})

