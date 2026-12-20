// Vtopia serves Kansas City only. Keep in sync with the edge function copy in
// supabase/functions/generate-itinerary/index.ts.
export const CITY_LABELS = {
  'kansas-city': 'Kansas City',
}

// Display label for a stored city key. Falls back to the raw value so trips
// saved before Vtopia went KC-only still render a readable name.
export function cityLabel(key) {
  return CITY_LABELS[key] || key || ''
}

export const BUDGET_LABELS = {
  budget:  '$100-200/day',
  mid:     '$200-350/day',
  premium: '$350-500/day',
}
