import { describe, it, expect, vi } from 'vitest'
import {
  resolvePlacePhoto, parseIndex, RECHECK_AFTER_MS, MAX_PHOTOS,
} from '../../supabase/functions/_shared/placePhoto.ts'
import { experiencePhoto, experienceGallery, placePhotoUrl, GALLERY_MAX } from '../lib/photos'

const ID = '0f8fad5b-d9cb-469f-a165-70867728950e'
const NOW = Date.parse('2026-12-22T18:00:00Z')
const FRESH = 'https://lh3.googleusercontent.com/fresh'
const ago = ms => new Date(NOW - ms).toISOString()

/**
 * A fake listing + cache + budget + Google. `google` options:
 *   names:      photo names Place Details returns (default two)
 *   detailsOk:  Place Details succeeds (default true)
 *   deadNames:  names whose media call fails (expired)
 *   headOk:     HEAD on a cached link finds an image (default false)
 */
function setup({ names = undefined, uris = {}, budget = 100, google = {} } = {}) {
  const store = {
    listing: { id: ID, google_place_id: 'ChIJplace', google_photos: names ?? null },
    uris: { ...uris }, budgetLeft: budget, paid: 0, heads: 0, details: 0, media: [],
  }
  const fetch = vi.fn(async (url, opts = {}) => {
    if (opts.method === 'HEAD') {
      store.heads++
      const ok = google.headOk ?? false
      return { ok, headers: new Map([['content-type', ok ? 'image/jpeg' : 'text/html']]) }
    }
    store.paid++
    const media = url.match(/\/v1\/(.+)\/media\?/)
    if (media) {
      store.media.push(media[1])
      const dead = (google.deadNames ?? []).includes(media[1])
      return { ok: !dead, json: async () => ({ photoUri: `${FRESH}/${media[1].split('/').pop()}` }) }
    }
    store.details++
    const list = google.names ?? ['places/ChIJplace/photos/a', 'places/ChIJplace/photos/b']
    return { ok: google.detailsOk ?? true, json: async () => ({ photos: list.map(name => ({ name })) }) }
  })
  const deps = {
    getListing: async id => (id === ID ? store.listing : null),
    getUri: async (id, idx) => store.uris[idx] ?? null,
    putUri: async (id, idx, photo_uri, checked_at) => { store.uris[idx] = { photo_uri, checked_at } },
    putNames: async (id, list) => { store.listing.google_photos = list },
    takeBudget: async n => { if (store.budgetLeft < n) return false; store.budgetLeft -= n; return true },
    fetch, googleKey: 'k', now: () => NOW,
  }
  return { deps, store, fetch }
}

