/**
 * Name matching for targeted place discovery (scripts/discoverExperiences.ts --list).
 * A Google Text Search for "Arthur Bryant's Kansas City" returns several places;
 * we only insert one whose name really is the place we asked for, so a search
 * for a closed or misspelled spot can't quietly add a neighbour instead.
 */

const NOISE = new Set(['the', 'and', 'of', 'kc', 'kansas', 'city', 'restaurant', 'bar', 'grill', 'cafe', 'co', 'company'])

export function normalizePlaceName(name: string): string[] {
  return name
    .toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '') // T'ähä → t'aha
    .replace(/&/g, ' and ')
    .replace(/['’]s\b/g, '')        // Bryant's → bryant
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter(w => w && !NOISE.has(w))
}

/** True when every meaningful word of `wanted` appears in `found`. */
export function isSamePlace(wanted: string, found: string): boolean {
  const want = normalizePlaceName(wanted)
  if (!want.length) return false
  const have = new Set(normalizePlaceName(found))
  return want.every(w => have.has(w) || [...have].some(h => h.startsWith(w) || (w.startsWith(h) && h.length >= 4)))
}

export interface FoundPlace {
  id: string
  displayName?: { text?: string }
  userRatingCount?: number
  businessStatus?: string
  location?: { latitude: number; longitude: number }
}

export const MIN_REVIEWS = 10

/** KC metro: Google's locationBias only *prefers* nearby results, so a search
 *  for a chain can return its Los Angeles branch. Anything farther than this
 *  from downtown is rejected. */
export const KC_CENTER = { latitude: 39.0997, longitude: -94.5786 }
export const KC_MAX_KM = 60

export function kmBetween(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }): number {
  const rad = (d: number) => (d * Math.PI) / 180
  const dLat = rad(b.latitude - a.latitude)
  const dLng = rad(b.longitude - a.longitude)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h))
}

/** First result that matches the wanted name, is open, and has enough reviews. */
export function pickPlace<T extends FoundPlace>(places: T[], wanted: string): { place: T | null; reason: string } {
  const named = places.filter(p => isSamePlace(wanted, p.displayName?.text ?? ''))
  if (!named.length) return { place: null, reason: 'no result with a matching name' }
  const local = named.filter(p => p.location && kmBetween(KC_CENTER, p.location) <= KC_MAX_KM)
  if (!local.length) {
    const where = named[0].location ? `${Math.round(kmBetween(KC_CENTER, named[0].location))} km away` : 'no location'
    return { place: null, reason: `not in the KC metro (${where})` }
  }
  const open = local.filter(p => !p.businessStatus || p.businessStatus === 'OPERATIONAL')
  if (!open.length) return { place: null, reason: `closed (${local[0].businessStatus})` }
  const credible = open.filter(p => (p.userRatingCount ?? 0) >= MIN_REVIEWS)
  if (!credible.length) return { place: null, reason: `fewer than ${MIN_REVIEWS} reviews` }
  return { place: credible[0], reason: 'ok' }
}
