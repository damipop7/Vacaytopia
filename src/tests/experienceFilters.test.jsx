/** Sorting and filtering for experience lists: shared rules, Browse panel, Saved list. */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { HelmetProvider } from 'react-helmet-async'
import {
  sortExperiences, matchesFilters, priceSortValue, priceLevelOf, vibeOptions, sanitizeFilters,
  countActiveFilters, EMPTY_FILTERS, SORT_OPTIONS,
} from '../lib/experienceFilters'

// Loose Park area / Crossroads / River Market coordinates
const CROSSROADS = { lat: 39.0907, lng: -94.5828 }
const E = {
  free:    { id: 'free', title: 'Loose Park', category: 'Outdoors', experience_type: 'outdoor_free', google_rating: 4.8, google_review_count: 6481, vibe_tags: ['outdoors', 'family-friendly'] },
  cheap:   { id: 'cheap', title: 'KC Burgers', category: 'Food & Drink', google_price_level: 1, google_rating: 4.5, google_review_count: 501, vibe_tags: ['cheap-eats', 'family-friendly'], ...CROSSROADS },
  menu:    { id: 'menu', title: "Arthur Bryant's", category: 'Food & Drink', experience_menus: [{ price_min: 5.5, price_max: 25 }], google_price_level: 2, google_rating: 4.2, google_review_count: 10082, vibe_tags: ['bbq', 'kc-classic'] },
  fancy:   { id: 'fancy', title: 'Bluestem', category: 'Food & Drink', google_price_level: 4, google_rating: 4.7, google_review_count: 900, vibe_tags: ['date-night', 'splurge'], ...CROSSROADS },
  unknown: { id: 'unknown', title: 'Mystery Bar', category: 'Nightlife', price_per_person: 0, google_rating: null, vibe_tags: [] },
}
const ALL = Object.values(E)
const ids = list => list.map(e => e.id)

describe('price for sorting and filtering', () => {
  it('free is 0, a menu uses its lowest price, a tier its typical price, unknown is null', () => {
    expect(priceSortValue(E.free)).toBe(0)
    expect(priceSortValue(E.menu)).toBe(5.5)
    expect(priceSortValue(E.cheap)).toBe(10)
    expect(priceSortValue(E.fancy)).toBe(100)
    expect(priceSortValue(E.unknown)).toBeNull() // price_per_person 0 means unknown, never free
    expect(priceLevelOf(E.free)).toBe('free')
    expect(priceLevelOf(E.unknown)).toBeNull()
  })
})

describe('sortExperiences', () => {
  it('puts unknown prices last in both directions (they used to sort first as $0)', () => {
    expect(ids(sortExperiences(ALL, 'Price ↑'))).toEqual(['free', 'menu', 'cheap', 'fancy', 'unknown'])
    expect(ids(sortExperiences(ALL, 'Price ↓'))).toEqual(['fancy', 'cheap', 'menu', 'free', 'unknown'])
  })
  it('Top Rated is review-weighted, Most reviewed counts Google reviews, A–Z by name', () => {
    expect(ids(sortExperiences(ALL, 'Top Rated'))[0]).toBe('free')
    expect(ids(sortExperiences(ALL, 'Most reviewed'))).toEqual(['menu', 'free', 'fancy', 'cheap', 'unknown'])
    expect(ids(sortExperiences(ALL, 'A–Z'))).toEqual(['menu', 'fancy', 'cheap', 'free', 'unknown'])
  })
  it('Nearest uses distance, places without one last', () => {
    const list = [{ id: 'a', _distMi: 3 }, { id: 'b', _distMi: null }, { id: 'c', _distMi: 0.4 }]
    expect(ids(sortExperiences(list, 'Nearest'))).toEqual(['c', 'a', 'b'])
  })
  it('Recommended keeps the page’s own order and never mutates the input', () => {
    const copy = [...ALL]
    expect(ids(sortExperiences(ALL, 'Recommended', (a, b) => a.title.localeCompare(b.title)))[0]).toBe('menu')
    expect(ALL).toEqual(copy)
  })
})

