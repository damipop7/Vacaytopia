import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { HOME_CITY } from '../lib/cityConfig'

const FEED_COLUMNS = [
  'id', 'title', 'category', 'city', 'image_url', 'google_place_id', 'vibe_tags', 'vibe_summary', 'description',
  'rating', 'google_rating', 'google_review_count', 'price_per_person', 'price_tier', 'hours', 'lat', 'lng',
].join(',')

/**
 * Active KC listings. Cards with no (or a dead) photo get a designed
 * atmosphere background instead, so every listing can appear.
 */
export async function fetchFeedPool(client = supabase) {
  const { data, error } = await client
    .from('experiences')
    .select(FEED_COLUMNS)
    .eq('is_active', true)
    .eq('city', HOME_CITY)
    .range(0, 1999)
  if (error) throw error
  return data ?? []
}

export function useFeedPool() {
  return useQuery({ queryKey: ['feed-pool'], queryFn: () => fetchFeedPool(), staleTime: 1000 * 60 * 10 })
}
