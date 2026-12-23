// Copy of the search vocabulary for Deno edge functions, which can't import
// from src/. Source of truth: src/lib/vibeTags.ts (VIBE_TAGS) and
// src/lib/nlSearch.ts (NL_CATEGORIES). src/tests/nl-search.test.js fails if
// this copy drifts from them.

export const SEARCH_CATEGORIES = [
  "Food & Drink", "Outdoors", "Nightlife", "Sports", "Arts & Culture", "Wellness",
] as const;

/** [slug, meaning] — the meaning is what the model sees. */
export const SEARCH_VIBE_TAGS: ReadonlyArray<readonly [string, string]> = [
  ["free", "No admission or purchase needed to enjoy it"],
  ["cheap-eats", "Good food for little money"],
  ["splurge", "Pricey, special-occasion level"],
  ["drinks", "A good place to go for drinks (alcoholic)"],
  ["cocktails", "Known for its cocktails"],
  ["craft-beer", "Brewery or strong craft beer list"],
  ["wine", "Winery or a notable wine list"],
  ["coffee", "Coffee shop or known for coffee"],
  ["bbq", "Kansas City barbecue"],
  ["brunch", "A go-to brunch spot"],
  ["late-night-eats", "Food available late at night"],
  ["vegetarian-friendly", "Good vegetarian/vegan options"],
  ["sweet-treats", "Desserts, ice cream, bakery"],
  ["quick-bite", "Fast, casual, in and out"],
  ["date-night", "Romantic or great for a date"],
  ["group-friendly", "Works well for groups and parties"],
  ["family-friendly", "Good with kids"],
  ["chill", "Relaxed, low-key atmosphere"],
  ["lively", "Energetic, buzzing, loud in a good way"],
  ["hidden-gem", "Under-the-radar, people are surprised to find it"],
  ["local-favorite", "Loved by locals, a neighborhood staple"],
  ["kc-classic", "An iconic, must-do Kansas City institution"],
  ["instagrammable", "Photogenic decor, food or setting"],
  ["views", "Notable skyline or scenic views"],
  ["rooftop", "Has a rooftop space"],
  ["outdoor-seating", "Patio or outdoor seating"],
  ["live-music", "Regular live music or performances"],
  ["dancing", "A place to dance"],
  ["game-day", "Great for watching sports"],
  ["walk-in", "No reservation needed"],
  ["reservations", "Takes or needs reservations"],
  ["dog-friendly", "Dogs welcome"],
  ["accessible", "Wheelchair-accessible entrance"],
  ["open-late", "Open until 11pm or later"],
  ["takeout", "Offers takeout"],
  ["outdoors", "An outdoor activity or place"],
  ["rainy-day", "A good indoor pick for bad weather"],
  ["history", "Historic site or history-focused"],
  ["art", "Art, galleries, murals"],
  ["hands-on", "Interactive, you do something (games, classes)"],
  ["scenic-walk", "Nice place to stroll or hike"],
];
