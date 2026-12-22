/** GeoJSON builders for the 3D explorer's MapLibre sources (pure, testable). */
import { KC_DISTRICTS } from './districts'
import { topVibeTags } from './vibeTags'

export const CATEGORY_COLORS = {
  'Food & Drink':   '#D9480F',
  'Nightlife':      '#7048E8',
  'Outdoors':       '#2B8A3E',
  'Arts & Culture': '#C2255C',
  'Sports':         '#1971C2',
  'Wellness':       '#0CA678',
}
export const DEFAULT_COLOR = '#495057'
export const GOLD = '#F5A623'
export const BLUE = '#034694'

/** MapLibre `match` expression: category → color. */
export function categoryColorExpression() {
  return ['match', ['get', 'category'], ...Object.entries(CATEGORY_COLORS).flat(), DEFAULT_COLOR]
}

export function experiencesToGeoJSON(experiences) {
  return {
    type: 'FeatureCollection',
    features: experiences
      .filter(e => Number.isFinite(Number(e.lat)) && Number.isFinite(Number(e.lng)) && e.lat !== null && e.lng !== null)
      .map(e => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [Number(e.lng), Number(e.lat)] },
        properties: { id: e.id, title: e.title ?? '', category: e.category ?? '', tags: topVibeTags(e.vibe_tags, 3).join(',') },
      })),
  }
}

/** Approximate circle as a polygon ring of `steps` points. center = [lng, lat]. */
export function circlePolygon(center, radiusMi, steps = 64) {
  const [lng, lat] = center
  const dLat = radiusMi / 69.0
  const dLng = radiusMi / (69.0 * Math.cos((lat * Math.PI) / 180))
  const ring = []
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * 2 * Math.PI
    ring.push([lng + dLng * Math.cos(t), lat + dLat * Math.sin(t)])
  }
  return ring
}

export function districtsToGeoJSON(districts = KC_DISTRICTS) {
  return {
    type: 'FeatureCollection',
    features: districts.map(d => ({
      type: 'Feature',
      geometry: { type: 'Polygon', coordinates: [circlePolygon(d.center, d.radiusMi)] },
      properties: { slug: d.slug, name: d.name },
    })),
  }
}

/** Route line + numbered stop points for an ordered list of stops. */
export function routeToGeoJSON(orderedStops) {
  const coords = orderedStops.map(s => [Number(s.lng), Number(s.lat)])
  return {
    type: 'FeatureCollection',
    features: [
      ...(coords.length >= 2 ? [{ type: 'Feature', geometry: { type: 'LineString', coordinates: coords }, properties: { kind: 'line' } }] : []),
      ...coords.map((c, i) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: c }, properties: { kind: 'stop', n: String(i + 1) } })),
    ],
  }
}
