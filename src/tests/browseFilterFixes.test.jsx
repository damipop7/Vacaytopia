/**
 * Review fixes for Browse sorting and filtering (PR #110):
 * - "Personalized for you" obeys the active filters and never hides a matching card
 * - "Nearest" falls back to Recommended when Near Me is off (also after Back)
 * - on a phone, picking a category keeps the filter drawer open
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { HelmetProvider } from 'react-helmet-async'
import { saveBrowseState } from '../lib/browseSession'
import { personalizedPicks } from '../lib/experienceFilters'

const auth = { user: null }
const near = { status: 'idle', coords: null }
const nearRequest = vi.fn(() => { near.status = 'granted'; near.coords = { lat: 39.09, lng: -94.58 } })
const nearClear = vi.fn(() => { near.status = 'idle'; near.coords = null })

vi.mock('../hooks/useNaturalSearch', () => ({
  useNaturalSearch: () => ({ status: 'idle', query: '', filters: null, source: null, results: [], active: false, run: vi.fn(), restore: vi.fn(), clear: vi.fn() }),
}))
vi.mock('../hooks/useRecommendations', async importOriginal => ({
  ...(await importOriginal()),
  useRecommendations: () => ({ data: EXPS, isLoading: false, error: null }),
}))
vi.mock('../hooks/useQuiz', () => ({ useLatestQuiz: () => ({ data: auth.user ? { interests: ['food'] } : null }) }))
vi.mock('../store/authStore', () => ({ useAuthStore: () => auth }))
vi.mock('../hooks/useNearMe', () => ({
  useNearMe: () => ({ status: near.status, coords: near.coords, request: nearRequest, clear: nearClear }),
}))
vi.mock('../hooks/useWeather', () => ({ useWeather: () => ({ weather: null }) }))
vi.mock('../components/ui/WeatherWidget', () => ({ default: () => null }))
vi.mock('../components/cards/ExperienceCard', () => ({
  default: ({ experience }) => <div data-testid="card">{experience.title}</div>,
}))

// 10 cheap food places score highest, so they'd fill "Personalized" if it ignored filters
const EXPS = [
  ...Array.from({ length: 10 }, (_, i) => ({
    id: `c${i}`, title: `Cheap ${i}`, category: 'Food & Drink', city: 'Kansas City',
    google_price_level: 1, google_rating: 4.5, google_review_count: 100, lat: 39.1, lng: -94.58, _score: 100 - i,
  })),
  ...Array.from({ length: 8 }, (_, i) => ({
    id: `f${i}`, title: `Fancy ${i}`, category: 'Food & Drink', city: 'Kansas City',
    google_price_level: 4, google_rating: 4.6, google_review_count: 100, lat: 39.1, lng: -94.58, _score: 50 - i,
  })),
]

const { default: BrowsePage } = await import('../pages/BrowsePage')

const ui = () => (
  <HelmetProvider>
    <MemoryRouter initialEntries={['/browse']}><BrowsePage /></MemoryRouter>
  </HelmetProvider>
)
const pressedSort = () =>
  within(screen.getAllByRole('group', { name: 'Sort by' })[0])
    .getAllByRole('button').filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.textContent)

beforeEach(() => {
  sessionStorage.clear()
  Element.prototype.scrollIntoView = vi.fn()
  window.scrollTo = vi.fn()
  auth.user = null
  near.status = 'idle'; near.coords = null
})

describe('personalizedPicks', () => {
  it('picks interest matches from the list it is given, in that order, at most 6', () => {
    const list = [{ id: 1, category: 'Outdoors' }, ...EXPS.slice(10)]
    expect(personalizedPicks(list, ['food']).map(e => e.id)).toEqual(['f0', 'f1', 'f2', 'f3', 'f4', 'f5'])
    expect(personalizedPicks(list, [])).toEqual([])
    expect(personalizedPicks(list, undefined)).toEqual([])
  })
})

describe('Personalized for you obeys the Browse filters', () => {
  it('with $$$$ selected, shows only $$$$ cards, each exactly once', () => {
    auth.user = { id: 'u1' }
    saveBrowseState({ filters: { prices: ['4'] } })
    render(ui())
    expect(screen.getByText('Personalized for you')).toBeInTheDocument()
    const titles = screen.getAllByTestId('card').map(c => c.textContent)
    expect(titles.filter(t => t.startsWith('Cheap'))).toEqual([])
    // all 8 $$$$ places: 6 personalized + 2 in the grid, none hidden, none twice
    expect([...titles].sort()).toEqual(EXPS.slice(10).map(e => e.title).sort())
  })

  it('without filters, personalized cards are not repeated in the grid', () => {
    auth.user = { id: 'u1' }
    render(ui())
    const titles = screen.getAllByTestId('card').map(c => c.textContent)
    expect(new Set(titles).size).toBe(titles.length)
  })
})

describe('Nearest needs Near Me', () => {
  it('a restored "Nearest" sort shows as Recommended when Near Me is off', () => {
    saveBrowseState({ sort: 'Nearest' })
    render(ui())
    expect(pressedSort()).toEqual(['Recommended'])
  })

  it('turning Near Me off switches Nearest back to Recommended, and it stays there', () => {
    const { rerender } = render(ui())
    fireEvent.click(screen.getAllByRole('button', { name: /^Near Me$/ })[0])
    rerender(ui())
    fireEvent.click(within(screen.getAllByRole('group', { name: 'Sort by' })[0]).getByRole('button', { name: 'Nearest' }))
    expect(pressedSort()).toEqual(['Nearest'])

    fireEvent.click(screen.getAllByRole('button', { name: /Near Me ✓/ })[0])
    expect(nearClear).toHaveBeenCalled()
    expect(pressedSort()).toEqual(['Recommended'])

    // back on: still Recommended (which means closest first), not a stale Nearest
    fireEvent.click(screen.getAllByRole('button', { name: /^Near Me$/ })[0])
    rerender(ui())
    expect(pressedSort()).toEqual(['Recommended'])
  })
})

describe('mobile filter drawer', () => {
  it('stays open after choosing a category so other filters can be added', () => {
    render(ui())
    fireEvent.click(screen.getByRole('button', { name: /^Filters/ }))
    const drawer = () => screen.getByRole('heading', { name: 'Filters' }).closest('.fixed')
    fireEvent.click(within(drawer()).getByRole('button', { name: 'Food & Drink' }))
    expect(screen.getByRole('button', { name: 'Close filters' })).toBeInTheDocument()
    fireEvent.click(within(drawer()).getByRole('button', { name: 'Price $$$$' }))
    fireEvent.click(within(drawer()).getByRole('button', { name: /^Show 8 experiences$/ }))
    expect(screen.queryByRole('button', { name: 'Close filters' })).not.toBeInTheDocument()
  })
})
