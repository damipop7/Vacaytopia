/**
 * Vibe tags — Vtopia's controlled vocabulary for what a KC spot is *like*
 * (#free, #drinks, #date-night…). Derived by scripts/tagExperiences.ts from
 * Google Places reviews + attributes and the listing's own data, then stored in
 * `experiences.vibe_tags` (migration 032), most defining tag first.
 *
 * A fixed vocabulary (not free text) keeps tags consistent across 1,300+
 * listings so they work as filters and as recommendation signals.
 * Shared by the tagging script, the AI prompt/schema, and the UI.
 */

export type VibeTagGroup = 'price' | 'drinks' | 'food' | 'vibe' | 'practical' | 'activity'

export interface VibeTag {
  slug: string
  label: string
  group: VibeTagGroup
  /** One-line meaning, given to the AI so it applies tags consistently */
  meaning: string
}

export const VIBE_TAGS: readonly VibeTag[] = [
  // Price
  { slug: 'free',        label: 'Free',        group: 'price', meaning: 'No admission or purchase needed to enjoy it' },
  { slug: 'cheap-eats',  label: 'Cheap eats',  group: 'price', meaning: 'Good food for little money' },
  { slug: 'splurge',     label: 'Splurge',     group: 'price', meaning: 'Pricey, special-occasion level' },

  // Drinks
  { slug: 'drinks',      label: 'Drinks',      group: 'drinks', meaning: 'A good place to go for drinks (alcoholic)' },
  { slug: 'cocktails',   label: 'Cocktails',   group: 'drinks', meaning: 'Known for its cocktails' },
  { slug: 'craft-beer',  label: 'Craft beer',  group: 'drinks', meaning: 'Brewery or strong craft beer list' },
  { slug: 'wine',        label: 'Wine',        group: 'drinks', meaning: 'Winery or a notable wine list' },
  { slug: 'coffee',      label: 'Coffee',      group: 'drinks', meaning: 'Coffee shop or known for coffee' },

  // Food
  { slug: 'bbq',                 label: 'BBQ',                 group: 'food', meaning: 'Kansas City barbecue' },
  { slug: 'brunch',              label: 'Brunch',              group: 'food', meaning: 'A go-to brunch spot' },
  { slug: 'late-night-eats',     label: 'Late-night eats',     group: 'food', meaning: 'Food available late at night' },
  { slug: 'vegetarian-friendly', label: 'Vegetarian-friendly', group: 'food', meaning: 'Good vegetarian/vegan options' },
  { slug: 'sweet-treats',        label: 'Sweet treats',        group: 'food', meaning: 'Desserts, ice cream, bakery' },
  { slug: 'quick-bite',          label: 'Quick bite',          group: 'food', meaning: 'Fast, casual, in and out' },

  // Vibe
  { slug: 'date-night',      label: 'Date night',      group: 'vibe', meaning: 'Romantic or great for a date' },
  { slug: 'group-friendly',  label: 'Group-friendly',  group: 'vibe', meaning: 'Works well for groups and parties' },
  { slug: 'family-friendly', label: 'Family-friendly', group: 'vibe', meaning: 'Good with kids' },
  { slug: 'chill',           label: 'Chill',           group: 'vibe', meaning: 'Relaxed, low-key atmosphere' },
  { slug: 'lively',          label: 'Lively',          group: 'vibe', meaning: 'Energetic, buzzing, loud in a good way' },
  { slug: 'hidden-gem',      label: 'Hidden gem',      group: 'vibe', meaning: 'Under-the-radar, people are surprised to find it' },
  { slug: 'local-favorite',  label: 'Local favorite',  group: 'vibe', meaning: 'Loved by locals, a neighborhood staple' },
  { slug: 'kc-classic',      label: 'KC classic',      group: 'vibe', meaning: 'An iconic, must-do Kansas City institution' },
  { slug: 'instagrammable',  label: 'Instagrammable',  group: 'vibe', meaning: 'Photogenic decor, food or setting' },
  { slug: 'views',           label: 'Views',           group: 'vibe', meaning: 'Notable skyline or scenic views' },
  { slug: 'rooftop',         label: 'Rooftop',         group: 'vibe', meaning: 'Has a rooftop space' },
  { slug: 'outdoor-seating', label: 'Outdoor seating', group: 'vibe', meaning: 'Patio or outdoor seating' },
  { slug: 'live-music',      label: 'Live music',      group: 'vibe', meaning: 'Regular live music or performances' },
  { slug: 'dancing',         label: 'Dancing',         group: 'vibe', meaning: 'A place to dance' },
  { slug: 'game-day',        label: 'Game day',        group: 'vibe', meaning: 'Great for watching sports' },

  // Practical
  { slug: 'walk-in',      label: 'Walk-in',      group: 'practical', meaning: 'No reservation needed' },
  { slug: 'reservations', label: 'Reservations', group: 'practical', meaning: 'Takes or needs reservations' },
  { slug: 'dog-friendly', label: 'Dog-friendly', group: 'practical', meaning: 'Dogs welcome' },
  { slug: 'accessible',   label: 'Accessible',   group: 'practical', meaning: 'Wheelchair-accessible entrance' },
  { slug: 'open-late',    label: 'Open late',    group: 'practical', meaning: 'Open until 11pm or later' },
  { slug: 'takeout',      label: 'Takeout',      group: 'practical', meaning: 'Offers takeout' },

  // Activity
  { slug: 'outdoors',    label: 'Outdoors',    group: 'activity', meaning: 'An outdoor activity or place' },
  { slug: 'rainy-day',   label: 'Rainy day',   group: 'activity', meaning: 'A good indoor pick for bad weather' },
  { slug: 'history',     label: 'History',     group: 'activity', meaning: 'Historic site or history-focused' },
  { slug: 'art',         label: 'Art',         group: 'activity', meaning: 'Art, galleries, murals' },
  { slug: 'hands-on',    label: 'Hands-on',    group: 'activity', meaning: 'Interactive, you do something (games, classes)' },
  { slug: 'scenic-walk', label: 'Scenic walk', group: 'activity', meaning: 'Nice place to stroll or hike' },
] as const

