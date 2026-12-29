import { useState, useEffect, useRef } from 'react'
import { useParams, Link, Navigate, useNavigationType } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'
import { useRecommendations } from '../hooks/useRecommendations'
import { useLatestQuiz } from '../hooks/useQuiz'
import { useAuthStore } from '../store/authStore'
import { useNearMe } from '../hooks/useNearMe'
import { useNaturalSearch } from '../hooks/useNaturalSearch'
import { describeNlFilters, looksLikeNaturalLanguage } from '../lib/nlSearch'
import { rankScore } from '../lib/rating'
import { useWeather } from '../hooks/useWeather'
import WeatherWidget from '../components/ui/WeatherWidget'
import ExperienceCard from '../components/cards/ExperienceCard'
import CollapsibleSection from '../components/ui/CollapsibleSection'
import { HOME_CITY, HOME_CITY_SLUG } from '../lib/cityConfig'
import { QUIZ_INTERESTS } from '../lib/travelQuiz'
import { distanceMi } from '../lib/geo'
import { loadBrowseState, saveBrowseState } from '../lib/browseSession'
import { Clock, SlidersHorizontal, X, Navigation, Box, Sparkles } from 'lucide-react'


const CATEGORIES = [
  { value: 'all',           label: 'All'          },
  { value: 'Food & Drink',  label: 'Food & Drink' },
  { value: 'Outdoors',      label: 'Outdoors'     },
  { value: 'Nightlife',     label: 'Nightlife'    },
  { value: 'Sports',        label: 'Sports'       },
  { value: 'Arts & Culture',label: 'Arts'         },
  { value: 'Wellness',      label: 'Wellness'     },
]

/** Cards rendered per "Show more" step: all listings are scored, only a page is drawn. */
export const BROWSE_PAGE_SIZE = 24

const SORTS = ['Recommended', 'Price ↑', 'Price ↓', 'Top Rated']

const RADIUS_OPTIONS = [
  { label: 'Walk (½ mi)', value: 0.5 },
  { label: '1 mi',        value: 1   },
  { label: '5 mi',        value: 5   },
  { label: 'Any',         value: null },
]

