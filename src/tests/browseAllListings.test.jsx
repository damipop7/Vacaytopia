/**
 * Browse used to fetch `.limit(40)` with no order, so recommendations, search
 * and filters only ever saw an arbitrary 40 of ~510 KC listings.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { HelmetProvider } from 'react-helmet-async'

// ── applyExperienceQuery ─────────────────────────────────────────────────────

const { applyExperienceQuery, fetchAllPages } = await import('../hooks/useRecommendations')

/** Records every builder call so the query can be asserted without Supabase. */
function fakeQuery() {
  const calls = []
  const q = new Proxy({}, {
    get: (_, method) => (...args) => { calls.push([method, ...args]); return q },
  })
  return { q, calls }
}

describe('applyExperienceQuery', () => {
  it('fetches every active listing when no limit is given', () => {
    const { q, calls } = fakeQuery()
    applyExperienceQuery(q, {})
    expect(calls).toContainEqual(['eq', 'is_active', true])
    expect(calls.some(([m]) => m === 'limit')).toBe(false)
  })

  it('orders by Google rating (nulls last) then id, so results are stable', () => {
    const { q, calls } = fakeQuery()
    applyExperienceQuery(q, { limit: 6 })
    const orders = calls.filter(([m]) => m === 'order')
    expect(orders).toEqual([
      ['order', 'google_rating', { ascending: false, nullsFirst: false }],
      ['order', 'id', { ascending: true }],
    ])
    // short lists skip places with few reviews; the limit comes after the order
    expect(calls).toContainEqual(['gte', 'google_review_count', 50])
    const idx = m => calls.findIndex(([name]) => name === m)
    expect(idx('limit')).toBeGreaterThan(idx('order'))
    expect(calls).toContainEqual(['limit', 6])
  })

  it('applies category, city and budget filters, skipping "all" and the max budget', () => {
    const { q, calls } = fakeQuery()
    applyExperienceQuery(q, { city: 'Kansas City', category: 'Outdoors', maxBudget: 100 })
    expect(calls).toContainEqual(['eq', 'city', 'Kansas City'])
    expect(calls).toContainEqual(['eq', 'category', 'Outdoors'])
    expect(calls).toContainEqual(['lte', 'price_per_person', 100])

    const other = fakeQuery()
    applyExperienceQuery(other.q, { city: 'all', category: 'all', maxBudget: 500 })
    expect(other.calls.filter(([m]) => m === 'eq')).toEqual([['eq', 'is_active', true]])
    expect(other.calls.some(([m]) => m === 'lte')).toBe(false)
  })
})

describe('fetchAllPages', () => {
  // Simulates PostgREST: a table of `total` rows, at most `pageSize` per request
  function table(total) {
    const ranges = []
    const makeQuery = () => ({
      range: async (from, to) => {
        ranges.push([from, to])
        const end = Math.min(to + 1, total)
        return { data: Array.from({ length: Math.max(0, end - from) }, (_, i) => ({ id: from + i })), error: null }
      },
    })
    return { makeQuery, ranges }
  }

  it('gets every row past the 1000-row cap (KC has ~1,300)', async () => {
    const { makeQuery, ranges } = table(1275)
    const rows = await fetchAllPages(makeQuery)
    expect(rows).toHaveLength(1275)
    expect(new Set(rows.map(r => r.id)).size).toBe(1275)
    expect(ranges).toEqual([[0, 999], [1000, 1999]])
  })

  it('makes one extra request when the total is an exact multiple of the page', async () => {
    const { makeQuery, ranges } = table(4)
    expect(await fetchAllPages(makeQuery, 2)).toHaveLength(4)
    expect(ranges).toEqual([[0, 1], [2, 3], [4, 5]])
  })

  it('handles an empty table and throws Supabase errors', async () => {
    expect(await fetchAllPages(table(0).makeQuery)).toEqual([])
    const failing = () => ({ range: async () => ({ data: null, error: new Error('boom') }) })
    await expect(fetchAllPages(failing)).rejects.toThrow('boom')
  })
})

// ── BrowsePage paging ────────────────────────────────────────────────────────

const recsArgs = []
let mockExperiences = []

vi.mock('../hooks/useRecommendations', async importOriginal => ({
  ...(await importOriginal()),
  useRecommendations: args => {
    recsArgs.push(args)
    return { data: mockExperiences, isLoading: false, error: null }
  },
}))
vi.mock('../hooks/useQuiz', () => ({ useLatestQuiz: () => ({ data: null }) }))
vi.mock('../store/authStore', () => ({ useAuthStore: () => ({ user: null }) }))
vi.mock('../hooks/useNearMe', () => ({
  useNearMe: () => ({ status: 'idle', coords: null, request: vi.fn(), clear: vi.fn() }),
}))
vi.mock('../hooks/useWeather', () => ({ useWeather: () => ({ weather: null }) }))
vi.mock('../components/ui/WeatherWidget', () => ({ default: () => null }))
vi.mock('../components/cards/ExperienceCard', () => ({
  default: ({ experience }) => <div data-testid="card">{experience.title}</div>,
}))

const { default: BrowsePage, BROWSE_PAGE_SIZE } = await import('../pages/BrowsePage')

