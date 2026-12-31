/**
 * Filters live in the URL (shareable, survive refresh) AND in sessionStorage
 * (search text, depth, scroll: this tab only). The typed or AI search text is
 * never put in the URL. The 3D map gets the same filters.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter, Routes, Route, Link, useLocation } from 'react-router-dom'
import { HelmetProvider } from 'react-helmet-async'
import { filtersToParams, paramsToFilters, mergeFilterParams, hasFilterParams } from '../lib/filterParams'

// ── filterParams ─────────────────────────────────────────────────────────────

describe('filterParams', () => {
  it('round-trips every filter and leaves defaults out of the link', () => {
    const state = { category: 'Nightlife', sort: 'Top Rated', openNow: true, goodForToday: true, budget: 60,
      filters: { prices: ['1', 'free'], minRating: 4.5, district: 'crossroads', vibes: ['date-night'] } }
    const p = filtersToParams(state)
    expect(Object.fromEntries(p)).toEqual({ category: 'Nightlife', sort: 'Top Rated', price: '1,free', rating: '4.5',
      area: 'crossroads', vibe: 'date-night', open: '1', today: '1', max: '60' })
    expect(paramsToFilters(p)).toEqual(state)
    expect(filtersToParams({}).toString()).toBe('')
    expect(paramsToFilters(new URLSearchParams())).toBeNull()
  })

  it('never carries search text, and drops "Nearest" (it needs a location)', () => {
    const p = filtersToParams({ search: 'my address is 12 Main St', nl: { query: 'secret' }, sort: 'Nearest' })
    expect(p.toString()).toBe('')
    expect(paramsToFilters(new URLSearchParams('sort=Nearest&q=hello'))?.sort).toBe('Recommended')
  })

  it('cleans hand-edited links instead of trusting them', () => {
    const s = paramsToFilters(new URLSearchParams('category=Hacking&price=9,free&rating=3&area=mars&vibe=<script>&max=-5&open=yes'))
    expect(s).toEqual({ category: 'all', sort: 'Recommended', openNow: false, goodForToday: false, budget: 500,
      filters: { prices: ['free'], minRating: 0, district: null, vibes: [] } })
  })

  it('replaces only its own keys', () => {
    const out = mergeFilterParams(new URLSearchParams('utm_source=ig&price=4'), new URLSearchParams('category=Sports'))
    expect(out.toString()).toBe('utm_source=ig&category=Sports')
    expect(hasFilterParams(new URLSearchParams('utm_source=ig'))).toBe(false)
  })
})

// ── Browse ───────────────────────────────────────────────────────────────────

vi.mock('../hooks/useNaturalSearch', () => ({
  useNaturalSearch: () => ({ status: 'idle', query: '', filters: null, source: null, results: [], active: false, run: vi.fn(), restore: vi.fn(), clear: vi.fn() }),
}))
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

const EXPS = [
  ...Array.from({ length: 5 }, (_, i) => ({ id: `f${i}`, title: `Food ${i}`, category: 'Food & Drink', city: 'Kansas City', price_per_person: 10, _score: 50 })),
  ...Array.from({ length: 3 }, (_, i) => ({ id: `o${i}`, title: `Park ${i}`, category: 'Outdoors', city: 'Kansas City', price_per_person: 0, _score: 40 })),
]

const { default: BrowsePage } = await import('../pages/BrowsePage')

function Where() {
  const { pathname, search } = useLocation()
  return <output data-testid="where">{pathname + search}</output>
}

function renderBrowse(url) {
  return render(
    <HelmetProvider>
      <MemoryRouter initialEntries={[url]}>
        <Where />
        <Routes>
          <Route path="/browse" element={<BrowsePage />} />
          <Route path="/experience/:id" element={<div />} />
        </Routes>
      </MemoryRouter>
    </HelmetProvider>,
  )
}

beforeEach(() => {
  sessionStorage.clear()
  Element.prototype.scrollIntoView = vi.fn()
  window.scrollTo = vi.fn()
})

describe('Browse filters in the URL', () => {
  it('a link with ?category= opens Browse on that category (Home\'s category buttons)', () => {
    renderBrowse('/browse?category=Outdoors')
    const cards = screen.getAllByTestId('card')
    expect(cards).toHaveLength(3)
    expect(cards.every(c => c.textContent.startsWith('Park'))).toBe(true)
  })

  it('choosing a filter writes it to the URL, but typed search text stays out', () => {
    renderBrowse('/browse')
    fireEvent.click(screen.getAllByRole('button', { name: /^Outdoors$/ })[0])
    expect(screen.getByTestId('where').textContent).toBe('/browse?category=Outdoors')
    fireEvent.change(screen.getByLabelText(/^Search experiences/), { target: { value: 'park near my house' } })
    expect(screen.getByTestId('where').textContent).toBe('/browse?category=Outdoors')
    // ...while the tab still remembers the text (sessionStorage)
    expect(sessionStorage.getItem('vtopia_browse_state')).toContain('park near my house')
  })

  it('choosing "All" clears the URL again', () => {
    renderBrowse('/browse?category=Outdoors')
    fireEvent.click(screen.getAllByRole('button', { name: /^All$/ })[0])
    expect(screen.getByTestId('where').textContent).toBe('/browse')
    expect(screen.getAllByTestId('card')).toHaveLength(8)
  })
})

// ── 3D map ───────────────────────────────────────────────────────────────────

vi.mock('maplibre-gl', () => {
  class FakeMap {
    constructor() { this.handlers = {}; this.layers = new Map(); this.sources = new Map() }
    on(ev, a, b) { (this.handlers[ev] ||= []).push(b || a); return this }
    once() { return this }
    addControl() {}
    getStyle() { return { layers: [] } }
    getLayer(id) { return this.layers.get(id) }
    setLayoutProperty() {} setPaintProperty() {}
    addLayer(l) { this.layers.set(l.id, l) }
    addSource(id, s) { this.sources.set(id, { ...s, setData() {} }) }
    getSource(id) { return this.sources.get(id) }
    setFeatureState() {} setStyle() {}
    flyTo() {} easeTo() {} jumpTo() {} stop() {}
    getZoom() { return 12 }
    getCanvas() { return { style: {} } }
    queryRenderedFeatures() { return [] }
    remove() {}
  }
  class Ctrl { on() {} }
  return { default: { Map: FakeMap, NavigationControl: Ctrl, GeolocateControl: Ctrl } }
})

const { default: CityExplorer3D } = await import('../components/explore/CityExplorer3D')

const MAP_EXP = [
  { id: 'm1', title: 'Cheap Eats', category: 'Food & Drink', lat: 39.09, lng: -94.58, price_tier: 1, google_rating: 4.6, google_review_count: 100 },
  { id: 'm2', title: 'Fancy Place', category: 'Food & Drink', lat: 39.1, lng: -94.59, price_tier: 4, google_rating: 4.2, google_review_count: 100 },
  { id: 'm3', title: 'Mid Bar', category: 'Nightlife', lat: 39.08, lng: -94.57, price_tier: 2, google_rating: 3.9, google_review_count: 100 },
]

function renderMap(url = '/explore') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Where />
      <Routes><Route path="/explore" element={<CityExplorer3D experiences={MAP_EXP} />} /></Routes>
    </MemoryRouter>,
  )
}

describe('3D map filters', () => {
  it('filters by price and rating, and shows how many places match', () => {
    renderMap()
    fireEvent.click(screen.getByRole('button', { name: /^Filters/ }))
    const panel = screen.getByRole('group', { name: 'Map filters' })
    expect(panel).toHaveTextContent('3 places')
    fireEvent.click(screen.getByRole('button', { name: '$' }))
    expect(panel).toHaveTextContent('1 place')
    fireEvent.click(screen.getByRole('button', { name: '$' }))
    fireEvent.click(screen.getByRole('button', { name: '4.0+' }))
    expect(panel).toHaveTextContent('2 places')
    expect(screen.getByRole('button', { name: /^Filters \(1\)/ })).toBeInTheDocument()
    expect(screen.getByTestId('where').textContent).toBe('/explore?rating=4')
  })

  it('opens with the filters from a shared link, and Clear resets them', () => {
    renderMap('/explore?category=Food+%26+Drink&price=4')
    fireEvent.click(screen.getByRole('button', { name: /^Filters \(1\)/ }))
    expect(screen.getByRole('group', { name: 'Map filters' })).toHaveTextContent('1 place')
    expect(screen.getByLabelText('Show category')).toHaveValue('Food & Drink')
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(screen.getByRole('group', { name: 'Map filters' })).toHaveTextContent('2 places') // still Food & Drink
    expect(screen.getByTestId('where').textContent).toBe('/explore?category=Food+%26+Drink')
  })
})
