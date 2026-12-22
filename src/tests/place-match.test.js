import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { normalizePlaceName, isSamePlace, pickPlace } from '../lib/placeMatch'

const KC = { latitude: 39.0997, longitude: -94.5786 }
const VAN_NUYS = { latitude: 34.1899, longitude: -118.4514 }
const place = (name, extra = {}) => ({ id: name, displayName: { text: name }, userRatingCount: 500, businessStatus: 'OPERATIONAL', location: KC, ...extra })

describe('normalizePlaceName', () => {
  it('drops possessives, accents, punctuation and filler words', () => {
    expect(normalizePlaceName("Arthur Bryant's Barbeque")).toEqual(['arthur', 'bryant', 'barbeque'])
    expect(normalizePlaceName('T’ähä Mexican Kitchen')).toEqual(['taha', 'mexican', 'kitchen'])
    expect(normalizePlaceName('The Parker Hollow')).toEqual(['parker', 'hollow'])
    expect(normalizePlaceName('Hank’s Garage & Grill')).toEqual(['hank', 'garage'])
  })
})

describe('isSamePlace', () => {
  it('matches when every wanted word is present', () => {
    expect(isSamePlace("Arthur Bryant's", "Arthur Bryant's Barbeque")).toBe(true)
    expect(isSamePlace("Fritz's", "Fritz's Railroad Restaurant")).toBe(true)
    expect(isSamePlace('Gates Bar-B-Q', 'Gates Bar-B-Q')).toBe(true)
  })

  it('rejects a different place returned by the same search', () => {
    expect(isSamePlace("Arthur Bryant's", 'Joe’s Kansas City Bar-B-Que')).toBe(false)
    expect(isSamePlace('Anjin', 'Antler Room')).toBe(false)
    expect(isSamePlace('Sour Rabbit', 'Rabbit Hole')).toBe(false)
  })

  it('never matches an empty or filler-only name', () => {
    expect(isSamePlace('The Restaurant', 'Anything')).toBe(false)
  })
})

describe('pickPlace', () => {
  it('takes the first matching, open, well-reviewed result', () => {
    const results = [place('Joe’s Kansas City'), place('Gates Bar-B-Q', { id: 'g1' }), place('Gates Bar-B-Q', { id: 'g2' })]
    expect(pickPlace(results, 'Gates Bar-B-Q')).toEqual({ place: results[1], reason: 'ok' })
  })

  it('explains why nothing was picked', () => {
    expect(pickPlace([place('Other Spot')], 'Anjin').reason).toBe('no result with a matching name')
    expect(pickPlace([place('Anjin', { businessStatus: 'CLOSED_PERMANENTLY' })], 'Anjin').reason).toMatch(/closed/)
    expect(pickPlace([place('Anjin', { userRatingCount: 3 })], 'Anjin').reason).toMatch(/fewer than 10/)
  })

  it('rejects a same-name branch outside the KC metro (Bludso’s Van Nuys)', () => {
    const out = pickPlace([place("Bludso's BBQ", { location: VAN_NUYS })], "Bludso's")
    expect(out.place).toBeNull()
    expect(out.reason).toMatch(/not in the KC metro \(\d+ km away\)/)
  })

  it('accepts suburbs inside the metro and rejects results with no location', () => {
    const overlandPark = { latitude: 38.9822, longitude: -94.6708 }
    expect(pickPlace([place('Anjin', { location: overlandPark })], 'Anjin').place).not.toBeNull()
    expect(pickPlace([place('Anjin', { location: undefined })], 'Anjin').reason).toMatch(/no location/)
  })

  it('prefers the local branch when a far one comes first', () => {
    const far = place('Din Tai Fung', { id: 'la', location: VAN_NUYS })
    const near = place('Din Tai Fung', { id: 'kc' })
    expect(pickPlace([far, near], 'Din Tai Fung').place.id).toBe('kc')
  })

  it('treats a missing businessStatus as open', () => {
    expect(pickPlace([place('Anjin', { businessStatus: undefined })], 'Anjin').place).not.toBeNull()
  })
})

describe('buzz place list', () => {
  const list = JSON.parse(readFileSync('scripts/data/buzz-places-2026-12.json', 'utf8'))
  const CATEGORIES = ['Food & Drink', 'Outdoors', 'Nightlife', 'Sports', 'Arts & Culture', 'Wellness']

  it('every entry has a valid category, a type and a reason', () => {
    for (const e of list) {
      expect(CATEGORIES).toContain(e.category)
      expect(e.experience_type).toBeTruthy()
      expect(e.why).toBeTruthy()
    }
  })

  it('every entry name would match itself', () => {
    for (const e of list) expect(isSamePlace(e.name, e.name)).toBe(true)
  })
})
