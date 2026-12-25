/**
 * #5: listings with no price on file used to say "Free" (price_per_person = 0
 * means "unknown" for most of the catalogue). Now "Free" is shown only for
 * genuinely free places; otherwise a menu range, a tier, or nothing.
 */
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import process from 'node:process'
import { priceInfo, priceTierOf, menuRangeOf } from '../lib/price'
import { EXPERIENCE_COLUMNS, applyExperienceQuery } from '../hooks/useRecommendations'

vi.mock('../hooks/useWishlist', () => ({
  useWishlist: () => ({ isSaved: () => false, toggleSave: vi.fn(), isSaving: false, saveError: null }),
}))
const { default: ExperienceCard } = await import('../components/cards/ExperienceCard')

const base = { id: 'a', title: 'Spot', city: 'Kansas City', category: 'Food & Drink', price_per_person: 0, price_tier: null, google_price_level: null, experience_type: 'food_walkup' }

describe('priceInfo', () => {
  it('unknown price is not "Free"', () => {
    expect(priceInfo(base)).toEqual({ kind: 'unknown', label: null, tier: null, title: null })
  })
  it('free only for free types (or a free tag) with no price', () => {
    expect(priceInfo({ ...base, experience_type: 'outdoor_free' })).toMatchObject({ kind: 'free', label: 'Free' })
    expect(priceInfo({ ...base, experience_type: 'cultural_free' })).toMatchObject({ kind: 'free' })
    expect(priceInfo({ ...base, tags: ['free'] })).toMatchObject({ kind: 'free' })
    expect(priceInfo({ ...base, experience_type: 'outdoor_free', price_per_person: 12 })).toMatchObject({ kind: 'tier', label: '$' })
  })
  it('menu range beats a tier, as object or array embed', () => {
    expect(priceInfo({ ...base, google_price_level: 2, experience_menus: { price_min: 7.5, price_max: 39.5 } }))
      .toMatchObject({ kind: 'range', label: '$8–40', tier: 2 })
    expect(priceInfo({ ...base, experience_menus: [{ price_min: 12, price_max: 12 }] })).toMatchObject({ kind: 'range', label: '$12' })
    expect(menuRangeOf({ experience_menus: null })).toBeNull()
    expect(menuRangeOf({ experience_menus: { price_min: null, price_max: 20 } })).toBeNull()
  })
  it('tier from price_tier, then Google price level, then a real price', () => {
    expect(priceTierOf({ ...base, price_tier: 3, google_price_level: 1 })).toBe(3)
    expect(priceTierOf({ ...base, google_price_level: 2 })).toBe(2)
    expect(priceTierOf({ ...base, price_per_person: 45 })).toBe(3)
    expect(priceTierOf({ ...base, google_price_level: 0 })).toBeNull()
    expect(priceInfo({ ...base, google_price_level: 4 })).toMatchObject({ kind: 'tier', label: '$$$$', title: 'Premium ($80+)' })
  })
})

describe('ExperienceCard price', () => {
  const renderCard = exp => render(<MemoryRouter><ExperienceCard experience={exp} /></MemoryRouter>)
  it('shows nothing (not "Free") when the price is unknown', () => {
    renderCard(base)
    expect(screen.getByTestId('price')).toHaveAttribute('data-kind', 'unknown')
    expect(screen.queryByText('Free')).toBeNull()
  })
  it('shows Free for a free park, a menu range for a restaurant, $$ from Google', () => {
    const { unmount } = renderCard({ ...base, experience_type: 'outdoor_free', category: 'Outdoors' })
    expect(screen.getByTestId('price')).toHaveTextContent('Free')
    unmount()
    const r = renderCard({ ...base, experience_menus: { price_min: 10, price_max: 23.5 } })
    expect(screen.getByTestId('price')).toHaveTextContent('$10–24')
    r.unmount()
    renderCard({ ...base, google_price_level: 2 })
    expect(screen.getByTestId('price')).toHaveAttribute('data-kind', 'tier')
    expect(screen.getByTestId('price')).toHaveTextContent('$$$$') // "$$" + grey "$$"
  })
})

describe('queries carry the menu range', () => {
  it('catalogue columns embed experience_menus price range', () => {
    expect(EXPERIENCE_COLUMNS).toBe('*, experience_menus(price_min, price_max)')
    const calls = []
    const q = new Proxy({}, { get: (_, m) => (...a) => { calls.push([m, ...a]); return q } })
    applyExperienceQuery(q, {})
    expect(calls[0]).toEqual(['eq', 'is_active', true])
  })
})

function files(dir) {
  return readdirSync(dir).flatMap(n => {
    const p = join(dir, n)
    if (statSync(p).isDirectory()) return n === 'tests' ? [] : files(p)
    return /\.(jsx?|tsx?)$/.test(n) ? [p] : []
  })
}
describe('guard', () => {
  it('no code turns a missing price into "Free"', () => {
    const ROOT = process.cwd()
    const bad = files(join(ROOT, 'src'))
      .filter(f => /price_per_person[^\n]{0,60}:\s*['"]Free['"]|\['Free',\s*'\$'/.test(readFileSync(f, 'utf8')))
      .map(f => f.slice(ROOT.length + 1))
    expect(bad).toEqual([])
  })
})
