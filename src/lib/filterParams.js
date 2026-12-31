// Filters in the address bar, so a search can be shared, bookmarked or refreshed.
//
// Only the structured choices go in the URL (category, sort, price levels,
// rating, district, vibes, open now, today, budget). The text a visitor types,
// or asks the AI, never does: page addresses reach the server logs and error
// reporting (Sentry), and free text can hold anything personal. That text,
// how far they scrolled and the AI's reading stay in sessionStorage
// (browseSession.js), this tab only.
import { SORT_OPTIONS, sanitizeFilters, EMPTY_FILTERS } from './experienceFilters'

export const URL_CATEGORIES = ['Food & Drink', 'Outdoors', 'Nightlife', 'Sports', 'Arts & Culture', 'Wellness']
export const DEFAULT_BUDGET = 500
const KEYS = ['category', 'sort', 'price', 'rating', 'area', 'vibe', 'open', 'today', 'max']

const list = v => (v ? v.split(',').map(s => s.trim()).filter(Boolean) : [])

/** State → URLSearchParams, leaving out anything at its default (short, clean links). */
export function filtersToParams({ category = 'all', sort = 'Recommended', filters = EMPTY_FILTERS,
  openNow = false, goodForToday = false, budget = DEFAULT_BUDGET } = {}) {
  const p = new URLSearchParams()
  if (URL_CATEGORIES.includes(category)) p.set('category', category)
  // "Nearest" needs the visitor's location, which a shared link can't carry
  if (sort !== 'Recommended' && sort !== 'Nearest' && SORT_OPTIONS.includes(sort)) p.set('sort', sort)
  const f = sanitizeFilters(filters)
  if (f.prices.length) p.set('price', f.prices.join(','))
  if (f.minRating > 0) p.set('rating', String(f.minRating))
  if (f.district) p.set('area', f.district)
  if (f.vibes.length) p.set('vibe', f.vibes.join(','))
  if (openNow) p.set('open', '1')
  if (goodForToday) p.set('today', '1')
  if (Number.isFinite(budget) && budget > 0 && budget < DEFAULT_BUDGET) p.set('max', String(Math.round(budget)))
  return p
}

/** True when the URL carries any filter at all. */
export function hasFilterParams(params) {
  return KEYS.some(k => params.has(k))
}

/**
 * URLSearchParams → state. Every value is checked: a hand-edited or old link
 * can't inject anything, it just falls back to the default.
 * Returns null when the URL has no filters.
 */
export function paramsToFilters(params) {
  if (!params || !hasFilterParams(params)) return null
  const rating = Number(params.get('rating'))
  const max = Number(params.get('max'))
  const sort = params.get('sort')
  const category = params.get('category')
  return {
    category: URL_CATEGORIES.includes(category) ? category : 'all',
    sort: sort && sort !== 'Nearest' && SORT_OPTIONS.includes(sort) ? sort : 'Recommended',
    filters: sanitizeFilters({
      prices: list(params.get('price')),
      minRating: rating,
      district: params.get('area'),
      vibes: list(params.get('vibe')),
    }),
    openNow: params.get('open') === '1',
    goodForToday: params.get('today') === '1',
    budget: Number.isFinite(max) && max > 0 && max < DEFAULT_BUDGET ? Math.round(max) : DEFAULT_BUDGET,
  }
}

/** Replace only our filter keys, keeping any other query parameter. */
export function mergeFilterParams(current, next) {
  const out = new URLSearchParams(current)
  for (const k of KEYS) out.delete(k)
  for (const [k, v] of next) out.set(k, v)
  return out
}
