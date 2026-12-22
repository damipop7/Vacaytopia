/**
 * Kansas City districts for the 3D explorer. Centers were checked against the
 * average coordinates of listings named after each district (Dec 2026).
 * A listing belongs to the nearest district whose radius covers it.
 * center is [lng, lat] (MapLibre order); camera is the fly-to view.
 */
import { distanceMi } from './geo'

export const KC_DISTRICTS = [
  { slug: 'power-light',  name: 'Downtown & Power & Light', tagline: 'Big-night bars, live music and the Kauffman Center skyline',
    center: [-94.5825, 39.0980], radiusMi: 0.6, camera: { zoom: 15.6, pitch: 62, bearing: -20 } },
  { slug: 'crossroads',   name: 'Crossroads Arts District', tagline: 'Galleries, breweries, First Fridays and chef-driven dining',
    center: [-94.5828, 39.0907], radiusMi: 0.5, camera: { zoom: 15.8, pitch: 60, bearing: 25 } },
  { slug: 'river-market', name: 'River Market', tagline: 'City Market stalls, the streetcar and riverfront views',
    center: [-94.5830, 39.1096], radiusMi: 0.5, camera: { zoom: 15.7, pitch: 58, bearing: -35 } },
  { slug: 'crown-center', name: 'Crown Center & Union Station', tagline: 'Family attractions, Science City and the WWI Museum',
    center: [-94.5840, 39.0838], radiusMi: 0.5, camera: { zoom: 15.6, pitch: 60, bearing: 10 } },
  { slug: '18th-vine',    name: '18th & Vine Jazz District', tagline: 'Jazz clubs, the Negro Leagues Museum and soul food',
    center: [-94.5625, 39.0915], radiusMi: 0.45, camera: { zoom: 16, pitch: 58, bearing: 0 } },
  { slug: 'west-bottoms', name: 'West Bottoms', tagline: 'Warehouse antiques, haunted houses and the stockyards',
    center: [-94.6025, 39.0985], radiusMi: 0.5, camera: { zoom: 15.7, pitch: 58, bearing: 40 } },
  { slug: 'westport',     name: 'Westport', tagline: 'KC’s oldest neighborhood and its liveliest bar strip',
    center: [-94.5935, 39.0534], radiusMi: 0.45, camera: { zoom: 16, pitch: 60, bearing: -15 } },
  { slug: 'plaza',        name: 'Country Club Plaza', tagline: 'Spanish-style shopping, fountains and holiday lights',
    center: [-94.5915, 39.0414], radiusMi: 0.55, camera: { zoom: 15.8, pitch: 62, bearing: 20 } },
  { slug: 'museum-district', name: 'Museum District', tagline: 'Nelson-Atkins lawns, the Kemper and the shuttlecocks',
    center: [-94.5790, 39.0445], radiusMi: 0.45, camera: { zoom: 15.8, pitch: 55, bearing: -30 } },
  { slug: 'brookside',    name: 'Brookside', tagline: 'Leafy shops, coffee and neighborhood favorites',
    center: [-94.5895, 39.0127], radiusMi: 0.6, camera: { zoom: 15.6, pitch: 55, bearing: 0 } },
  { slug: 'waldo',        name: 'Waldo', tagline: 'Pizza, dive bars and a laid-back local crowd',
    center: [-94.5937, 38.9930], radiusMi: 0.5, camera: { zoom: 15.8, pitch: 55, bearing: 15 } },
  { slug: 'north-kc',     name: 'North Kansas City', tagline: 'Breweries, Chicken N Pickle and Northland eats',
    center: [-94.5735, 39.1428], radiusMi: 0.7, camera: { zoom: 15.4, pitch: 55, bearing: -10 } },
  { slug: 'parkville',    name: 'Parkville', tagline: 'River-town main street, trails and chef’s-counter dining',
    center: [-94.6833, 39.1911], radiusMi: 0.6, camera: { zoom: 15.6, pitch: 55, bearing: 20 } },
  { slug: 'downtown-op',  name: 'Downtown Overland Park', tagline: 'Farmers market, bakeries and patio dining',
    center: [-94.6705, 38.9822], radiusMi: 0.6, camera: { zoom: 15.7, pitch: 55, bearing: -20 } },
]