describe('place-photo resolver: free answers', () => {
  it('rejects a bad id or photo number without touching the database or Google', async () => {
    const { deps, fetch } = setup()
    deps.getListing = vi.fn(deps.getListing)
    expect(await resolvePlacePhoto('not-a-uuid', 0, deps)).toMatchObject({ status: 404, reason: 'bad request' })
    expect(await resolvePlacePhoto(ID, null, deps)).toMatchObject({ status: 404, reason: 'bad request' })
    expect(deps.getListing).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('unknown or inactive listing, or one with no Google place: miss, no Google call', async () => {
    const { deps, store, fetch } = setup()
    expect(await resolvePlacePhoto('11111111-1111-1111-1111-111111111111', 0, deps))
      .toMatchObject({ status: 404, reason: 'unknown listing', maxAge: 86400 })
    store.listing.google_place_id = null
    expect(await resolvePlacePhoto(ID, 0, deps)).toMatchObject({ status: 404, reason: 'unknown listing' })
    expect(fetch).not.toHaveBeenCalled()
  })

  it('a place known to have no photos, or a photo number past the end: miss, no Google call', async () => {
    const empty = setup({ names: [] })
    expect(await resolvePlacePhoto(ID, 0, empty.deps)).toMatchObject({ status: 404, reason: 'no photos' })
    const two = setup({ names: ['n0', 'n1'] })
    expect(await resolvePlacePhoto(ID, 2, two.deps)).toMatchObject({ status: 404, reason: 'no such photo' })
    expect(empty.fetch).not.toHaveBeenCalled()
    expect(two.fetch).not.toHaveBeenCalled()
  })

  it('recently verified link: reused with no network at all', async () => {
    const { deps, fetch } = setup({ names: ['n0'], uris: { 0: { photo_uri: 'https://x/ok', checked_at: ago(60_000) } } })
    expect(await resolvePlacePhoto(ID, 0, deps))
      .toMatchObject({ status: 302, location: 'https://x/ok', source: 'cache', maxAge: 3600 })
    expect(fetch).not.toHaveBeenCalled()
  })

  it('older link that still works: one free HEAD check, then trusted again', async () => {
    const { deps, store } = setup({
      names: ['n0'], uris: { 0: { photo_uri: 'https://x/ok', checked_at: ago(RECHECK_AFTER_MS + 1) } },
      google: { headOk: true },
    })
    expect(await resolvePlacePhoto(ID, 0, deps)).toMatchObject({ status: 302, location: 'https://x/ok', source: 'verified' })
    expect(store.heads).toBe(1)
    expect(store.paid).toBe(0)
    expect(Date.parse(store.uris[0].checked_at)).toBe(NOW)
  })
})

describe('place-photo resolver: paid calls', () => {
  it('first view of a place: Place Details + media (2 paid), names saved, then served from cache', async () => {
    const { deps, store, fetch } = setup()
    expect(await resolvePlacePhoto(ID, 0, deps)).toMatchObject({ status: 302, location: `${FRESH}/a`, source: 'google' })
    expect(store.paid).toBe(2)
    expect(store.listing.google_photos).toEqual(['places/ChIJplace/photos/a', 'places/ChIJplace/photos/b'])
    expect(store.uris[0]).toEqual({ photo_uri: `${FRESH}/a`, checked_at: new Date(NOW).toISOString() })

    fetch.mockClear()
    expect(await resolvePlacePhoto(ID, 0, deps)).toMatchObject({ status: 302, source: 'cache' })
    expect(fetch).not.toHaveBeenCalled()
  })

  it('names already known: a new photo number costs one media call, cached per number', async () => {
    const { deps, store } = setup({ names: ['places/p/photos/a', 'places/p/photos/b'] })
    expect(await resolvePlacePhoto(ID, 1, deps)).toMatchObject({ status: 302, location: `${FRESH}/b` })
    expect(store.paid).toBe(1)
    expect(store.details).toBe(0)
    expect(store.media).toEqual(['places/p/photos/b'])
    expect(store.uris[0]).toBeUndefined()
  })

  it('expired link: HEAD fails, one media call with the stored name', async () => {
    const { deps, store } = setup({
      names: ['places/p/photos/a'], uris: { 0: { photo_uri: 'https://x/dead', checked_at: ago(RECHECK_AFTER_MS + 1) } },
    })
    expect(await resolvePlacePhoto(ID, 0, deps)).toMatchObject({ status: 302, location: `${FRESH}/a`, source: 'google' })
    expect(store.heads).toBe(1)
    expect(store.paid).toBe(1)
  })

  it('expired link and expired names: media fails, names refreshed via Place Details, media again (3 paid)', async () => {
    const { deps, store } = setup({
      names: ['places/p/photos/old'], uris: { 0: { photo_uri: 'https://x/dead', checked_at: ago(RECHECK_AFTER_MS + 1) } },
      google: { deadNames: ['places/p/photos/old'], names: ['places/p/photos/new'] },
    })
    expect(await resolvePlacePhoto(ID, 0, deps)).toMatchObject({ status: 302, location: `${FRESH}/new` })
    expect(store.paid).toBe(3)
    expect(store.listing.google_photos).toEqual(['places/p/photos/new'])
  })

  it('Google says the place has no photos: remembered, so the next request is free', async () => {
    const { deps, store, fetch } = setup({ google: { names: [] } })
    expect(await resolvePlacePhoto(ID, 0, deps)).toMatchObject({ status: 404, reason: 'no photos', maxAge: 86400 })
    expect(store.listing.google_photos).toEqual([])
    fetch.mockClear()
    expect(await resolvePlacePhoto(ID, 0, deps)).toMatchObject({ status: 404, reason: 'no photos' })
    expect(fetch).not.toHaveBeenCalled()
  })

  it('refreshed names are fewer than the photo number asked for: miss after one paid call', async () => {
    const { deps, store } = setup({ google: { names: ['places/p/photos/a'] } })
    expect(await resolvePlacePhoto(ID, 3, deps)).toMatchObject({ status: 404, reason: 'no such photo' })
    expect(store.paid).toBe(1)
  })

  it('Google unavailable: short-lived miss, nothing saved', async () => {
    const { deps, store } = setup({ google: { detailsOk: false } })
    expect(await resolvePlacePhoto(ID, 0, deps)).toMatchObject({ status: 404, reason: 'google unavailable', maxAge: 600 })
    expect(store.listing.google_photos).toBeNull()
  })
})

describe('place-photo resolver: daily budget', () => {
  it('budget exhausted: no paid call at all, short-lived miss', async () => {
    const { deps, store } = setup({ budget: 0 })
    expect(await resolvePlacePhoto(ID, 0, deps)).toMatchObject({ status: 404, reason: 'daily budget reached', maxAge: 600 })
    expect(store.paid).toBe(0)
  })

  it('budget runs out mid-request: stops before the media call', async () => {
    const { deps, store } = setup({ budget: 1 })
    expect(await resolvePlacePhoto(ID, 0, deps)).toMatchObject({ status: 404, reason: 'daily budget reached' })
    expect(store.paid).toBe(1)
    expect(store.details).toBe(1)
  })

  it('budget exhausted with names already known: still no media call', async () => {
    const { deps, store } = setup({ names: ['places/p/photos/a'], budget: 0 })
    expect(await resolvePlacePhoto(ID, 0, deps)).toMatchObject({ status: 404, reason: 'daily budget reached' })
    expect(store.paid).toBe(0)
  })

  it('every paid call is reserved before it is made, on every path', async () => {
    const paths = {
      'first view': {},
      'names known': { names: ['places/p/photos/a'] },
      'expired names': { names: ['places/p/photos/old'], google: { deadNames: ['places/p/photos/old'] } },
    }
    for (const [label, opts] of Object.entries(paths)) {
      const { deps, store } = setup({ ...opts, budget: 10 })
      await resolvePlacePhoto(ID, 0, deps)
      expect(10 - store.budgetLeft, label).toBe(store.paid)
    }
  })

  it('a free cache or HEAD hit spends no budget', async () => {
    const { deps, store } = setup({
      names: ['n0'], budget: 0, google: { headOk: true },
      uris: { 0: { photo_uri: 'https://x/ok', checked_at: ago(RECHECK_AFTER_MS + 1) } },
    })
    expect(await resolvePlacePhoto(ID, 0, deps)).toMatchObject({ status: 302, source: 'verified' })
    expect(store.paid).toBe(0)
  })
})

describe('parseIndex', () => {
  it('defaults to the first photo', () => {
    expect(parseIndex(null)).toBe(0)
    expect(parseIndex('')).toBe(0)
  })
  it('accepts 0 … MAX_PHOTOS-1 only', () => {
    expect(parseIndex('0')).toBe(0)
    expect(parseIndex(String(MAX_PHOTOS - 1))).toBe(MAX_PHOTOS - 1)
    for (const bad of [String(MAX_PHOTOS), '-1', '1.5', 'abc', '007', ' 1']) expect(parseIndex(bad)).toBeNull()
  })
})

describe('experienceGallery / experiencePhoto (front end)', () => {
  const g = { id: ID, google_place_id: 'ChIJplace' }
  const STOCK = 'https://images.unsplash.com/photo-1?w=800'
  const SITE = 'https://joeskc.com/share.jpg'

  it('Google photos go through the function, never a stored Google link', () => {
    expect(experiencePhoto({ ...g, image_url: 'https://lh3.googleusercontent.com/place-photos/dead' }))
      .toBe(placePhotoUrl(ID, 0))
    expect(placePhotoUrl(ID, 2)).toMatch(/\/functions\/v1\/place-photo\?id=0f8fad5b-[^&]+&n=2$/)
  })

  it('order: best Google photo, then the venue’s own share image, then more Google photos', () => {
    expect(experienceGallery({ ...g, google_photos: ['a', 'b', 'c'], site_image_url: SITE }))
      .toEqual([placePhotoUrl(ID, 0), SITE, placePhotoUrl(ID, 1), placePhotoUrl(ID, 2)])
  })

  it('photos not looked up yet: assumes 3, the function 404s the extras', () => {
    expect(experienceGallery(g)).toHaveLength(3)
  })

  it('caps the gallery', () => {
    const many = { ...g, google_photos: Array(10).fill('n'), site_image_url: SITE }
    expect(experienceGallery(many)).toHaveLength(GALLERY_MAX)
    expect(experienceGallery(many, 2)).toEqual([placePhotoUrl(ID, 0), SITE])
  })

  it('stock image is the fallback only when there is no real photo', () => {
    expect(experiencePhoto({ ...g, google_photos: [], image_url: STOCK })).toBe(STOCK)
    expect(experiencePhoto({ id: ID, image_url: STOCK })).toBe(STOCK)
    expect(experienceGallery({ ...g, google_photos: ['a'], image_url: STOCK })).not.toContain(STOCK)
    expect(experienceGallery({ id: ID, site_image_url: SITE, image_url: STOCK })).toEqual([SITE])
  })

  it('drops a stored Google-hosted link (it has expired) but keeps look-alike hosts', () => {
    expect(experiencePhoto({ id: ID, image_url: 'https://lh3.googleusercontent.com/x' })).toBeNull()
    expect(experiencePhoto({ id: ID, image_url: 'https://evil-googleusercontent.com.example/x.jpg' }))
      .toBe('https://evil-googleusercontent.com.example/x.jpg')
  })

  it('nothing to show → null / empty', () => {
    expect(experiencePhoto({ id: ID })).toBeNull()
    expect(experiencePhoto(null)).toBeNull()
    expect(experienceGallery(undefined)).toEqual([])
  })
})