export const VIBE_TAG_SLUGS = VIBE_TAGS.map(t => t.slug) as [string, ...string[]]

const BY_SLUG = new Map(VIBE_TAGS.map(t => [t.slug, t]))

export function isVibeTag(slug: unknown): slug is string {
  return typeof slug === 'string' && BY_SLUG.has(slug)
}

export function vibeTagLabel(slug: string): string {
  return BY_SLUG.get(slug)?.label ?? slug
}

/** "#date-night" — how tags are shown in the UI */
export function vibeTagHashtag(slug: string): string {
  return `#${slug}`
}

/** Keep only known tags, lowercase/trim, drop duplicates; preserves order. */
export function normalizeVibeTags(tags: unknown): string[] {
  if (!Array.isArray(tags)) return []
  const out: string[] = []
  for (const raw of tags) {
    if (typeof raw !== 'string') continue
    const slug = raw.trim().toLowerCase().replace(/^#/, '')
    if (isVibeTag(slug) && !out.includes(slug)) out.push(slug)
  }
  return out
}

/** The first `n` tags (stored order = most defining first). */
export function topVibeTags(tags: unknown, n = 3): string[] {
  return normalizeVibeTags(tags).slice(0, n)
}

/** True when an experience carries every selected tag (AND filter). */
export function hasAllVibeTags(experience: { vibe_tags?: unknown } | null | undefined, selected: string[]): boolean {
  if (!selected.length) return true
  const tags = normalizeVibeTags(experience?.vibe_tags)
  return selected.every(s => tags.includes(s))
}

/** Most common tags across a list of experiences, for a filter chip row. */
export function popularVibeTags(experiences: Array<{ vibe_tags?: unknown }>, n = 12): string[] {
  const counts = new Map<string, number>()
  for (const e of experiences) {
    for (const t of normalizeVibeTags(e?.vibe_tags)) counts.set(t, (counts.get(t) ?? 0) + 1)
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, n)
    .map(([slug]) => slug)
}
