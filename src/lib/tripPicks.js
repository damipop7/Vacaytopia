import { rankScore, FEATURED_MIN_REVIEWS } from "./rating";
import { EXPERIENCE_COLUMNS } from "../hooks/useRecommendations";

// Listing tags that suggest each itinerary interest
const INTEREST_TAG_MAP = {
  food:      ["cuisine:american", "cuisine:burger", "cuisine:chicken", "cuisine:coffee_shop",
               "cuisine:ethiopian", "cuisine:irish", "cuisine:italian", "cuisine:mexican",
               "cuisine:sandwich", "cuisine:coffee_shop;pastry"],
  outdoors:  ["leisure:park", "leisure:disc_golf_course", "leisure:golf_course", "tourism:attraction"],
  nightlife: ["cuisine:irish"],
  arts:      ["tourism:museum", "tourism:attraction"],
  sports:    ["leisure:sports_centre", "sport:taekwondo", "sport:weightlifting;crossfit",
               "leisure:disc_golf_course", "leisure:golf_course", "leisure:amusement_arcade"],
  wellness:  ["leisure:sports_centre", "sport:taekwondo", "sport:weightlifting;crossfit"],
  shopping:  ["tourism:attraction"],
  music:     ["tourism:attraction"],
};

const SHOWN = 6;

/**
 * Top places in the trip's city, matched to its interests when enough match.
 * Full columns (rating, price tier, menu range, photo) so cards show real data;
 * ranked by the review-weighted rating, places with few reviews left out.
 */
export async function fetchTripPicks(client, cityName, interests = []) {
  const base = () => client.from("experiences").select(EXPERIENCE_COLUMNS)
    .eq("city", cityName).eq("is_active", true)
    .gte("google_review_count", FEATURED_MIN_REVIEWS)
    .order("google_rating", { ascending: false, nullsFirst: false }).limit(60);
  const rank = rows => [...(rows || [])].sort((a, b) => rankScore(b) - rankScore(a)).slice(0, SHOWN);
  const tags = interests.flatMap(i => INTEREST_TAG_MAP[i] || []);
  if (tags.length) {
    const { data, error } = await base().overlaps("tags", tags);
    if (!error && data && data.length >= 3) return rank(data);
  }
  const { data } = await base();
  return rank(data);
}
