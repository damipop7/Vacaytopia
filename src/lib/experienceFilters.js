// Shared sorting and filtering for lists of experiences (Browse, Saved, 3D map).
// Honest by design: unknown prices and ratings are never treated as $0 or 0 stars,
// they sort last and only pass filters that don't ask about them.
import { priceInfo, priceTierOf, menuRangeOf } from './price'
import { displayRating, rankScore } from './rating'
import { districtFor, KC_DISTRICTS } from './districts'
import { hasAllVibeTags, normalizeVibeTags, isVibeTag } from './vibeTags'

export const SORT_OPTIONS = [
  'Recommended', 'Top Rated', 'Most reviewed', 'Price ↑', 'Price ↓', 'Nearest', 'A–Z',
]

// 'free' plus Google-style price levels 1–4
export const PRICE_LEVELS = [
  { value: 'free', label: 'Free' },
  { value: '1', label: '$' },
  { value: '2', label: '$$' },
  { value: '3', label: '$$$' },
  { value: '4', label: '$$$$' },
]

export const RATING_OPTIONS = [
  { value: 0, label: 'Any' },
  { value: 4, label: '4.0+' },
  { value: 4.5, label: '4.5+' },
]

export const DISTRICT_OPTIONS = KC_DISTRICTS.map(d => ({ value: d.slug, label: d.name }))

export const EMPTY_FILTERS = Object.freeze({ prices: [], minRating: 0, district: null, vibes: [] })

// A comparable number for price sorting; null = unknown (always last).
const TIER_TYPICAL = { 1: 10, 2: 27, 3: 60, 4: 100 }
export function priceSortValue(exp) {
  const info = priceInfo(exp)
  if (info.kind === 'free') return 0
  const range = menuRangeOf(exp)
  if (range) return range.min
  const tier = priceTierOf(exp)
  return tier ? TIER_TYPICAL[tier] : null
}

export function priceLevelOf(exp) {
  if (priceInfo(exp).kind === 'free') return 'free'
  const tier = priceTierOf(exp)
  return tier ? String(tier) : null
}

export function districtOf(exp) {
  return districtFor(Number(exp?.lat), Number(exp?.lng))
}

export function matchesFilters(exp, f = EMPTY_FILTERS) {
  if (f.prices?.length && !f.prices.includes(priceLevelOf(exp))) return false
  if (f.minRating > 0 && !((displayRating(exp)?.value ?? 0) >= f.minRating)) return false
  if (f.district && districtOf(exp) !== f.district) return false
  if (f.vibes?.length && !hasAllVibeTags(exp, f.vibes)) return false
  return true
}

export function countActiveFilters(f = EMPTY_FILTERS) {
  return (f.prices?.length ? 1 : 0) + (f.minRating > 0 ? 1 : 0) + (f.district ? 1 : 0) + (f.vibes?.length ?? 0)
}

// Unknown values sort after known ones whatever the direction.
function byNullable(get, dir) {
  return (a, b) => {
    const x = get(a), y = get(b)
    if (x == null && y == null) return 0
    if (x == null) return 1
    if (y == null) return -1
    return dir * (x - y)
  }
}

const SORTERS = {
  'Top Rated': (a, b) => rankScore(b) - rankScore(a),
  'Most reviewed': byNullable(e => displayRating(e)?.count || null, -1),
  'Price ↑': byNullable(priceSortValue, 1),
  'Price ↓': byNullable(priceSortValue, -1),
  'Nearest': byNullable(e => e._distMi, 1),
  'A–Z': (a, b) => String(a.title ?? '').localeCompare(String(b.title ?? ''), 'en', { sensitivity: 'base' }),
}

/**
 * Sort a copy. `fallback` orders 'Recommended' (and ties) for the page:
 * personal score on Browse, AI match on AI search, save order on Saved.
 */
export function sortExperiences(list, sort, fallback = () => 0) {
  const cmp = SORTERS[sort]
  return [...list].sort((a, b) => (cmp ? cmp(a, b) : 0) || fallback(a, b))
}

// The vibes people browse by, in chip order (practical tags like "walk-in" stay on the cards).
export const FEATURED_VIBES = [
  'date-night', 'family-friendly', 'group-friendly', 'live-music', 'hidden-gem', 'local-favorite',
  'kc-classic', 'cheap-eats', 'bbq', 'brunch', 'cocktails', 'craft-beer', 'coffee', 'outdoor-seating',
  'rooftop', 'views', 'game-day', 'rainy-day', 'dog-friendly', 'late-night-eats', 'vegetarian-friendly',
]

/** Featured vibe tags present on at least `min` places in this list, in chip order. */
export function vibeOptions(list, n = 16, min = 3) {
  const counts = new Map()
  for (const e of list) for (const t of normalizeVibeTags(e.vibe_tags)) counts.set(t, (counts.get(t) ?? 0) + 1)
  return FEATURED_VIBES.filter(t => (counts.get(t) ?? 0) >= min && isVibeTag(t)).slice(0, n)
}

/** Clean filters read from storage or a URL. */
export function sanitizeFilters(raw) {
  const levels = new Set(PRICE_LEVELS.map(p => p.value))
  const districts = new Set(DISTRICT_OPTIONS.map(d => d.value))
  const r = raw && typeof raw === 'object' ? raw : {}
  return {
    prices: Array.isArray(r.prices) ? [...new Set(r.prices.filter(p => levels.has(p)))] : [],
    minRating: RATING_OPTIONS.some(o => o.value === r.minRating) ? r.minRating : 0,
    district: districts.has(r.district) ? r.district : null,
    vibes: Array.isArray(r.vibes) ? [...new Set(r.vibes.filter(isVibeTag))].slice(0, 8) : [],
  }
}

// Interests (from the questionnaire) → listing category
export const INTEREST_CATEGORY = {
  food: 'Food & Drink', outdoors: 'Outdoors', nightlife: 'Nightlife',
  sports: 'Sports', arts: 'Arts & Culture', wellness: 'Wellness',
}

/**
 * "Personalized for you" picks. Pass the list *after* the page's filters and sort,
 * so every pick obeys the active filters (and the main grid can safely skip them).
 */
export function personalizedPicks(list, interests, max = 6) {
  if (!interests?.length) return []
  const cats = new Set(interests.map(i => INTEREST_CATEGORY[i]).filter(Boolean))
  return list.filter(e => cats.has(e.category)).slice(0, max)
}
