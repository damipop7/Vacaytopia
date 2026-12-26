import { useQuery, keepPreviousData } from '@tanstack/react-query'
import { displayRating, rankScore, FEATURED_MIN_REVIEWS } from '../lib/rating'
import { supabase } from '../lib/supabase'
import { useAuthStore } from '../store/authStore'

const WEIGHTS = {
  categoryMatch: 35,
  budgetFit:     25,
  cityMatch:     20,
  styleMatch:    10,
  rating:         5,
  savedBonus:     5,
}

export { displayRating }

export function scoreExperience(experience, quizAnswers, savedIds = []) {
  // review-weighted, so a 5.0 from 4 reviews doesn't beat a 4.7 from thousands
  const ratingValue = rankScore(experience)
  if (!quizAnswers) return ratingValue * 10

  let score = 0

  const interests = quizAnswers.interests || []
  const categoryMap = {
    'Food & Drink':  'food',
    'Outdoors':      'outdoors',
    'Nightlife':     'nightlife',
    'Sports':        'sports',
    'Arts & Culture':'arts',
    'Wellness':      'wellness',
  }
  const expInterestKey = categoryMap[experience.category]
  if (expInterestKey && interests.includes(expInterestKey)) {
    score += WEIGHTS.categoryMatch
  } else if (interests.length === 0) {
    score += WEIGHTS.categoryMatch * 0.5
  }

  const budget = quizAnswers.budget ?? 500
  if (experience.price_per_person <= budget) {
    const budgetRatio = experience.price_per_person / budget
    score += WEIGHTS.budgetFit * (1 - budgetRatio * 0.5)
  }

  const destCity = quizAnswers.destination_city
  if (!destCity || destCity === 'all') {
    score += WEIGHTS.cityMatch * 0.5
  } else if (experience.city === destCity) {
    score += WEIGHTS.cityMatch
  }

  const styleMatchMap = {
    spontaneous: ['Nightlife', 'Outdoors'],
    planner:     ['Arts & Culture', 'Food & Drink'],
    solo:        ['Outdoors', 'Wellness', 'Arts & Culture'],
    social:      ['Food & Drink', 'Nightlife', 'Sports'],
    luxury:      ['Wellness', 'Arts & Culture', 'Food & Drink'],
    budget:      [],
  }
  const styleCategories = styleMatchMap[quizAnswers.travel_style] || []
  if (styleCategories.includes(experience.category)) {
    score += WEIGHTS.styleMatch
  } else {
    score += WEIGHTS.styleMatch * 0.3
  }

  score += (ratingValue / 5) * WEIGHTS.rating

  if (savedIds.includes(experience.id)) {
    score += WEIGHTS.savedBonus
  }

  return Math.round(score)
}

/**
 * The signed-in user's latest quiz answers + saved ids — the inputs to
 * scoreExperience. Shared by Browse recommendations and the For-you feed.
 */
export function useUserPrefs() {
  const { user } = useAuthStore()
  const { data } = useQuery({
    queryKey: ['user-prefs', user?.id],
    queryFn: async () => {
      if (!user) return { quizAnswers: null, savedIds: [] }
      const [quizResult, savedResult] = await Promise.allSettled([
        supabase
          .from('quiz_results')
          .select('*')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase
          .from('wishlists')
          .select('experience_id')
          .eq('user_id', user.id),
      ])
      const quizData  = quizResult.status  === 'fulfilled' ? quizResult.value.data   : null
      const savedData = savedResult.status === 'fulfilled' ? savedResult.value.data  : []
      return {
        quizAnswers: quizData ?? null,
        savedIds: (savedData || []).map(w => w.experience_id),
      }
    },
    enabled: !!user,
    staleTime: 1000 * 60 * 10, // cache user prefs for 10 min
    placeholderData: { quizAnswers: null, savedIds: [] },
  })
  return data || { quizAnswers: null, savedIds: [] }
}

/**
 * Applies Browse/Home filters to a Supabase experiences query.
 *
 * The order is stable (Google rating, then id) so a limited query returns the best-rated
 * rows instead of whatever Postgres happens to read first. With no `limit` the
 * caller fetches every active listing via fetchAllPages, so recommendations,
 * search and filters see the whole catalogue.
 */
