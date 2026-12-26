/**
 * The rating to rank and display by: Google's public rating when known,
 * otherwise Vtopia's own (0 until Vtopia has reviews of its own).
 */
export function displayRating(exp) {
  const g = Number(exp?.google_rating)
  if (g > 0) return { value: g, count: Number(exp.google_review_count) || 0, source: 'google' }
  const v = Number(exp?.rating)
  if (v > 0) return { value: v, count: Number(exp.review_count) || 0, source: 'vtopia' }
  return null
}

/**
 * Review-weighted rating for ranking (Bayesian average): a place's rating pulled
 * toward the KC average until it has enough reviews to stand on its own, so a 5.0
 * from 4 reviews no longer outranks a 4.7 from 10,000. Display stays displayRating().
 * KC's average Google rating is ~4.58 (median 242 reviews); the prior sits a little
 * below it so an unproven place doesn't look better than average.
 */
export const RANK_PRIOR = 4.4
export const RANK_WEIGHT = 50 // reviews before a place's own rating counts as much as the prior

export function rankScore(exp) {
  const r = displayRating(exp)
  if (!r) return 0
  return (r.value * r.count + RANK_PRIOR * RANK_WEIGHT) / (r.count + RANK_WEIGHT)
}

/** Limited lists (homepage picks) only consider places with at least this many reviews. */
export const FEATURED_MIN_REVIEWS = 50