const makeExperiences = n => Array.from({ length: n }, (_, i) => ({
  id: `e${i}`,
  title: i === n - 1 ? 'Last Hidden Gem' : `Spot ${i}`,
  category: 'Food & Drink',
  city: 'Kansas City',
  price_per_person: 10,
  rating: 4,
  _score: n - i,
}))

function renderBrowse() {
  return render(
    <HelmetProvider>
      <MemoryRouter initialEntries={['/browse']}>
        <BrowsePage />
      </MemoryRouter>
    </HelmetProvider>
  )
}

describe('BrowsePage', () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn() // not implemented in jsdom
    sessionStorage.clear() // Browse remembers the last search per tab
    recsArgs.length = 0
    mockExperiences = makeExperiences(60)
  })

  it('asks for every listing (no limit)', () => {
    renderBrowse()
    expect(recsArgs.length).toBeGreaterThan(0)
    expect(recsArgs.every(a => a.limit === undefined)).toBe(true)
  })

  it('counts all listings but draws one page, and "Show more" adds the next', () => {
    renderBrowse()
    expect(screen.getByText('60 experiences')).toBeInTheDocument()
    expect(screen.getAllByTestId('card')).toHaveLength(BROWSE_PAGE_SIZE)
    expect(screen.getByText(`Showing ${BROWSE_PAGE_SIZE} of 60`)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Show more' }))
    expect(screen.getAllByTestId('card')).toHaveLength(BROWSE_PAGE_SIZE * 2)

    fireEvent.click(screen.getByRole('button', { name: 'Show more' }))
    expect(screen.getAllByTestId('card')).toHaveLength(60)
    expect(screen.queryByRole('button', { name: 'Show more' })).not.toBeInTheDocument()
  })

  it('search finds a listing beyond the first page', () => {
    renderBrowse()
    expect(screen.queryByText('Last Hidden Gem')).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText(/^Search experiences/), { target: { value: 'hidden gem' } })
    expect(screen.getByText('Last Hidden Gem')).toBeInTheDocument()
  })

  it('starts paging over when the search changes', () => {
    renderBrowse()
    fireEvent.click(screen.getByRole('button', { name: 'Show more' }))
    expect(screen.getAllByTestId('card')).toHaveLength(BROWSE_PAGE_SIZE * 2)

    fireEvent.change(screen.getByLabelText(/^Search experiences/), { target: { value: 'spot' } })
    expect(screen.getAllByTestId('card')).toHaveLength(BROWSE_PAGE_SIZE)
  })

  it('moving the budget slider or switching category never changes the query', () => {
    const { container } = renderBrowse()
    const slider = container.querySelector('input[type="range"]')
    for (const v of [400, 300, 150, 40]) fireEvent.change(slider, { target: { value: String(v) } })
    fireEvent.click(screen.getAllByRole('button', { name: 'Outdoors' })[0])

    const keys = new Set(recsArgs.map(a => JSON.stringify(a)))
    expect([...keys]).toEqual([JSON.stringify({ city: 'Kansas City' })])
  })

  it('filters category and budget in the browser', () => {
    mockExperiences = [
      { id: 'a', title: 'Cheap Eats',   category: 'Food & Drink', city: 'Kansas City', price_per_person: 10,   rating: 4, _score: 3 },
      { id: 'b', title: 'Fancy Dinner', category: 'Food & Drink', city: 'Kansas City', price_per_person: 200,  rating: 4, _score: 2 },
      { id: 'c', title: 'Trail Walk',   category: 'Outdoors',     city: 'Kansas City', price_per_person: 0,    rating: 4, _score: 1 },
      { id: 'd', title: 'Mystery Spot', category: 'Outdoors',     city: 'Kansas City', price_per_person: null, rating: 4, _score: 0 },
    ]
    const { container } = renderBrowse()
    const titles = () => screen.getAllByTestId('card').map(c => c.textContent)
    expect(titles()).toEqual(['Cheap Eats', 'Fancy Dinner', 'Trail Walk', 'Mystery Spot'])

    fireEvent.change(container.querySelector('input[type="range"]'), { target: { value: '50' } })
    expect(titles()).toEqual(['Cheap Eats', 'Trail Walk'])

    fireEvent.click(screen.getAllByRole('button', { name: 'Outdoors' })[0])
    expect(titles()).toEqual(['Trail Walk'])
  })

  it('going back to an earlier search starts paging over', () => {
    renderBrowse()
    const search = screen.getByLabelText(/^Search experiences/)
    fireEvent.click(screen.getByRole('button', { name: 'Show more' }))
    expect(screen.getAllByTestId('card')).toHaveLength(BROWSE_PAGE_SIZE * 2)

    fireEvent.change(search, { target: { value: 'spot' } })
    fireEvent.change(search, { target: { value: '' } })
    expect(screen.getAllByTestId('card')).toHaveLength(BROWSE_PAGE_SIZE)
  })

  it('shows no "Show more" when everything fits on one page', () => {
    mockExperiences = makeExperiences(5)
    renderBrowse()
    expect(screen.getAllByTestId('card')).toHaveLength(5)
    expect(screen.queryByRole('button', { name: 'Show more' })).not.toBeInTheDocument()
  })
})
