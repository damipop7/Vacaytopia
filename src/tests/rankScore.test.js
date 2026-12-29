/** Browse ranked a 5.0 with 4 reviews above places with thousands (TODO bug). */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { rankScore, RANK_PRIOR } from '../lib/rating'
import { scoreExperience } from '../hooks/useRecommendations'

const tiny = { google_rating: 5.0, google_review_count: 4 }
const joes = { google_rating: 4.7, google_review_count: 10000 }

describe('rankScore', () => {
  it('a 4.7 from 10,000 reviews beats a 5.0 from 4', () => {
    expect(rankScore(joes)).toBeGreaterThan(rankScore(tiny))
  })
  it('a place with many reviews keeps about its own rating', () => {
    expect(rankScore(joes)).toBeCloseTo(4.7, 1)
  })
  it('few reviews sit near the prior; no rating at all ranks last', () => {
    expect(Math.abs(rankScore(tiny) - RANK_PRIOR)).toBeLessThan(0.1)
    expect(rankScore({})).toBe(0)
    expect(rankScore({ google_rating: 0, rating: 0 })).toBe(0)
  })
  it('a well-reviewed low rating still ranks below a well-reviewed high one', () => {
    expect(rankScore({ google_rating: 3.9, google_review_count: 2000 })).toBeLessThan(rankScore({ google_rating: 4.6, google_review_count: 300 }))
  })
})

describe('where ranking happens', () => {
  it('Recommended (no quiz) uses the weighted score', () => {
    expect(scoreExperience(joes, null)).toBeGreaterThan(scoreExperience(tiny, null))
  })
  it('Top Rated sorts by rankScore, not Vtopia\'s own rating (0 for everyone)', () => {
    // Browse sorts through the shared sorter
    const page = readFileSync('src/pages/BrowsePage.jsx', 'utf8')
    expect(page).toMatch(/sortExperiences\(/)
    expect(page).not.toMatch(/b\.rating - a\.rating/)
    const lib = readFileSync('src/lib/experienceFilters.js', 'utf8')
    expect(lib).toMatch(/'Top Rated': \(a, b\) => rankScore\(b\) - rankScore\(a\)/)
  })
})
