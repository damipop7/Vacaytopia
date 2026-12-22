import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { HOME_CITY } from '../lib/cityConfig'

const EXPLORE_COLUMNS = 'id,title,category,lat,lng,image_url,vibe_tags,vibe_summary,google_rating,google_review_count,rating,price_tier'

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

export function useExploreExperiences() {
  return useQuery({
    queryKey: ['explore-experiences'],
    queryFn: () => fetchExploreExperiences(),
    staleTime: 1000 * 60 * 10,
  })
}