// Camera the map starts at when arriving from the home-page globe: high above
// KC, looking straight down, so the 3D fly-in continues the globe's dive.
export const GLOBE_HANDOFF_CAMERA = { center: [-94.5786, 39.0997], zoom: 5.2, pitch: 0, bearing: 0 }

export const KC_OVERVIEW_CAMERA = { center: [-94.5860, 39.0750], zoom: 11.6, pitch: 45, bearing: -10 }

const BY_SLUG = new Map(KC_DISTRICTS.map(d => [d.slug, d]))
export const getDistrict = slug => BY_SLUG.get(slug) ?? null

/** Slug of the nearest district whose radius covers the point, or null. */
export function districtFor(lat, lng) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
  let best = null
  let bestMi = Infinity
  for (const d of KC_DISTRICTS) {
    const mi = distanceMi(lat, lng, d.center[1], d.center[0])
    if (mi <= d.radiusMi && mi < bestMi) { best = d.slug; bestMi = mi }
  }
  return best
}

/** Ranking for "top spots": rating weighted by how many people rated it. */
export function spotScore(exp) {
  const rating = Number(exp.google_rating ?? exp.rating) || 0
  const count = Number(exp.google_review_count) || 0
  return rating * Math.log10(10 + count)
}

/** { slug: experiences sorted best first } for every district (empty arrays included). */
export function groupByDistrict(experiences) {
  const out = Object.fromEntries(KC_DISTRICTS.map(d => [d.slug, []]))
  for (const e of experiences) {
    const slug = districtFor(Number(e.lat), Number(e.lng))
    if (slug) out[slug].push(e)
  }
  for (const slug of Object.keys(out)) out[slug].sort((a, b) => spotScore(b) - spotScore(a))
  return out
}

// ── Scroll-driven camera ─────────────────────────────────────────────────────

export const districtCamera = d => ({ center: d.center, ...d.camera })

/**
 * Where the carousel's middle sits between card centres, as a fractional card
 * index: 2.0 = centred on card 2, 2.5 = halfway between cards 2 and 3.
 */
export function fractionalIndex(centers, mid) {
  if (!centers.length || mid <= centers[0]) return 0
  for (let i = 0; i < centers.length - 1; i++) {
    if (mid <= centers[i + 1]) return i + (mid - centers[i]) / (centers[i + 1] - centers[i])
  }
  return centers.length - 1
}

const lerp = (a, b, t) => a + (b - a) * t
export const easeInOutCubic = t => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)

/**
 * Camera partway (t ∈ [0,1]) between two district cameras. With `arc`, the
 * camera rises and flattens a little mid-way, scaled by how far apart the
 * districts are — the same "pull back, glide, drop in" shape as a fly-to, so
 * scrubbing the carousel feels like flying rather than sliding.
 */
export function interpolateCamera(a, b, t, { arc = true } = {}) {
  const k = Math.min(1, Math.max(0, t))
  const e = easeInOutCubic(k)
  const lift = Math.sin(Math.PI * k)
  const mi = distanceMi(a.center[1], a.center[0], b.center[1], b.center[0])
  const turn = ((b.bearing - a.bearing + 540) % 360) - 180 // shortest way round
  return {
    center: [lerp(a.center[0], b.center[0], e), lerp(a.center[1], b.center[1], e)],
    zoom: lerp(a.zoom, b.zoom, e) - (arc ? Math.min(2.5, Math.log2(1 + mi)) * lift : 0),
    pitch: lerp(a.pitch, b.pitch, e) - (arc ? 15 * lift : 0),
    bearing: a.bearing + turn * e,
  }
}
