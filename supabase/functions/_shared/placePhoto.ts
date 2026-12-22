/**
 * Core of the place-photo edge function, kept free of Deno APIs so it can be
 * unit-tested with injected dependencies.
 *
 * GET ?id=<listing>&n=<photo #> → a fresh Google photo link, or a miss.
 *
 * Google's photo links (photoUri) are short-lived, so a stored one is never
 * handed out blindly:
 *   1. link checked recently → reuse it (free)
 *   2. older link → HEAD-check it (free); reuse if it still works
 *   3. otherwise → one paid media call using the place's stored photo name
 *      (experiences.google_photos). If there are no names yet, or they have
 *      expired, one paid Place Details call fetches all of them first.
 * Every paid call is reserved against a daily budget before it is made.
 */

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const MAX_PHOTOS = 10          // Google returns up to 10 per place
export const MAX_WIDTH_PX = 1000
export const RECHECK_AFTER_MS = 6 * 60 * 60 * 1000 // trust a verified link for 6 h

export interface Listing { id: string; google_place_id: string | null; google_photos: string[] | null }
export interface CachedUri { photo_uri: string; checked_at: string }

export interface PhotoDeps {
  getListing(id: string): Promise<Listing | null>
  getUri(id: string, idx: number): Promise<CachedUri | null>
  putUri(id: string, idx: number, uri: string, checkedAt: string): Promise<void>
  putNames(id: string, names: string[]): Promise<void>
  takeBudget(calls: number): Promise<boolean>
  fetch: typeof fetch
  googleKey: string
  now(): number
}

export type PhotoResult =
  | { status: 302; location: string; maxAge: number; source: 'cache' | 'verified' | 'google' }
  | { status: 404; reason: string; maxAge: number }

const miss = (reason: string, maxAge: number): PhotoResult => ({ status: 404, reason, maxAge })
const hit = (location: string, source: 'cache' | 'verified' | 'google'): PhotoResult =>
  ({ status: 302, location, maxAge: 3600, source })

async function stillWorks(uri: string, f: typeof fetch): Promise<boolean> {
  try {
    const r = await f(uri, { method: 'HEAD', redirect: 'follow' })
    return r.ok && (r.headers.get('content-type') ?? '').startsWith('image/')
  } catch {
    return false
  }
}

async function photoNames(placeId: string, d: PhotoDeps): Promise<string[] | null> {
  const r = await d.fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}?fields=photos&key=${d.googleKey}`)
  if (!r.ok) return null
  const j = await r.json() as { photos?: Array<{ name?: string }> }
  return (j.photos ?? []).map(p => p.name).filter((n): n is string => !!n).slice(0, MAX_PHOTOS)
}

async function photoUri(name: string, d: PhotoDeps): Promise<string | null> {
  const r = await d.fetch(`https://places.googleapis.com/v1/${name}/media?maxWidthPx=${MAX_WIDTH_PX}&skipHttpRedirect=true&key=${d.googleKey}`)
  if (!r.ok) return null
  const j = await r.json() as { photoUri?: string }
  return j.photoUri ?? null
}

export function parseIndex(raw: string | null): number | null {
  if (raw === null || raw === '') return 0
  if (!/^\d{1,2}$/.test(raw)) return null
  const n = Number(raw)
  return n < MAX_PHOTOS ? n : null
}

export async function resolvePlacePhoto(id: string, idx: number | null, d: PhotoDeps): Promise<PhotoResult> {
  if (!UUID_RE.test(id) || idx === null) return miss('bad request', 86400)
  const listing = await d.getListing(id)
  if (!listing?.google_place_id) return miss('unknown listing', 86400)

  let names = Array.isArray(listing.google_photos) ? listing.google_photos : null
  if (names && names.length === 0) return miss('no photos', 86400)
  if (names && idx >= names.length) return miss('no such photo', 86400)

  const now = d.now()
  const stamp = new Date(now).toISOString()

  const cached = await d.getUri(id, idx)
  if (cached) {
    if (now - Date.parse(cached.checked_at) < RECHECK_AFTER_MS) return hit(cached.photo_uri, 'cache')
    if (await stillWorks(cached.photo_uri, d.fetch)) {
      await d.putUri(id, idx, cached.photo_uri, stamp)
      return hit(cached.photo_uri, 'verified')
    }
  }

  // Paid: one media call with the stored name.
  if (names) {
    if (!(await d.takeBudget(1))) return miss('daily budget reached', 600)
    const uri = await photoUri(names[idx], d)
    if (uri) {
      await d.putUri(id, idx, uri, stamp)
      return hit(uri, 'google')
    }
    // the names have expired: refresh them below
  }

  if (!(await d.takeBudget(1))) return miss('daily budget reached', 600)
  names = await photoNames(listing.google_place_id, d)
  if (names === null) return miss('google unavailable', 600)
  await d.putNames(id, names)
  if (idx >= names.length) return miss(names.length ? 'no such photo' : 'no photos', 86400)

  if (!(await d.takeBudget(1))) return miss('daily budget reached', 600)
  const uri = await photoUri(names[idx], d)
  if (!uri) return miss('photo unavailable', 600)
  await d.putUri(id, idx, uri, stamp)
  return hit(uri, 'google')
}
