/**
 * City configuration — single source of truth for city gating.
 *
 * Vtopia is a Kansas City product. KC is the only city the app serves:
 * every city list, map, quiz, weather lookup and /browse/:city route reads
 * from here. Listings for other cities stay in the database but are marked
 * inactive (migration 031), so they never reach the front end.
 *
 * Never hardcode a city name in a conditional — compare against HOME_CITY
 * or call isCityActive().
 */

export const HOME_CITY      = 'Kansas City'
export const HOME_CITY_SLUG = 'kansas-city'

// Kept as an array so callers that iterate cities keep working.
export const ACTIVE_CITIES = [HOME_CITY]

export const SINGLE_CITY_MODE = true

export function isCityActive(cityName) {
  if (!cityName) return false
  const normalized = String(cityName).trim().toLowerCase()
  return normalized === HOME_CITY.toLowerCase() || normalized === HOME_CITY_SLUG
}
