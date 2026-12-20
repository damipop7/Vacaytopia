/**
 * City configuration — Vtopia serves Kansas City only.
 *
 * Failures here mean another city could leak into the quiz, Browse page,
 * itinerary planner, map or weather.
 */
import { describe, it, expect } from 'vitest'
import {
  HOME_CITY, HOME_CITY_SLUG, ACTIVE_CITIES, SINGLE_CITY_MODE, isCityActive,
} from '../lib/cityConfig'
import { CITY_LABELS, BUDGET_LABELS, cityLabel } from '../lib/cities'
import { QUIZ_CITIES } from '../lib/travelQuiz'

const FORMER_CITIES = ['Miami', 'New York City', 'Orlando', 'Las Vegas', 'New Orleans', 'Austin']

describe('cityConfig — KC only', () => {
  it('Kansas City is the only active city', () => {
    expect(HOME_CITY).toBe('Kansas City')
    expect(HOME_CITY_SLUG).toBe('kansas-city')
    expect(ACTIVE_CITIES).toEqual(['Kansas City'])
    expect(SINGLE_CITY_MODE).toBe(true)
  })

  it('isCityActive accepts KC by name or slug, any casing', () => {
    expect(isCityActive('Kansas City')).toBe(true)
    expect(isCityActive('kansas city')).toBe(true)
    expect(isCityActive('kansas-city')).toBe(true)
  })

  it('isCityActive rejects every former city and empty input', () => {
    for (const city of FORMER_CITIES) {
      expect(isCityActive(city), `${city} should be inactive`).toBe(false)
    }
    expect(isCityActive('')).toBe(false)
    expect(isCityActive(undefined)).toBe(false)
  })
})

describe('CITY_LABELS', () => {
  it('only contains Kansas City', () => {
    expect(CITY_LABELS).toEqual({ 'kansas-city': 'Kansas City' })
  })

  it('cityLabel falls back to the raw key for trips saved before KC-only', () => {
    expect(cityLabel('kansas-city')).toBe('Kansas City')
    expect(cityLabel('miami')).toBe('miami')
    expect(cityLabel(undefined)).toBe('')
  })
})

describe('QUIZ_CITIES', () => {
  it('offers Kansas City only (no "flexible" / other cities)', () => {
    expect(QUIZ_CITIES.map(c => c.value)).toEqual(['Kansas City'])
  })
})

describe('BUDGET_LABELS — frontend lib', () => {
  it('has entries for all three tiers', () => {
    expect(BUDGET_LABELS['budget']).toBeDefined()
    expect(BUDGET_LABELS['mid']).toBeDefined()
    expect(BUDGET_LABELS['premium']).toBeDefined()
  })

  it('each label contains a dollar sign and /day', () => {
    for (const [tier, label] of Object.entries(BUDGET_LABELS)) {
      expect(label, `Budget tier "${tier}" label should contain "$"`).toContain('$')
      expect(label, `Budget tier "${tier}" label should contain "/day"`).toContain('/day')
    }
  })
})
