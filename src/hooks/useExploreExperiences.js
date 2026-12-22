import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { HOME_CITY } from '../lib/cityConfig'

const EXPLORE_COLUMNS = 'id,title,category,lat,lng,image_url,google_place_id,vibe_tags,vibe_summary,google_rating,google_review_count,rating,price_tier'

/** Every active KC listing that has coordinates — only the columns the 3D map needs. */
export async function fetchExploreExperiences(client = supabase) {
  const { data, error } = await client
    .from('experiences')
    .select(EXPLORE_COLUMNS)
    .eq('is_active', true)
    .eq('city', HOME_CITY)
    .not('lat', 'is', null)
    .not('lng', 'is', null)
    .range(0, 2999)
  if (error) throw error
  return data ?? []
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
