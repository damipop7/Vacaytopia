/**
 * "What's close to what" for the 3D explorer — all computed in the browser
 * from listing coordinates. No location or route is ever sent anywhere; turn-
 * by-turn navigation is handed off to Google Maps via a URL.
 *
 * - buildSpatialIndex / nearby: grid buckets so a lookup checks only
 *   neighbouring cells instead of all ~1,300 listings.
 * - legEstimate: walking vs. driving time from straight-line distance, with a
 *   detour factor because streets aren't straight lines.
 * - planRoute: orders chosen stops to minimise travel (nearest-neighbour start,
 *   then 2-opt improvement — a classic travelling-salesman heuristic).
 */
import { distanceMi } from './geo'

export const DETOUR = 1.3       // street distance ≈ 1.3 × straight line in a grid city
export const WALK_MPH = 3
export const DRIVE_MPH = 22     // city average incl. lights
export const DRIVE_OVERHEAD_MIN = 6 // parking, getting in and out
export const MAX_WALK_MI = 1.2  // street miles; beyond this we suggest driving/rideshare

const point = e => ({ lat: Number(e.lat), lng: Number(e.lng) })
const hasCoords = e => Number.isFinite(Number(e?.lat)) && Number.isFinite(Number(e?.lng)) && e.lat !== null && e.lng !== null

export function straightMi(a, b) {
  const p = point(a), q = point(b)
  return distanceMi(p.lat, p.lng, q.lat, q.lng)
}

/** { mode: 'walk' | 'drive', streetMi, minutes } for going from a to b. */
export function legEstimate(a, b) {
  const streetMi = straightMi(a, b) * DETOUR
  if (streetMi <= MAX_WALK_MI) {
    return { mode: 'walk', streetMi, minutes: Math.max(1, Math.round((streetMi / WALK_MPH) * 60)) }
  }
  return { mode: 'drive', streetMi, minutes: Math.round((streetMi / DRIVE_MPH) * 60 + DRIVE_OVERHEAD_MIN) }
}

// ── Spatial index ────────────────────────────────────────────────────────────

const MI_PER_DEG_LAT = 69.0
const cellKey = (x, y) => `${x}:${y}`

export function buildSpatialIndex(experiences, cellMi = 0.25) {
  const located = experiences.filter(hasCoords)
  const refLat = located.length ? located.reduce((s, e) => s + Number(e.lat), 0) / located.length : 39.1
  const degLat = cellMi / MI_PER_DEG_LAT
  const degLng = cellMi / (MI_PER_DEG_LAT * Math.cos((refLat * Math.PI) / 180))
  const cells = new Map()
  const cellOf = e => [Math.floor(Number(e.lng) / degLng), Math.floor(Number(e.lat) / degLat)]
  for (const e of located) {
    const [x, y] = cellOf(e)
    const k = cellKey(x, y)
    if (!cells.has(k)) cells.set(k, [])
    cells.get(k).push(e)
  }
  return { cells, cellOf, cellMi, size: located.length }
}

/**
 * Up to k listings within maxStreetMi (street distance) of `from`, closest
 * first, each with its leg estimate. `from` is excluded.
 */
export function nearby(index, from, { maxStreetMi = 0.75, k = 6, filter } = {}) {
  if (!hasCoords(from)) return []
  const reach = Math.ceil(maxStreetMi / DETOUR / index.cellMi)
  const [cx, cy] = index.cellOf(from)
  const found = []
  for (let dx = -reach; dx <= reach; dx++) {
    for (let dy = -reach; dy <= reach; dy++) {
      for (const e of index.cells.get(cellKey(cx + dx, cy + dy)) ?? []) {
        if (e.id === from.id || (filter && !filter(e))) continue
        const leg = legEstimate(from, e)
        if (leg.streetMi <= maxStreetMi) found.push({ experience: e, ...leg })
      }
    }
  }
  return found.sort((a, b) => a.streetMi - b.streetMi).slice(0, k)
}

// ── Route planning ───────────────────────────────────────────────────────────

function pathCost(order, stops) {
  let c = 0
  for (let i = 1; i < order.length; i++) c += straightMi(stops[order[i - 1]], stops[order[i]])
  return c
}

/**
 * Best visiting order for `stops` (open path: you don't return to the start).
 * If `startId` is given, that stop stays first. Returns
 * { stops, legs: [{from, to, mode, streetMi, minutes}], totalMinutes, totalStreetMi }.
 */
export function planRoute(stops, { startId } = {}) {
  const list = stops.filter(hasCoords)
  if (list.length <= 1) return { stops: list, legs: [], totalMinutes: 0, totalStreetMi: 0 }

  // nearest-neighbour from the chosen (or first) stop
  const startIdx = Math.max(0, list.findIndex(s => s.id === startId))
  const order = [startIdx]
  const left = new Set(list.map((_, i) => i).filter(i => i !== startIdx))
  while (left.size) {
    const last = list[order[order.length - 1]]
    let best = -1, bestMi = Infinity
    for (const i of left) {
      const mi = straightMi(last, list[i])
      if (mi < bestMi) { bestMi = mi; best = i }
    }
    order.push(best)
    left.delete(best)
  }

  // 2-opt: reverse segments while it shortens the path (first stop fixed)
  let improved = true
  while (improved) {
    improved = false
    for (let i = 1; i < order.length - 1; i++) {
      for (let j = i + 1; j < order.length; j++) {
        const next = [...order.slice(0, i), ...order.slice(i, j + 1).reverse(), ...order.slice(j + 1)]
        if (pathCost(next, list) + 1e-9 < pathCost(order, list)) { order.splice(0, order.length, ...next); improved = true }
      }
    }
  }

  const ordered = order.map(i => list[i])
  const legs = ordered.slice(1).map((to, i) => ({ from: ordered[i], to, ...legEstimate(ordered[i], to) }))
  return {
    stops: ordered,
    legs,
    totalMinutes: legs.reduce((s, l) => s + l.minutes, 0),
    totalStreetMi: legs.reduce((s, l) => s + l.streetMi, 0),
  }
}

/** Google Maps directions for an ordered route (free, no API key). Max 9 waypoints. */
export function googleMapsDirectionsUrl(orderedStops, { mode = 'walking' } = {}) {
  const pts = orderedStops.filter(hasCoords).map(e => `${Number(e.lat)},${Number(e.lng)}`)
  if (pts.length < 2) return null
  const params = new URLSearchParams({ api: '1', origin: pts[0], destination: pts[pts.length - 1], travelmode: mode })
  const middle = pts.slice(1, -1).slice(0, 9)
  if (middle.length) params.set('waypoints', middle.join('|'))
  return `https://www.google.com/maps/dir/?${params.toString()}`
}

/** "8 min walk" / "14 min drive" */
export function formatLeg(leg) {
  return `${leg.minutes} min ${leg.mode === 'walk' ? 'walk' : 'drive'}`
}
