import { describe, it, expect } from 'vitest'
import { KC_DISTRICTS, districtFor, groupByDistrict, getDistrict, spotScore } from '../lib/districts'
import {
  legEstimate, buildSpatialIndex, nearby, planRoute, googleMapsDirectionsUrl, formatLeg, straightMi,
} from '../lib/proximity'
import {
  experiencesToGeoJSON, districtsToGeoJSON, routeToGeoJSON, circlePolygon, categoryColorExpression, DEFAULT_COLOR,
} from '../lib/exploreGeo'
import { fetchExploreExperiences } from '../hooks/useExploreExperiences'

// Real coordinates of well-known KC places
const P = {
  kauffman:   { id: 'kauffman',   title: 'Kauffman Center', lat: 39.0942, lng: -94.5871 }, // Crossroads edge
  bryants:    { id: 'bryants',    title: "Arthur Bryant's", lat: 39.0912, lng: -94.5560 }, // near 18th & Vine
  jazzMuseum: { id: 'jazz',       title: 'American Jazz Museum', lat: 39.0912, lng: -94.5621 },
  nelson:     { id: 'nelson',     title: 'Nelson-Atkins', lat: 39.0450, lng: -94.5809 },
  plazaBar:   { id: 'plazabar',   title: 'Plaza bar', lat: 39.0414, lng: -94.5912 },
  westport:   { id: 'westport',   title: 'Westport bar', lat: 39.0534, lng: -94.5942 },
  cityMarket: { id: 'citymarket', title: 'City Market', lat: 39.1096, lng: -94.5830 },
  lenexa:     { id: 'lenexa',     title: 'Far suburb', lat: 38.9536, lng: -94.7336 },
}

describe('districts', () => {
  it('has unique slugs, valid KC-area centers and fly-to cameras', () => {
    const slugs = KC_DISTRICTS.map(d => d.slug)
    expect(new Set(slugs).size).toBe(slugs.length)
    for (const d of KC_DISTRICTS) {
      const [lng, lat] = d.center
      expect(lat).toBeGreaterThan(38.8); expect(lat).toBeLessThan(39.3)
      expect(lng).toBeGreaterThan(-94.8); expect(lng).toBeLessThan(-94.4)
      expect(d.camera.pitch).toBeGreaterThan(0)
      expect(d.radiusMi).toBeGreaterThan(0)
    }
  })

  it('puts known places in the right district', () => {
    expect(districtFor(P.jazzMuseum.lat, P.jazzMuseum.lng)).toBe('18th-vine')
    expect(districtFor(P.cityMarket.lat, P.cityMarket.lng)).toBe('river-market')
    expect(districtFor(P.westport.lat, P.westport.lng)).toBe('westport')
    expect(districtFor(P.plazaBar.lat, P.plazaBar.lng)).toBe('plaza')
    expect(districtFor(P.nelson.lat, P.nelson.lng)).toBe('museum-district')
  })

  it('returns null outside every district and for bad input', () => {
    expect(districtFor(P.lenexa.lat, P.lenexa.lng)).toBeNull()
    expect(districtFor(NaN, -94.5)).toBeNull()
  })

  it('ranks top spots by rating weighted by review count', () => {
    expect(spotScore({ google_rating: 4.5, google_review_count: 5000 })).toBeGreaterThan(spotScore({ google_rating: 4.9, google_review_count: 3 }))
    const g = groupByDistrict([
      { ...P.westport, id: 'a', google_rating: 4.0, google_review_count: 10 },
      { ...P.westport, id: 'b', google_rating: 4.6, google_review_count: 900 },
      P.lenexa,
    ])
    expect(g.westport.map(e => e.id)).toEqual(['b', 'a'])
    expect(Object.keys(g)).toHaveLength(KC_DISTRICTS.length)
    expect(Object.values(g).flat().some(e => e.id === 'lenexa')).toBe(false)
  })

  it('getDistrict looks up by slug', () => {
    expect(getDistrict('plaza').name).toMatch(/Plaza/)
    expect(getDistrict('nope')).toBeNull()
  })
})