describe('matchesFilters', () => {
  const f = patch => ({ ...EMPTY_FILTERS, ...patch })
  it('price levels: free and tiers; unknown prices only pass with no price filter', () => {
    expect(ids(ALL.filter(e => matchesFilters(e, f({ prices: ['free', '1'] }))))).toEqual(['free', 'cheap'])
    expect(ids(ALL.filter(e => matchesFilters(e, f({ prices: ['4'] }))))).toEqual(['fancy'])
    expect(ALL.filter(e => matchesFilters(e, EMPTY_FILTERS))).toHaveLength(5)
  })
  it('rating: unrated places drop out of 4.0+', () => {
    expect(ids(ALL.filter(e => matchesFilters(e, f({ minRating: 4.5 }))))).toEqual(['free', 'cheap', 'fancy'])
    expect(ALL.filter(e => matchesFilters(e, f({ minRating: 4 })))).not.toContainEqual(E.unknown)
  })
  it('neighborhood and vibes (all chosen vibes must match)', () => {
    expect(ids(ALL.filter(e => matchesFilters(e, f({ district: 'crossroads' }))))).toEqual(['cheap', 'fancy'])
    expect(ids(ALL.filter(e => matchesFilters(e, f({ vibes: ['family-friendly'] }))))).toEqual(['free', 'cheap'])
    expect(ids(ALL.filter(e => matchesFilters(e, f({ vibes: ['family-friendly', 'cheap-eats'] }))))).toEqual(['cheap'])
  })
  it('counts active filters and cleans stored ones', () => {
    expect(countActiveFilters(f({ prices: ['1', '2'], minRating: 4, vibes: ['bbq', 'brunch'] }))).toBe(4)
    expect(sanitizeFilters({ prices: ['1', 'bogus', '1'], minRating: 3.2, district: 'mars', vibes: ['bbq', 'nope'] }))
      .toEqual({ prices: ['1'], minRating: 0, district: null, vibes: ['bbq'] })
    expect(sanitizeFilters(null)).toEqual({ ...EMPTY_FILTERS })
  })
  it('offers featured vibes people browse by, skipping rare and practical ones', () => {
    expect(vibeOptions(ALL, 5, 2)).toEqual(['family-friendly'])
    expect(vibeOptions(ALL, 16, 1)).toEqual(['date-night', 'family-friendly', 'kc-classic', 'cheap-eats', 'bbq'])
    expect(vibeOptions([{ vibe_tags: ['walk-in'] }, { vibe_tags: ['walk-in'] }], 16, 1)).toEqual([])
  })
})

// ── Browse page ──────────────────────────────────────────────────────────────

let mockExperiences = ALL.map((e, i) => ({ ...e, city: 'Kansas City', _score: 10 - i }))
vi.mock('../hooks/useRecommendations', async importOriginal => ({
  ...(await importOriginal()),
  useRecommendations: () => ({ data: mockExperiences, isLoading: false, error: null }),
}))
vi.mock('../hooks/useNaturalSearch', () => ({
  useNaturalSearch: () => ({ status: 'idle', query: '', filters: null, source: null, results: [], active: false, run: vi.fn(), restore: vi.fn(), clear: vi.fn() }),
}))
vi.mock('../hooks/useQuiz', () => ({ useLatestQuiz: () => ({ data: null }) }))
vi.mock('../store/authStore', () => ({ useAuthStore: () => ({ user: null }) }))
vi.mock('../hooks/useNearMe', () => ({ useNearMe: () => ({ status: 'idle', coords: null, request: vi.fn(), clear: vi.fn() }) }))
vi.mock('../hooks/useWeather', () => ({ useWeather: () => ({ weather: null }) }))
vi.mock('../components/ui/WeatherWidget', () => ({ default: () => null }))
vi.mock('../components/cards/ExperienceCard', () => ({
  default: ({ experience }) => <div data-testid="card">{experience.title}</div>,
}))

const { default: BrowsePage } = await import('../pages/BrowsePage')
const { default: SavedList } = await import('../components/profile/SavedList')

