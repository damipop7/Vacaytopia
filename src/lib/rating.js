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