describe('legEstimate', () => {
  it('walks short hops and drives long ones', () => {
    const walk = legEstimate(P.jazzMuseum, P.bryants)
    expect(walk.mode).toBe('walk')
    expect(walk.minutes).toBeGreaterThanOrEqual(5)
    expect(walk.minutes).toBeLessThanOrEqual(12)
    const drive = legEstimate(P.cityMarket, P.plazaBar)
    expect(drive.mode).toBe('drive')
    expect(drive.minutes).toBeGreaterThan(10)
    expect(drive.minutes).toBeLessThan(30)
  })

  it('street distance is longer than straight line', () => {
    expect(legEstimate(P.nelson, P.plazaBar).streetMi).toBeGreaterThan(straightMi(P.nelson, P.plazaBar))
  })

  it('formats legs', () => {
    expect(formatLeg({ mode: 'walk', minutes: 8 })).toBe('8 min walk')
    expect(formatLeg({ mode: 'drive', minutes: 14 })).toBe('14 min drive')
  })
})

describe('nearby (spatial index)', () => {
  const all = Object.values(P)
  const index = buildSpatialIndex([...all, { id: 'nocoords', title: 'x', lat: null, lng: null }])

  it('ignores listings without coordinates', () => {
    expect(index.size).toBe(all.length)
  })

  it('finds walkable neighbours closest first, excluding itself', () => {
    const near = nearby(index, P.nelson, { maxStreetMi: 1.0 })
    expect(near.map(n => n.experience.id)).toEqual(['plazabar'])
    expect(near[0].mode).toBe('walk')
  })

  it('matches a brute-force search on random points', () => {
    const pts = Array.from({ length: 400 }, (_, i) => ({ id: `p${i}`, lat: 39.0 + ((i * 37) % 100) / 1000, lng: -94.6 + ((i * 53) % 100) / 1000 }))
    const idx = buildSpatialIndex(pts)
    for (const from of pts.slice(0, 20)) {
      const fast = nearby(idx, from, { maxStreetMi: 0.6, k: 50 }).map(n => n.experience.id).sort()
      const slow = pts.filter(p => p.id !== from.id && legEstimate(from, p).streetMi <= 0.6).map(p => p.id).sort()
      expect(fast).toEqual(slow)
    }
  })

  it('respects k and filter', () => {
    expect(nearby(index, P.jazzMuseum, { maxStreetMi: 5, k: 2 })).toHaveLength(2)
    expect(nearby(index, P.jazzMuseum, { maxStreetMi: 5, filter: e => e.id === 'nelson' }).map(n => n.experience.id)).toEqual(['nelson'])
  })
})

describe('planRoute', () => {
  it('orders stops to avoid zig-zagging', () => {
    // Given out of order: north, south, middle
    const r = planRoute([P.cityMarket, P.plazaBar, P.westport], { startId: 'citymarket' })
    expect(r.stops.map(s => s.id)).toEqual(['citymarket', 'westport', 'plazabar'])
    expect(r.legs).toHaveLength(2)
    expect(r.totalMinutes).toBe(r.legs.reduce((s, l) => s + l.minutes, 0))
  })

  it('never makes the trip longer than the order given', () => {
    const given = [P.plazaBar, P.cityMarket, P.nelson, P.kauffman, P.westport, P.jazzMuseum]
    const r = planRoute(given, { startId: 'plazabar' })
    const len = list => list.slice(1).reduce((s, x, i) => s + straightMi(list[i], x), 0)
    expect(len(r.stops)).toBeLessThanOrEqual(len(given) + 1e-9)
    expect(r.stops[0].id).toBe('plazabar')
    expect(new Set(r.stops.map(s => s.id)).size).toBe(given.length)
  })

  it('handles 0 or 1 stops', () => {
    expect(planRoute([]).legs).toEqual([])
    expect(planRoute([P.nelson])).toMatchObject({ legs: [], totalMinutes: 0 })
  })
})

describe('googleMapsDirectionsUrl', () => {
  it('builds origin, destination and waypoints', () => {
    const url = new URL(googleMapsDirectionsUrl([P.cityMarket, P.kauffman, P.westport], { mode: 'walking' }))
    expect(url.origin + url.pathname).toBe('https://www.google.com/maps/dir/')
    expect(url.searchParams.get('origin')).toBe('39.1096,-94.583')
    expect(url.searchParams.get('destination')).toBe('39.0534,-94.5942')
    expect(url.searchParams.get('waypoints')).toBe('39.0942,-94.5871')
    expect(url.searchParams.get('travelmode')).toBe('walking')
  })

  it('needs at least two stops and caps waypoints at 9', () => {
    expect(googleMapsDirectionsUrl([P.nelson])).toBeNull()
    const many = Array.from({ length: 14 }, (_, i) => ({ id: i, lat: 39 + i / 100, lng: -94.5 }))
    expect(new URL(googleMapsDirectionsUrl(many)).searchParams.get('waypoints').split('|')).toHaveLength(9)
  })
})