function renderBrowse() {
  render(<HelmetProvider><MemoryRouter initialEntries={['/browse']}><BrowsePage /></MemoryRouter></HelmetProvider>)
  return within(screen.getAllByTestId('filter-panel')[0])
}
const titles = () => screen.getAllByTestId('card').map(c => c.textContent)

beforeEach(() => {
  sessionStorage.clear()
  Element.prototype.scrollIntoView = vi.fn()
  window.scrollTo = vi.fn()
  mockExperiences = ALL.map((e, i) => ({ ...e, city: 'Kansas City', _score: 10 - i }))
})

describe('Browse sort and filter panel', () => {
  it('offers every sort except Nearest until Near Me is on', () => {
    const panel = renderBrowse()
    const group = panel.getByRole('group', { name: 'Sort by' })
    const names = within(group).getAllByRole('button').map(b => b.textContent)
    expect(names).toEqual(SORT_OPTIONS.filter(s => s !== 'Nearest'))
  })

  it('sorts by price with unknown prices last', () => {
    const panel = renderBrowse()
    fireEvent.click(panel.getByRole('button', { name: 'Price ↑' }))
    expect(titles()).toEqual(['Loose Park', "Arthur Bryant's", 'KC Burgers', 'Bluestem', 'Mystery Bar'])
  })

  it('filters by price level, rating, neighborhood and vibe, and clears them', () => {
    const panel = renderBrowse()
    fireEvent.click(panel.getByRole('button', { name: 'Price $' }))
    fireEvent.click(panel.getByRole('button', { name: 'Free' }))
    expect(titles()).toEqual(['Loose Park', 'KC Burgers'])

    fireEvent.click(panel.getByRole('button', { name: 'Clear 1 filter' }))
    fireEvent.click(panel.getByRole('button', { name: 'Rated 4.5+' }))
    expect(titles().sort()).toEqual(['Bluestem', 'KC Burgers', 'Loose Park'])

    fireEvent.change(panel.getByLabelText('Neighborhood'), { target: { value: 'crossroads' } })
    expect(titles().sort()).toEqual(['Bluestem', 'KC Burgers'])
    expect(screen.getByText('2 experiences')).toBeInTheDocument()
    fireEvent.click(panel.getByRole('button', { name: 'Clear 2 filters' }))
    expect(titles()).toHaveLength(5)
  })

  it('remembers the filters when you come back', () => {
    const panel = renderBrowse()
    fireEvent.click(panel.getByRole('button', { name: 'Price $$$$' }))
    expect(JSON.parse(sessionStorage.getItem('vtopia_browse_state')).filters.prices).toEqual(['4'])
  })
})

// ── Saved list ───────────────────────────────────────────────────────────────

describe('Saved list sort and filters', () => {
  const saved = [E.unknown, E.fancy, E.free, E.cheap] // newest first, as useWishlist returns it

  it('starts with recently saved, and can sort by rating or name', () => {
    render(<SavedList wishlist={saved} />)
    expect(titles()).toEqual(['Mystery Bar', 'Bluestem', 'Loose Park', 'KC Burgers'])
    fireEvent.change(screen.getByLabelText('Sort saved experiences'), { target: { value: 'A–Z' } })
    expect(titles()).toEqual(['Bluestem', 'KC Burgers', 'Loose Park', 'Mystery Bar'])
    fireEvent.change(screen.getByLabelText('Sort saved experiences'), { target: { value: 'Price ↑' } })
    expect(titles().at(-1)).toBe('Mystery Bar')
  })

  it('filters by category and price, with a way back', () => {
    render(<SavedList wishlist={saved} />)
    fireEvent.change(screen.getByLabelText('Filter by category'), { target: { value: 'Food & Drink' } })
    expect(titles()).toEqual(['Bluestem', 'KC Burgers'])
    expect(screen.getByText('Showing 2 of 4')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Filter by price'), { target: { value: 'free' } })
    expect(screen.getByText(/Nothing saved matches/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Show all' }))
    expect(titles()).toHaveLength(4)
  })

  it('hides the toolbar for a single saved place', () => {
    render(<SavedList wishlist={[E.free]} />)
    expect(screen.queryByTestId('saved-toolbar')).not.toBeInTheDocument()
  })
})
