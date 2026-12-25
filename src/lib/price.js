/**
 * What price to show for a listing — never "Free" unless it really is.
 *
 * price_per_person = 0 means "no price on file" for most of the catalogue, so
 * it is NOT treated as free. In order:
 *   1. free     the listing's type says so (free parks, free-admission museums)
 *   2. range    the restaurant's menu (experience_menus, scripts/fetchMenus.ts): "$12–28"
 *   3. tier     price_tier, else Google's price level, else a real price: "$$"
 *   4. unknown  nothing to show (label null)
 */
export const FREE_TYPES = new Set(['outdoor_free', 'cultural_free'])

export const TIER_LABELS = {
  1: 'Budget (under $15)',
  2: 'Moderate ($15–40)',
  3: 'Splurge ($40–80)',
  4: 'Premium ($80+)',
}

const validTier = t => (Number.isInteger(Number(t)) && Number(t) >= 1 && Number(t) <= 4 ? Number(t) : null)

/** 1–4 or null. */
export function priceTierOf(exp) {
  if (!exp) return null
  const own = validTier(exp.price_tier)
  if (own) return own
  const google = validTier(exp.google_price_level)
  if (google) return google
  const p = Number(exp.price_per_person)
  if (p > 0) return p < 15 ? 1 : p < 40 ? 2 : p < 80 ? 3 : 4
  return null
}

/** The menu's typical range, whether PostgREST embedded it as an object or a one-item array. */
export function menuRangeOf(exp) {
  const m = Array.isArray(exp?.experience_menus) ? exp.experience_menus[0] : exp?.experience_menus
  const lo = Number(m?.price_min), hi = Number(m?.price_max)
  return m && lo > 0 && hi >= lo ? { min: lo, max: hi } : null
}

const dollars = n => `$${Number.isInteger(n) ? n : Math.round(n)}`

/** { kind: 'free'|'range'|'tier'|'unknown', label, tier, title } */
export function priceInfo(exp) {
  if (!exp) return { kind: 'unknown', label: null, tier: null, title: null }
  const paid = Number(exp.price_per_person) > 0
  if (!paid && (FREE_TYPES.has(exp.experience_type) || (Array.isArray(exp.tags) && exp.tags.includes('free')))) {
    return { kind: 'free', label: 'Free', tier: null, title: 'Free to visit' }
  }
  const tier = priceTierOf(exp)
  const range = menuRangeOf(exp)
  if (range) {
    const label = range.min === range.max ? dollars(range.min) : `${dollars(range.min)}–${dollars(range.max).slice(1)}`
    return { kind: 'range', label, tier, title: 'Typical menu prices, from the restaurant’s website' }
  }
  if (tier) return { kind: 'tier', label: '$$$$'.slice(0, tier), tier, title: TIER_LABELS[tier] }
  return { kind: 'unknown', label: null, tier: null, title: null }
}