export default function BrowsePage() {
  const { city: cityParam } = useParams()

  // Vtopia is KC-only: any other /browse/:city slug (old links, the sitemap,
  // bookmarks) redirects to /browse/kansas-city.
  const shouldRedirect = !!cityParam && cityParam.toLowerCase() !== HOME_CITY_SLUG
  const city = HOME_CITY

  // All hooks must be called before any early return (Rules of Hooks)
  // Coming back from a listing: start from the search the visitor left (this tab only)
  const [saved] = useState(() => loadBrowseState())
  const cameBack = useNavigationType() === 'POP' // browser/app Back, not a fresh menu click
  const [category, setCategory] = useState(saved?.category ?? 'all')
  const [budget,   setBudget]   = useState(saved?.budget ?? 500)
  const [sort,     setSort]     = useState(saved?.sort ?? 'Recommended')
  const [search,   setSearch]   = useState(saved?.search ?? '')
  const [openNow,       setOpenNow]       = useState(saved?.openNow ?? false)
  const [mobileFilters, setMobileFilters] = useState(false)
  const [radius,        setRadius]        = useState(null)  // miles, null = any
  const pillBarRef  = useRef(null)
  const activePillRef = useRef(null)

  const { status: nearStatus, coords: nearCoords, request: requestNear, clear: clearNear } = useNearMe()
  const nearMeActive = nearStatus === 'granted'
  const [goodForToday, setGoodForToday] = useState(saved?.goodForToday ?? false)

  // "Show more" paging; starts over whenever a filter, sort or search changes
  const filterKey = [category, budget, sort, search, openNow, goodForToday, nearMeActive, radius].join('|')
  const [paging, setPaging] = useState({ key: filterKey, count: saved?.count ?? BROWSE_PAGE_SIZE })
  if (paging.key !== filterKey) {
    // Filters changed: start over (adjusting state during render, so going back
    // to an earlier filter combination doesn't restore its old depth)
    setPaging({ key: filterKey, count: BROWSE_PAGE_SIZE })
  }
  const visibleCount = paging.key === filterKey ? paging.count : BROWSE_PAGE_SIZE
  const setVisibleCount = next => setPaging(p => ({ key: filterKey, count: next(p.count) }))
  const { weather: todayWeather } = useWeather('kansas-city')
  const todayIsRainy = todayWeather?.[0]?.isRainy ?? false
  const INDOOR_CATS = new Set(['Food & Drink', 'Arts & Culture', 'Nightlife', 'Wellness'])
  const OUTDOOR_CATS = new Set(['Outdoors', 'Sports'])

  function toggleNearMe() {
    if (nearMeActive) {
      clearNear()
      setRadius(null)
    } else {
      requestNear()
    }
  }

  useEffect(() => {
    if (activePillRef.current && pillBarRef.current) {
      activePillRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' })
    }
  }, [category])

  const { user } = useAuthStore()
  const { data: quizData } = useLatestQuiz()

  // Fetch the whole catalogue once (no limit, no category/budget in the query):
  // filtering happens below, so moving the budget slider or switching category
  // never re-downloads ~1,300 listings.
  const { data: experiences = [], isLoading: baseLoading, error } = useRecommendations({ city })

  // Natural-language search ("cheap date night with live music") queries every
  // listing server-side and replaces the base results until cleared.
  const nl = useNaturalSearch(city)
  const isLoading = baseLoading || nl.status === 'loading'

  // Restore a saved AI search (database only, no new AI call)
  const restoreNl = nl.restore
  useEffect(() => {
    if (saved?.nl) restoreNl(saved.nl)
  }, [saved, restoreNl])

  // Remember the search, filters, depth and scroll for when the visitor comes back
  const nlSnapshot = nl.status === 'done' ? { query: nl.query, filters: nl.filters, source: nl.source }
    : nl.status === 'loading' && saved?.nl?.query === nl.query ? saved.nl // still restoring
    : null
  const snapshot = useRef(null)
  useEffect(() => {
    snapshot.current = { search, category, budget, sort, openNow, goodForToday, count: visibleCount, nl: nlSnapshot }
    saveBrowseState({ ...snapshot.current, scrollY: window.scrollY })
  })
  useEffect(() => {
    // scroll position is read when leaving (clicking a card unmounts this page)
    const save = () => saveBrowseState({ ...snapshot.current, scrollY: window.scrollY })
    window.addEventListener('pagehide', save)
    return () => { save(); window.removeEventListener('pagehide', save) }
  }, [])
  // ...and put the visitor back where they were once the results are drawn
  const scrolledBack = useRef(!cameBack || !saved?.scrollY)
  useEffect(() => {
    if (scrolledBack.current || isLoading) return
    if (saved.nl && nl.status !== 'done') return
    scrolledBack.current = true
    requestAnimationFrame(() => window.scrollTo(0, saved.scrollY))
  }, [isLoading, saved, nl.status])
  const source = nl.active ? nl.results : experiences

  function submitSearch(e) {
    e.preventDefault()
    const q = search.trim()
    if (!q) { nl.clear(); return }
    if (looksLikeNaturalLanguage(q)) {
      setCategory('all')
      setBudget(500)
      nl.run(q).then(filters => { if (filters?.open_now) setOpenNow(true) })
    }
  }

  function clearNaturalSearch() {
    nl.clear()
    setSearch('')
  }

  // "Open now" check using hours JSONB field (populated by enrichment pipeline)
  function isOpenNow(exp) {
    if (!exp.hours) return true // no hours data — assume open
    const now  = new Date()
    const day  = ['sun','mon','tue','wed','thu','fri','sat'][now.getDay()]
    const slot = exp.hours[day]
    if (!slot || slot === 'closed') return false
    const [openStr, closeStr] = slot.split('-')
    if (!openStr || !closeStr) return true
    const toMins = s => { const [h, m] = s.split(':').map(Number); return h * 60 + (m || 0) }
    const cur = now.getHours() * 60 + now.getMinutes()
    return cur >= toMins(openStr) && cur < toMins(closeStr)
  }

  // Attach distance to each experience when Near Me is active
  const withDistance = source.map(exp => {
    if (!nearMeActive || !nearCoords || exp.lat == null || exp.lng == null) {
      return { ...exp, _distMi: null }
    }
    return { ...exp, _distMi: distanceMi(nearCoords.lat, nearCoords.lng, Number(exp.lat), Number(exp.lng)) }
  })

  // A 3+ word query is a question for the AI search, answered on Enter
  const awaitingAi = !nl.active && looksLikeNaturalLanguage(search)

  // Client-side search + sort on top of server results
  const filtered = withDistance
    .filter(e => category === 'all' || e.category === category)
    // same rule the server query used: under $500, listings without a price are hidden
    .filter(e => budget >= 500 || (e.price_per_person != null && Number(e.price_per_person) <= budget))
    .filter(e =>
      nl.active || // NL results are already matched server-side
      awaitingAi || // a sentence for the AI: don't name-filter it into "0 experiences" before Enter
      !search ||
      e.title.toLowerCase().includes(search.toLowerCase()) ||
      e.city.toLowerCase().includes(search.toLowerCase())
    )
    .filter(e => !openNow || isOpenNow(e))
    .filter(e => {
      if (!goodForToday) return true
      return todayIsRainy ? INDOOR_CATS.has(e.category) : OUTDOOR_CATS.has(e.category)
    })
    // Near Me: hide experiences without coords, apply radius
    .filter(e => {
      if (!nearMeActive) return true
      if (e._distMi === null) return false        // no coords — hide in Near Me mode
      if (radius !== null && e._distMi > radius) return false
      return true
    })
    .sort((a, b) => {
      if (nearMeActive)         return (a._distMi ?? 999) - (b._distMi ?? 999) // closest first
      if (sort === 'Price ↑')   return a.price_per_person - b.price_per_person
      if (sort === 'Price ↓')   return b.price_per_person - a.price_per_person
      // review-weighted Google rating (Vtopia's own `rating` is 0 until it has reviews)
      if (sort === 'Top Rated') return rankScore(b) - rankScore(a)
      if (nl.active)            return (b._nlScore ?? 0) - (a._nlScore ?? 0) // best NL match first
      return (b._score ?? 0) - (a._score ?? 0) // Recommended = by score
    })

  // IDs shown in "Personalized for you" — excluded from main grid to avoid duplicates
  let personalizedIds = new Set()
  if (user && quizData?.interests?.length && !isLoading && !nl.active) {
    const catMap = { food: 'Food & Drink', outdoors: 'Outdoors', nightlife: 'Nightlife', sports: 'Sports', arts: 'Arts & Culture', wellness: 'Wellness' }
    const interestCats = new Set(quizData.interests.map(i => catMap[i]).filter(Boolean))
    experiences.filter(e => interestCats.has(e.category)).slice(0, 6).forEach(e => personalizedIds.add(e.id))
  }

  const gridItems = filtered.filter(e => !personalizedIds.has(e.id))

  const cityName  = city
  const pageTitle = `Things to Do in ${cityName} | Vtopia`
  const pageDesc  = `Discover the best things to do in ${cityName} — BBQ, live music, nightlife, arts, outdoors and local favorites, personalized for you.`

  if (shouldRedirect) return <Navigate to={`/browse/${HOME_CITY_SLUG}`} replace />

  return (
    <>
    <Helmet>
      <title>{pageTitle}</title>
      <meta name="description" content={pageDesc} />
      <meta property="og:title" content={pageTitle} />
      <meta property="og:description" content={pageDesc} />
      <link rel="canonical" href={`https://www.vtopia.world/browse/${HOME_CITY_SLUG}`} />
    </Helmet>
    <div className="flex min-h-[calc(100vh-64px)]" style={{ background: 'var(--bg)' }}>

      {/* ── Sidebar ── */}
      <aside className="hidden lg:flex flex-col w-60 bg-white border-r border-blue-brand/10 p-5 gap-6 sticky top-16 h-[calc(100vh-64px)] overflow-y-auto flex-shrink-0">

        {/* Budget */}
        <div>
          <div className="text-[10px] font-bold tracking-widest uppercase text-gray-400 mb-2">Budget per experience</div>
          <div className="flex justify-between text-xs text-gray-400 mb-1">
            <span>$0</span>
            <span className="font-bold text-blue-brand">{budget >= 500 ? '$500+' : `$${budget}`}</span>
          </div>
          <input
            type="range" min={0} max={500} step={5} value={budget}
            onChange={e => setBudget(Number(e.target.value))}
            className="w-full accent-[#034694]"
          />
          <div className="flex justify-between text-[10px] text-gray-300 mt-1">
            <span>Free</span><span>$250</span><span>$500+</span>
          </div>
        </div>

        {/* Category */}
        <div>
          <div className="text-[10px] font-bold tracking-widest uppercase text-gray-400 mb-2">Category</div>
          <div className="flex flex-col gap-1">
            {CATEGORIES.map(c => (
              <button
                key={c.value}
                onClick={() => setCategory(c.value)}
                className={`flex items-center gap-2 px-3 py-2 rounded-[9px] text-sm font-medium text-left transition-all ${
                  category === c.value
                    ? 'bg-blue-brand text-white'
                    : 'text-gray-500 hover:bg-blue-tint hover:text-blue-brand border border-blue-brand/10'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        {/* Sort */}
        <div>
          <div className="text-[10px] font-bold tracking-widest uppercase text-gray-400 mb-2">Sort by</div>
          <div className="flex flex-wrap gap-1.5">
            {SORTS.map(s => (
              <button
                key={s}
                onClick={() => setSort(s)}
                className={`px-2.5 py-1 rounded-pill text-xs font-semibold transition-all ${
                  sort === s
                    ? 'bg-blue-brand text-white'
                    : 'border border-blue-brand/15 text-gray-500 hover:border-blue-brand hover:text-blue-brand'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      </aside>

      {/* ── Mobile filter drawer ── */}
      {mobileFilters && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setMobileFilters(false)} />
          <div className="absolute bottom-0 left-0 right-0 bg-white rounded-t-2xl p-6 max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-display font-bold text-lg text-[#0D1B3E]">Filters</h2>
              <button onClick={() => setMobileFilters(false)} aria-label="Close filters" className="w-8 h-8 flex items-center justify-center rounded-full border border-blue-brand/15 text-gray-400 hover:text-blue-brand">
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <div className="mb-5">
              <div className="text-[10px] font-bold tracking-widest uppercase text-gray-400 mb-2">Category</div>
              <div className="flex flex-wrap gap-2">
                {CATEGORIES.map(c => (
                  <button key={c.value} onClick={() => { setCategory(c.value); setMobileFilters(false) }}
                    className={`min-h-[44px] px-4 py-2 rounded-[9px] text-sm font-medium transition-all ${
                      category === c.value ? 'bg-blue-brand text-white' : 'border border-blue-brand/15 text-gray-500'
                    }`}>
                    {c.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="mb-5">
              <div className="text-[10px] font-bold tracking-widest uppercase text-gray-400 mb-2">Budget per experience</div>
              <div className="flex justify-between text-xs text-gray-400 mb-1">
                <span>$0</span>
                <span className="font-bold text-blue-brand">{budget >= 500 ? '$500+' : `$${budget}`}</span>
              </div>
              <input type="range" min={0} max={500} step={5} value={budget}
                onChange={e => setBudget(Number(e.target.value))} className="w-full accent-[#034694]" />
            </div>
            <div>
              <div className="text-[10px] font-bold tracking-widest uppercase text-gray-400 mb-2">Sort by</div>
              <div className="flex flex-wrap gap-2">
                {SORTS.map(s => (
                  <button key={s} onClick={() => { setSort(s); setMobileFilters(false) }}
                    className={`min-h-[44px] px-4 py-2 rounded-pill text-sm font-semibold transition-all ${
                      sort === s ? 'bg-blue-brand text-white' : 'border border-blue-brand/15 text-gray-500'
                    }`}>
                    {s}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Main ── */}
      <div className="flex-1 p-5 min-w-0">

        {/* Mobile: horizontal scrollable category pill bar */}
        <div className="lg:hidden mb-4">
          <div className="flex items-center gap-2 mb-2">
            {/* Scrollable pill row with right-fade hint */}
            <div className="relative flex-1 min-w-0">
              <div
                ref={pillBarRef}
                className="flex gap-2 overflow-x-auto pb-1"
                style={{
                  WebkitOverflowScrolling: 'touch',
                  scrollbarWidth: 'none',
                  msOverflowStyle: 'none',
                  maskImage: 'linear-gradient(to right, black 85%, transparent 100%)',
                  WebkitMaskImage: 'linear-gradient(to right, black 85%, transparent 100%)',
                }}
              >
                {CATEGORIES.map(c => (
                  <button
                    key={c.value}
                    ref={category === c.value ? activePillRef : null}
                    onClick={() => setCategory(c.value)}
                    className={`flex-shrink-0 px-3 py-1.5 rounded-pill text-xs font-semibold border transition-all ${
                      category === c.value
                        ? 'bg-blue-brand text-white border-blue-brand'
                        : 'border-blue-brand/15 text-gray-500 bg-white'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>
            {/* Near Me — mobile */}
            <button
              type="button"
              onClick={toggleNearMe}
              disabled={nearStatus === 'requesting'}
              className={`flex-shrink-0 flex items-center gap-1 px-3 py-1.5 rounded-pill text-xs font-semibold border transition-all ${
                nearMeActive
                  ? 'bg-blue-brand text-white border-blue-brand'
                  : 'border-blue-brand/15 text-gray-500 bg-white hover:border-blue-brand hover:text-blue-brand'
              }`}
            >
              <Navigation size={12} />
              {nearStatus === 'requesting' ? '…' : 'Near Me'}
            </button>

            {/* Filter button */}
            <button
              onClick={() => setMobileFilters(true)}
              className="flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-pill border border-blue-brand/15 text-gray-500 text-xs font-semibold bg-white hover:border-blue-brand hover:text-blue-brand transition-all"
            >
              <SlidersHorizontal size={13} />
              Filters
            </button>
          </div>

        </div>

        {/* Header */}
        <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
          <div>
            <h1 className="font-display font-bold text-xl text-[#0D1B3E]">
              Experiences in {cityName}
            </h1>
            <p className="text-sm text-gray-400 mt-0.5">
              {isLoading ? 'Finding the best matches...' : `${filtered.length} experience${filtered.length !== 1 ? 's' : ''}`}
            </p>
            <p className="text-[11px] text-gray-400/90 mt-2 max-w-xl leading-relaxed">
              <span className="font-semibold text-gray-500">Transparent pricing:</span> rates are per person unless noted.
              Saved experiences sync everywhere (wishlist) — tune recommendations in{' '}
              <Link to="/interests" className="text-blue-brand font-semibold hover:underline">Interests</Link>.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Near Me toggle */}
            <button
              type="button"
              onClick={toggleNearMe}
              aria-pressed={nearMeActive}
              disabled={nearStatus === 'requesting'}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-pill text-xs font-semibold border transition-all ${
                nearMeActive
                  ? 'bg-blue-brand text-white border-blue-brand'
                  : nearStatus === 'denied'
                  ? 'border-red-300 text-red-500 cursor-not-allowed'
                  : 'border-blue-brand/15 text-gray-500 hover:border-blue-brand hover:text-blue-brand'
              }`}
              title={nearStatus === 'denied' ? 'Location access denied — enable it in browser settings' : nearStatus === 'unavailable' ? 'Could not get your location — click to try again' : nearStatus === 'unsupported' ? 'Geolocation not supported in this browser' : ''}
            >
              <Navigation size={13} aria-hidden="true" />
              {nearStatus === 'requesting' ? 'Locating…' : nearMeActive ? 'Near Me ✓' : 'Near Me'}
            </button>

            {/* Radius picker — only visible when Near Me is active */}
            {nearMeActive && (
              <div className="flex items-center gap-1 bg-white border border-blue-brand/15 rounded-pill px-1 py-0.5">
                {RADIUS_OPTIONS.map(opt => (
                  <button
                    key={String(opt.value)}
                    type="button"
                    onClick={() => setRadius(opt.value)}
                    className={`px-2.5 py-1 rounded-pill text-[11px] font-semibold transition-all ${
                      radius === opt.value
                        ? 'bg-blue-brand text-white'
                        : 'text-gray-500 hover:text-blue-brand'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            {/* Open now toggle */}
            <button
              type="button"
              onClick={() => setOpenNow(o => !o)}
              aria-pressed={openNow}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-pill text-xs font-semibold border transition-all ${
                openNow
                  ? 'bg-green-600 text-white border-green-600'
                  : 'border-blue-brand/15 text-gray-500 hover:border-blue-brand hover:text-blue-brand'
              }`}
            >
              <Clock size={13} aria-hidden="true" />
              Open now
            </button>

            {/* Good for today — smart weather filter, only when weather data available */}
            {todayWeather?.[0] && (
              <button
                type="button"
                onClick={() => setGoodForToday(g => !g)}
                aria-pressed={goodForToday}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-pill text-xs font-semibold border transition-all ${
                  goodForToday
                    ? 'bg-amber-500 text-white border-amber-500'
                    : 'border-blue-brand/15 text-gray-500 hover:border-blue-brand hover:text-blue-brand'
                }`}
                title={todayIsRainy ? 'Filters to indoor experiences — it\'s rainy today' : 'Filters to outdoor experiences — great weather today'}
              >
                {todayIsRainy ? '🌧 Indoor today' : '☀️ Good outside'}
              </button>
            )}

            {/* Maps live on the 3D map page */}
            <Link
              to="/explore"
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-pill text-xs font-semibold bg-blue-brand text-white hover:bg-blue-brand/90 transition-colors"
            >
              <Box size={13} aria-hidden="true" /> 3D Map
            </Link>
            <form className="relative w-full md:w-auto" onSubmit={submitSearch} role="search">
              <input
                type="search"
                placeholder='Try "cheap date night with live music"'
                value={search}
                onChange={e => {
                  setSearch(e.target.value)
                  if (!e.target.value) nl.clear()
                }}
                className="input-field text-sm w-full md:w-72 pr-9"
                aria-label="Search experiences — type a name, or describe what you want and press Enter"
                maxLength={200}
              />
              <button
                type="submit"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-blue-brand/60 hover:text-blue-brand"
                aria-label="Search with AI"
                title="Describe what you want and press Enter"
              >
                <Sparkles size={16} aria-hidden="true" />
              </button>
              {awaitingAi && (
                <p className="mt-1.5 text-xs text-blue-brand/80" data-testid="ai-search-hint">
                  Press Enter to search with AI
                </p>
              )}
            </form>
          </div>
        </div>

        {/* Natural-language search — how the sentence was read, with a way out */}
        {nl.active && (
          <div className="mb-4 bg-blue-tint border border-blue-brand/15 rounded-card px-4 py-3 flex flex-wrap items-center gap-2" aria-live="polite" data-testid="nl-search-banner">
            <Sparkles size={15} className="text-blue-brand flex-shrink-0" aria-hidden="true" />
            {nl.status === 'loading' ? (
              <span className="text-sm text-blue-brand">Reading “{nl.query}”…</span>
            ) : nl.status === 'error' ? (
              <span className="text-sm text-red-600">Search failed. Try again or browse below.</span>
            ) : (
              <>
                <span className="text-sm font-semibold text-[#0D1B3E]">
                  {nl.filters?.summary || `Results for “${nl.query}”`}
                </span>
                {describeNlFilters(nl.filters).map(chip => (
                  <span key={chip} className="text-[11px] font-semibold bg-white text-blue-brand px-2.5 py-1 rounded-pill border border-blue-brand/15">
                    {chip}
                  </span>
                ))}
                {nl.source === 'local' && (
                  <span className="text-[11px] text-gray-400">quick match</span>
                )}
              </>
            )}
            <button type="button" onClick={clearNaturalSearch} className="ml-auto text-xs font-semibold text-blue-brand hover:underline flex items-center gap-1">
              <X size={13} aria-hidden="true" /> Clear
            </button>
          </div>
        )}

        {/* Today's weather context bar — light strip above results */}
        {todayWeather?.[0] && (
          <div className="mb-4">
            <WeatherWidget citySlug="kansas-city" variant="inline" theme="light" />
          </div>
        )}

        {/* Near Me — permission denied / transient failure / unsupported notice */}
        {(nearStatus === 'denied' || nearStatus === 'unavailable' || nearStatus === 'unsupported') && (
          <div className="mb-4 flex items-center gap-3 px-4 py-3 bg-red-50 border border-red-100 rounded-card text-sm text-red-600">
            <Navigation size={15} className="flex-shrink-0" />
            <span className="flex-1">
              {nearStatus === 'denied'
                ? 'Location access was denied. Click the lock/site-info icon next to the address bar, allow Location, then try again.'
                : nearStatus === 'unavailable'
                ? "Couldn't get your location. Check your device's location services and try again."
                : 'Geolocation is not supported in this browser.'}
            </span>
            {nearStatus !== 'unsupported' && (
              <button
                type="button"
                onClick={requestNear}
                className="flex-shrink-0 text-xs font-semibold underline hover:no-underline"
              >
                Try again
              </button>
            )}
            <button
              type="button"
              onClick={clearNear}
              aria-label="Dismiss"
              className="flex-shrink-0 text-red-400 hover:text-red-600 leading-none"
            >
              <X size={15} aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Personalized for you — shown when user has saved interests */}
        {user && quizData?.interests?.length > 0 && !isLoading && !nl.active && experiences.length > 0 && (() => {
          const interestLabelMap = Object.fromEntries(QUIZ_INTERESTS.map(i => [i.id, { label: i.label, emoji: i.emoji }]))
          const categoryMap = { food: 'Food & Drink', outdoors: 'Outdoors', nightlife: 'Nightlife', sports: 'Sports', arts: 'Arts & Culture', wellness: 'Wellness' }
          const interestCategories = new Set(quizData.interests.map(i => categoryMap[i]).filter(Boolean))
          const picks = experiences.filter(e => interestCategories.has(e.category)).slice(0, 6)
          if (!picks.length) return null
          return (
            <CollapsibleSection
              title="Personalized for you"
              headerAction={
                <Link to="/interests" className="text-xs text-blue-brand hover:underline flex-shrink-0 font-semibold">
                  Update interests →
                </Link>
              }
              subtitle={
                <div className="flex flex-wrap gap-1.5 mb-3 -mt-1.5">
                  {quizData.interests.map(id => {
                    const info = interestLabelMap[id]
                    return info ? (
                      <span key={id} className="text-[11px] font-semibold bg-blue-tint text-blue-brand px-2.5 py-1 rounded-full border border-blue-brand/15 flex items-center gap-1">
                        <span>{info.emoji}</span>{info.label}
                      </span>
                    ) : null
                  })}
                </div>
              }
            >
              <div className="grid grid-cols-2 xl:grid-cols-3 gap-4">
                {picks.map(exp => <ExperienceCard key={exp.id} experience={exp} />)}
              </div>
            </CollapsibleSection>
          )
        })()}

        {/* Error */}
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 rounded-card p-4 mb-5 text-sm">
            Could not load experiences. Check your Supabase connection and make sure the schema has been applied.
          </div>
        )}

        {/* Loading skeleton */}
        {isLoading && (
          <div className="grid grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="card overflow-hidden animate-pulse">
                <div className="h-44 bg-blue-tint" />
                <div className="p-4 space-y-2">
                  <div className="h-3 bg-blue-tint rounded w-1/3" />
                  <div className="h-4 bg-blue-tint rounded w-4/5" />
                  <div className="h-3 bg-blue-tint rounded w-1/2" />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* All experiences — map or grid, collapsible like Personalized/Sponsored above */}
        {!isLoading && filtered.length > 0 && (
          <CollapsibleSection
            title="All Experiences"
            badge={<span className="text-xs text-gray-400 font-normal">{filtered.length}</span>}
          >
            <div className="grid grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
              {gridItems.slice(0, visibleCount).map(exp => (
                <ExperienceCard key={exp.id} experience={exp} showForYou distanceMi={exp._distMi} />
              ))}
            </div>
            {gridItems.length > visibleCount && (
              <div className="flex flex-col items-center gap-2 mt-8">
                <button
                  type="button"
                  onClick={() => setVisibleCount(c => c + BROWSE_PAGE_SIZE)}
                  className="btn-outline text-sm px-8"
                >
                  Show more
                </button>
                <span className="text-xs text-gray-400">
                  Showing {visibleCount} of {gridItems.length}
                </span>
              </div>
            )}
          </CollapsibleSection>
        )}

        {/* Empty state */}
        {!isLoading && filtered.length === 0 && !error && (
          <div className="text-center py-20">
            <div className="text-5xl mb-4">{nearMeActive ? '📍' : '🗺️'}</div>
            <div className="font-display font-bold text-xl text-[#0D1B3E] mb-2">
              {nearMeActive ? 'No experiences found nearby' : 'No experiences found'}
            </div>
            <div className="text-gray-400 text-sm mb-6">
              {nearMeActive
                ? 'Try increasing the radius or exploring a different category.'
                : 'Try adjusting your filters or increasing your budget.'}
            </div>
            <button
              onClick={() => {
                if (nearMeActive) { setRadius(null) } else { setCategory('all'); setBudget(500); setSearch(''); nl.clear() }
              }}
              className="btn-primary text-sm"
            >
              {nearMeActive ? 'Show all distances' : 'Reset filters'}
            </button>
          </div>
        )}
      </div>
    </div>
    </>
  )
}