describe('exploreGeo', () => {
  it('builds point features with id, category and top tags, skipping rows without coords', () => {
    const fc = experiencesToGeoJSON([{ ...P.nelson, category: 'Arts & Culture', vibe_tags: ['free', 'art', 'kc-classic', 'views'] }, { id: 'x', lat: null, lng: null }])
    expect(fc.features).toHaveLength(1)
    expect(fc.features[0].geometry.coordinates).toEqual([-94.5809, 39.045])
    expect(fc.features[0].properties).toMatchObject({ id: 'nelson', category: 'Arts & Culture', tags: 'free,art,kc-classic' })
  })

  it('draws each district as a closed ring of the right size', () => {
    const fc = districtsToGeoJSON()
    expect(fc.features).toHaveLength(KC_DISTRICTS.length)
    const ring = circlePolygon([-94.59, 39.05], 0.5, 32)
    expect(ring).toHaveLength(33)
    expect(ring[0][0]).toBeCloseTo(ring[32][0], 10)
    expect(ring[0][1]).toBeCloseTo(ring[32][1], 10)
    // east-most point is ~0.5 mi from the centre
    const east = ring[0]
    expect(straightMi({ lat: 39.05, lng: -94.59 }, { lat: east[1], lng: east[0] })).toBeCloseTo(0.5, 1)
  })

  it('route GeoJSON has one line and numbered stops', () => {
    const fc = routeToGeoJSON([P.cityMarket, P.kauffman])
    expect(fc.features.filter(f => f.properties.kind === 'line')).toHaveLength(1)
    expect(fc.features.filter(f => f.properties.kind === 'stop').map(f => f.properties.n)).toEqual(['1', '2'])
    expect(routeToGeoJSON([P.nelson]).features.map(f => f.properties.kind)).toEqual(['stop'])
  })

  it('color expression falls back for unknown categories', () => {
    const expr = categoryColorExpression()
    expect(expr[0]).toBe('match')
    expect(expr[expr.length - 1]).toBe(DEFAULT_COLOR)
  })
})

describe('fetchExploreExperiences', () => {
  it('asks only for active KC rows with coordinates', async () => {
    const calls = []
    const b = {
      select: (...a) => (calls.push(['select', ...a]), b),
      eq: (...a) => (calls.push(['eq', ...a]), b),
      not: (...a) => (calls.push(['not', ...a]), b),
      order: (...a) => (calls.push(['order', ...a]), b),
      range: () => Promise.resolve({ data: [{ id: 1 }], error: null }),
    }
    const out = await fetchExploreExperiences({ from: t => (calls.push(['from', t]), b) })
    expect(out).toEqual([{ id: 1 }])
    expect(calls).toEqual(expect.arrayContaining([
      ['from', 'experiences'], ['eq', 'is_active', true], ['eq', 'city', 'Kansas City'],
      ['not', 'lat', 'is', null], ['not', 'lng', 'is', null],
    ]))
    expect(calls.find(c => c[0] === 'select')[1]).not.toMatch(/\*/)
  })

  it('pages past PostgREST\'s 1,000-row cap, in a stable order', async () => {
    const ranges = []
    const rows = Array.from({ length: 1300 }, (_, i) => ({ id: i }))
    const b = {
      select: () => b, eq: () => b, not: () => b, order: () => b,
      range: (from, to) => (ranges.push([from, to]), Promise.resolve({ data: rows.slice(from, to + 1), error: null })),
    }
    const out = await fetchExploreExperiences({ from: () => b })
    expect(out).toHaveLength(1300)
    expect(ranges).toEqual([[0, 999], [1000, 1999]])
  })

  it('asks for what the price and open-now filters need', async () => {
    const { EXPLORE_COLUMNS } = await import('../hooks/useExploreExperiences')
    for (const col of ['price_tier', 'google_price_level', 'price_per_person', 'experience_type', 'tags', 'hours', 'experience_menus(price_min,price_max)', 'google_rating']) {
      expect(EXPLORE_COLUMNS).toContain(col)
    }
  })
})
