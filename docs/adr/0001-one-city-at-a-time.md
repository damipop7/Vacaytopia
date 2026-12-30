# 0001: One city at a time, and no city in the brand

**Status:** Accepted (December 2026, PRs #60, #61, #104)

## Context
Vtopia launched for the 2026 World Cup with several cities. It was spread thin: many listings had no photos, prices or good data. Kansas City had the most and best data.

## Decision
- **Serve one city, Kansas City, until it's excellent.** Then add cities one at a time.
- **`src/lib/cityConfig.js` is the only place a city is named in logic** (`HOME_CITY`, `isCityActive()`).
- **Listings in other cities stay in the database with `is_active = false`.** They are hidden, never deleted, so a city can come back.
- **The brand never names a city.** That covers the logo, the tagline ("Explore like a local"), titles, the manifest, the link preview and legal text. Where Vtopia is live is stated as availability: "Now in Kansas City".

## Consequences
- **Tests enforce it:**
  - `kcOnly.test.js` fails if a former city appears in `src/`, the sitemap or the edge functions.
  - `brandLogo.test.jsx` checks the brand.
- **Adding a city is a data job** (run the Places pipeline, then add it to the city config), not a rebrand.
