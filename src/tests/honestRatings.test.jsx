/**
 * The old sync-osm-places function invented ratings, review counts and prices.
 * It is gone, migration 037 clears what it wrote, and the app ranks and shows
 * real Google ratings instead of Vtopia's own (empty) rating.
 */
import { describe, it, expect, vi } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import process from 'node:process'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { displayRating } from '../lib/rating'
import { scoreExperience } from '../hooks/useRecommendations'

vi.mock('../hooks/useWishlist', () => ({
  useWishlist: () => ({ isSaved: () => false, toggleSave: vi.fn(), isSaving: false, saveError: null }),
}))
const { default: ExperienceCard } = await import('../components/cards/ExperienceCard')

const ROOT = process.cwd()

describe('displayRating', () => {
  it('prefers the Google rating and count', () => {
    expect(displayRating({ google_rating: '4.5', google_review_count: 4471, rating: '0.00', review_count: 0 }))
      .toEqual({ value: 4.5, count: 4471, source: 'google' })
  })
  it('falls back to a real Vtopia rating, else null', () => {
    expect(displayRating({ google_rating: null, rating: '4.2', review_count: 3 })).toEqual({ value: 4.2, count: 3, source: 'vtopia' })
    expect(displayRating({ google_rating: null, rating: '0.00' })).toBeNull()
    expect(displayRating(null)).toBeNull()
  })
})

describe('scoreExperience', () => {
  it('ranks by the (review-weighted) Google rating when there is no quiz', () => {
    expect(scoreExperience({ google_rating: 4.6, google_review_count: 100000, rating: 0 }, null)).toBeCloseTo(46, 0)
    expect(scoreExperience({ google_rating: null, rating: 0 }, null)).toBe(0)
  })
  it('uses the Google rating for the rating points', () => {
    const quiz = { interests: [], travel_style: 'x' }
    const lo = scoreExperience({ category: 'Food & Drink', google_rating: 1, google_review_count: 100000, rating: 0 }, quiz)
    const hi = scoreExperience({ category: 'Food & Drink', google_rating: 5, google_review_count: 100000, rating: 0 }, quiz)
    expect(hi - lo).toBeGreaterThanOrEqual(3) // ~4 rating points, rounded
  })
})

describe('ExperienceCard rating', () => {
  const base = { id: 'a', title: 'Grinders', city: 'Kansas City', category: 'Food & Drink', price_per_person: 0 }
  const renderCard = exp => render(<MemoryRouter><ExperienceCard experience={exp} /></MemoryRouter>)

  it('shows the Google rating with its review count', () => {
    renderCard({ ...base, google_rating: '4.5', google_review_count: 4471, rating: '0.00', review_count: 0 })
    expect(screen.getByTestId('card-rating')).toHaveTextContent('4.5(4,471 Google)')
  })
  it('shows no stars when there is no real rating', () => {
    renderCard({ ...base, google_rating: null, rating: '0.00', review_count: 0 })
    expect(screen.queryByTestId('card-rating')).toBeNull()
  })
})

describe('sync-osm-places removal + migration 037', () => {
  it('the function that invented numbers is gone', () => {
    expect(existsSync(join(ROOT, 'supabase/functions/sync-osm-places'))).toBe(false)
  })
  it('037 resets rating, review count and price for OSM rows only, keeping Google data', () => {
    const sql = readFileSync(join(ROOT, 'supabase/migrations/037_clear_fake_osm_ratings.sql'), 'utf8').replace(/--.*$/gm, '')
    expect(sql).toMatch(/UPDATE public\.experiences/)
    expect(sql).toMatch(/rating\s*=\s*0/)
    expect(sql).toMatch(/review_count\s*=\s*0/)
    expect(sql).toMatch(/price_per_person\s*=\s*0/)
    expect(sql).toMatch(/price_tier\s*=\s*NULL/)
    expect(sql).toMatch(/WHERE source = 'osm';/)
    expect(sql).not.toMatch(/google_/)
  })
  it('no edge function generates random ratings or review counts', () => {
    const dir = join(ROOT, 'supabase/functions')
    const src = ['generate-itinerary', 'nl-search', 'place-photo', 'personalize-experience', 'experience-chat']
      .map(f => readFileSync(join(dir, f, 'index.ts'), 'utf8')).join('\n')
    expect(src).not.toMatch(/generateRating|generateReviewCount/)
  })
})
