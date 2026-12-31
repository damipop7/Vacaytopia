/**
 * Browse remembers the visitor's search (typed or AI) while they open a listing,
 * so Back brings them to the same results. sessionStorage only: this tab, no server.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { MemoryRouter, Routes, Route, Link, useNavigate } from 'react-router-dom'
import { HelmetProvider } from 'react-helmet-async'
import { BROWSE_STATE_KEY, saveBrowseState, loadBrowseState, clearBrowseState } from '../lib/browseSession'

// ── storage helpers ──────────────────────────────────────────────────────────

function memoryStorage() {
  const m = new Map()
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }
}

describe('browseSession', () => {
  it('round-trips the search, filters, depth, scroll and AI filters', () => {
    const st = memoryStorage()
    saveBrowseState({ search: 'cheap date night with live music', category: 'Nightlife', budget: 50, sort: 'Top Rated',
      openNow: true, goodForToday: false, count: 48, scrollY: 900, filters: { prices: ["1", "free"], minRating: 4.5, district: "crossroads", vibes: ["date-night"] },
      nl: { query: 'cheap date night with live music', filters: { max_price: 25 }, source: 'ai' } }, st, 1000)
    expect(loadBrowseState(st, 2000)).toEqual({
      search: 'cheap date night with live music', category: 'Nightlife', budget: 50, sort: 'Top Rated',
      openNow: true, goodForToday: false, count: 48, scrollY: 900, filters: { prices: ["1", "free"], minRating: 4.5, district: "crossroads", vibes: ["date-night"] },
      nl: { query: 'cheap date night with live music', filters: { max_price: 25 }, source: 'ai' },
    })
  })

  it('forgets after 6 hours, on a version change, or on junk', () => {
    const st = memoryStorage()
    saveBrowseState({ search: 'bbq' }, st, 0)
    expect(loadBrowseState(st, 6 * 60 * 60 * 1000 + 1)).toBeNull()
    st.setItem(BROWSE_STATE_KEY, JSON.stringify({ v: 99, at: 0, search: 'x' }))
    expect(loadBrowseState(st, 1)).toBeNull()
    st.setItem(BROWSE_STATE_KEY, '{not json')
    expect(loadBrowseState(st, 1)).toBeNull()
    clearBrowseState(st)
    expect(loadBrowseState(st)).toBeNull()
  })

  it('cleans bad values instead of trusting them', () => {
    const st = memoryStorage()
    st.setItem(BROWSE_STATE_KEY, JSON.stringify({ v: 1, at: 0, search: 5, budget: 'x', count: -3, scrollY: 'top',
      nl: { query: 'q', filters: null } }))
    expect(loadBrowseState(st, 1)).toMatchObject({ search: '', budget: 500, count: null, scrollY: 0, nl: null })
  })

  it('never throws when storage is blocked', () => {
    const blocked = { getItem() { throw new Error('denied') }, setItem() { throw new Error('denied') }, removeItem() { throw new Error('denied') } }
    expect(() => saveBrowseState({ search: 'x' }, blocked)).not.toThrow()
    expect(loadBrowseState(blocked)).toBeNull()
    expect(() => clearBrowseState(blocked)).not.toThrow()
  })

  it('uses sessionStorage (this tab only), not localStorage', async () => {
    const src = (await import('node:fs')).readFileSync('src/lib/browseSession.js', 'utf8')
    expect(src).toMatch(/sessionStorage/)
    expect(src).not.toMatch(/localStorage/)
  })
})

// ── BrowsePage ───────────────────────────────────────────────────────────────

const nlState = { current: null }
const nlRun = vi.fn(async () => null)
const nlRestore = vi.fn(async () => null)
function idleNl() {
  return { status: 'idle', query: '', filters: null, source: null, results: [], active: false, run: nlRun, restore: nlRestore, clear: vi.fn() }
}

vi.mock('../hooks/useNaturalSearch', () => ({ useNaturalSearch: () => nlState.current }))
vi.mock('../hooks/useRecommendations', async importOriginal => ({
  ...(await importOriginal()),
  useRecommendations: () => ({ data: EXPS, isLoading: false, error: null }),
}))
vi.mock('../hooks/useQuiz', () => ({ useLatestQuiz: () => ({ data: null }) }))
vi.mock('../store/authStore', () => ({ useAuthStore: () => ({ user: null }) }))
vi.mock('../hooks/useNearMe', () => ({ useNearMe: () => ({ status: 'idle', coords: null, request: vi.fn(), clear: vi.fn() }) }))
vi.mock('../hooks/useWeather', () => ({ useWeather: () => ({ weather: null }) }))
vi.mock('../components/ui/WeatherWidget', () => ({ default: () => null }))
vi.mock('../components/cards/ExperienceCard', () => ({
  default: ({ experience }) => <Link to={`/experience/${experience.id}`} data-testid="card">{experience.title}</Link>,
}))

const EXPS = Array.from({ length: 60 }, (_, i) => ({
  id: `e${i}`, title: i % 2 ? `BBQ Joint ${i}` : `Park ${i}`, category: 'Food & Drink', city: 'Kansas City',
  price_per_person: 10, rating: 4, _score: 60 - i,
}))

const { default: BrowsePage, BROWSE_PAGE_SIZE } = await import('../pages/BrowsePage')
const { sanitizeNlFilters } = await import('../lib/nlSearch')
const BRUNCH = sanitizeNlFilters({ summary: 'Brunch with a view', categories: ['Food & Drink'] })

function Listing() {
  const navigate = useNavigate()
  return <button type="button" onClick={() => navigate(-1)}>Go back</button>
}

function renderApp() {
  return render(
    <HelmetProvider>
      <MemoryRouter initialEntries={['/browse']}>
        <Routes>
          <Route path="/browse" element={<BrowsePage />} />
          <Route path="/experience/:id" element={<Listing />} />
        </Routes>
      </MemoryRouter>
    </HelmetProvider>,
  )
}

beforeEach(() => {
  sessionStorage.clear()
  Element.prototype.scrollIntoView = vi.fn()
  window.scrollTo = vi.fn()
  nlRun.mockClear(); nlRestore.mockClear()
  nlState.current = idleNl()
})

describe('Browse keeps the search when you open a listing and come back', () => {
  it('restores the typed search and how far you had loaded', () => {
    renderApp()
    fireEvent.change(screen.getByLabelText(/^Search experiences/), { target: { value: 'bbq' } })
    expect(screen.getAllByTestId('card')).toHaveLength(BROWSE_PAGE_SIZE)
    fireEvent.click(screen.getByRole('button', { name: 'Show more' }))
    expect(screen.getAllByTestId('card')).toHaveLength(30)

    fireEvent.click(screen.getAllByTestId('card')[3])
    fireEvent.click(screen.getByRole('button', { name: 'Go back' }))

    expect(screen.getByLabelText(/^Search experiences/)).toHaveValue('bbq')
    expect(screen.getAllByTestId('card')).toHaveLength(30)
    expect(screen.getAllByTestId('card').every(c => c.textContent.startsWith('BBQ'))).toBe(true)
  })

  it('puts you back at the same scroll position', async () => {
    renderApp()
    fireEvent.change(screen.getByLabelText(/^Search experiences/), { target: { value: 'bbq' } })
    window.scrollY = 1200
    fireEvent.click(screen.getAllByTestId('card')[5])
    window.scrollY = 0
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Go back' })) })
    await act(() => new Promise(r => requestAnimationFrame(r)))
    expect(window.scrollTo).toHaveBeenCalledWith(0, 1200)
  })

  it('restores an AI search from its saved filters, without asking the AI again', () => {
    saveBrowseState({ search: 'cheap date night with live music', category: 'all', budget: 500, sort: 'Recommended',
      openNow: false, goodForToday: false, count: 24, scrollY: 0,
      nl: { query: 'cheap date night with live music', filters: { max_price: 25, categories: ['Nightlife'] }, source: 'ai' } })
    renderApp()
    expect(screen.getByLabelText(/^Search experiences/)).toHaveValue('cheap date night with live music')
    expect(nlRestore).toHaveBeenCalledWith({
      query: 'cheap date night with live music', filters: { max_price: 25, categories: ['Nightlife'] }, source: 'ai',
    })
    expect(nlRun).not.toHaveBeenCalled()
  })

  it('saves the AI search once it has results', () => {
    nlState.current = { ...idleNl(), status: 'done', active: true, query: 'brunch with a view',
      filters: BRUNCH, source: 'ai', results: [EXPS[0]] }
    const { unmount } = renderApp()
    unmount()
    expect(JSON.parse(sessionStorage.getItem(BROWSE_STATE_KEY)).nl).toEqual({
      query: 'brunch with a view', filters: BRUNCH, source: 'ai',
    })
  })
})

// ── useNaturalSearch.restore ─────────────────────────────────────────────────

describe('restoring an AI search', () => {
  it('queries the database with the saved filters and never calls the AI function', async () => {
    vi.resetModules()
    vi.doUnmock('../hooks/useNaturalSearch')
    const invoke = vi.fn()
    const calls = []
    const q = new Proxy({}, {
      get: (_, m) => m === 'then'
        ? (res) => res({ data: [{ id: 'x', title: 'Rooftop Brunch', category: 'Food & Drink', price_per_person: 20 }], error: null })
        : (...a) => { calls.push(m, a); return q },
    })
    vi.doMock('../lib/supabase', () => ({ supabase: { functions: { invoke }, from: () => q } }))
    const { useNaturalSearch } = await import('../hooks/useNaturalSearch')
    const { renderHook } = await import('@testing-library/react')
    const { result } = renderHook(() => useNaturalSearch('Kansas City'))
    await act(async () => { await result.current.restore({ query: 'brunch with a view', filters: BRUNCH, source: 'ai' }) })
    expect(invoke).not.toHaveBeenCalled()
    expect(result.current.status).toBe('done')
    expect(result.current.query).toBe('brunch with a view')
    expect(result.current.results.map(r => r.id)).toEqual(['x'])
  })
})
