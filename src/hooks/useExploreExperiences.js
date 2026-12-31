import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { HOME_CITY } from '../lib/cityConfig'
import { fetchAllPages } from './useRecommendations'

// Price fields (type, tags, Google level, price, menu range) and hours are here
// for the map's price and "open now" filters (priceInfo / isOpenNow).
export const EXPLORE_COLUMNS = 'id,title,category,lat,lng,image_url,google_place_id,vibe_tags,vibe_summary,google_rating,google_review_count,rating,price_tier,'
  + 'experience_type,tags,google_price_level,price_per_person,hours,experience_menus(price_min,price_max)'

/** Every active KC listing that has coordinates — only the columns the 3D map needs. */
// Paged: PostgREST returns at most 1,000 rows per request, and KC has more
// listings than that (a single .range(0, 2999) silently stopped at 1,000).
export async function fetchExploreExperiences(client = supabase) {
  return fetchAllPages(() => client
    .from('experiences')
    .select(EXPLORE_COLUMNS)
    .eq('is_active', true)
    .eq('city', HOME_CITY)
    .not('lat', 'is', null)
    .not('lng', 'is', null)
    .order('id'))
}

export const EXPLORE_QUERY_KEY = ['explore-experiences']
const STALE_MS = 1000 * 60 * 10

/**
 * Start downloading the 3D map code and its listings before navigating, e.g.
 * while the home globe is still flying in, so /explore is ready on arrival.
 */
export function prefetchExplore(queryClient) {
  import('../components/explore/CityExplorer3D').catch(() => {})
  queryClient?.prefetchQuery({ queryKey: EXPLORE_QUERY_KEY, queryFn: () => fetchExploreExperiences(), staleTime: STALE_MS })
}

export function useExploreExperiences() {
  return useQuery({
    queryKey: EXPLORE_QUERY_KEY,
    queryFn: () => fetchExploreExperiences(),
    staleTime: STALE_MS,
  })
}