/** Catalogue columns + the menu's typical price range (one-to-one, experience_menus) for price labels. */
export const EXPERIENCE_COLUMNS = '*, experience_menus(price_min, price_max)'

export function applyExperienceQuery(query, { city, category, maxBudget, limit } = {}) {
  let q = query.eq('is_active', true)
  if (city && city !== 'all')          q = q.eq('city', city)
  if (category && category !== 'all')  q = q.eq('category', category)
  if (maxBudget && maxBudget < 500)    q = q.lte('price_per_person', maxBudget)
  q = q.order('google_rating', { ascending: false, nullsFirst: false }).order('id', { ascending: true })
  // a short list (homepage) can't re-rank every row, so leave out places with few reviews
  if (limit) q = q.gte('google_review_count', FEATURED_MIN_REVIEWS).limit(limit)
  return q
}

/** PostgREST returns at most this many rows per request (KC has ~1,300 listings). */
export const MAX_ROWS_PER_REQUEST = 1000

/**
 * Runs `makeQuery()` page by page with .range() until a short page comes back.
 * `makeQuery` must build a fresh query each time (Supabase builders run once).
 */
export async function fetchAllPages(makeQuery, pageSize = MAX_ROWS_PER_REQUEST) {
  const rows = []
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await makeQuery().range(from, from + pageSize - 1)
    if (error) throw error
    const page = data || []
    rows.push(...page)
    if (page.length < pageSize) return rows
  }
}

export function useRecommendations(filters = {}) {
  const { city, category, maxBudget, limit } = filters
  // Separate query for user data so it doesn't bust the experiences cache
  const userData = useUserPrefs()

  const experiencesQuery = useQuery({
    queryKey: ['experiences', city, category, maxBudget, limit],
    queryFn: async () => {
      const makeQuery = () => applyExperienceQuery(
        supabase.from('experiences').select(EXPERIENCE_COLUMNS),
        { city, category, maxBudget, limit },
      )
      if (!limit) return fetchAllPages(makeQuery)
      const { data, error } = await makeQuery()
      if (error) throw error
      return [...(data || [])].sort((a, b) => rankScore(b) - rankScore(a))
    },
    staleTime: 1000 * 60 * 5, // cache experiences for 5 min
    placeholderData: keepPreviousData, // keep old results visible while new city/filter loads
  })

  // Score experiences client-side using cached user prefs
  const { quizAnswers = null, savedIds = [] } = userData || {}

  const scored = (experiencesQuery.data || []).map(exp => ({
    ...exp,
    _score:   scoreExperience(exp, quizAnswers, savedIds),
    _isSaved: savedIds.includes(exp.id),
  }))

  scored.sort((a, b) => b._score - a._score)

  return {
    ...experiencesQuery,
    data: scored,
  }
}

/**
 * Puts reviewer names on reviews as `r.profiles` (the shape ExperiencePage reads).
 * Names come from the review_authors view (first/last name + photo only): the
 * profiles table itself is private (migration 035).
 */
export function attachReviewAuthors(reviews, authors) {
  const byId = new Map((authors || []).map(a => [a.id, a]))
  return (reviews || []).map(r => {
    const a = byId.get(r.user_id)
    return { ...r, profiles: a ? { first_name: a.first_name, last_name: a.last_name, avatar_url: a.avatar_url } : null }
  })
}

export function useExperience(id) {
  return useQuery({
    queryKey: ['experience', id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('experiences')
        .select(`
          *,
          guides ( * ),
          reviews ( * ),
          experience_menus ( price_min, price_max )
        `)
        .eq('id', id)
        .maybeSingle() // unknown id → null ("not found"), not a 406 + retries
      if (error) throw error
      if (!data?.reviews?.length) return data

      const userIds = [...new Set(data.reviews.map(r => r.user_id).filter(Boolean))]
      // Names are nice-to-have: if this lookup fails, reviews still show, unnamed
      const { data: authors } = await supabase
        .from('review_authors')
        .select('id, first_name, last_name, avatar_url')
        .in('id', userIds)
      return { ...data, reviews: attachReviewAuthors(data.reviews, authors) }
    },
    enabled: !!id,
    staleTime: 1000 * 60 * 10,
  })
}
