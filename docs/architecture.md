# Architecture

Vtopia is a single-page React app served by Vercel. It talks to one Supabase project, which provides the Postgres database, sign-in, row-level security and edge functions. All AI, payment and email calls run in edge functions, so no secret key ever reaches the browser.

## System overview

```mermaid
flowchart LR
  V[Visitor's browser<br/>React SPA] -->|static files| VC[Vercel CDN]
  V -->|anon key + JWT<br/>row-level security| DB[(Supabase Postgres)]
  V -->|sign-in| AUTH[Supabase Auth<br/>email + Google]
  V -->|calls| EF[Supabase Edge Functions]
  V -->|map tiles| OFM[OpenFreeMap]
  V -->|card form| STJS[Stripe.js]
  EF -->|Claude Haiku| ANT[Anthropic API]
  EF -->|payments| ST[Stripe]
  ST -->|webhook| EF
  EF -->|email| RS[Resend]
  EF -->|photos| GP[Google Places]
  EF --> DB
  SCR[Data scripts<br/>run by hand] -->|service role| DB
  SCR --> GP
  V -->|errors| SEN[Sentry]
  GH[GitHub Actions<br/>daily heartbeat] --> DB
```

## Front end

| Concern | How |
|---|---|
| Framework | React 19, React Router 7, Vite 8 (rolldown) |
| Styling | Tailwind with brand tokens (`bg-blue-brand`, `bg-gold-brand`, `rounded-card` and others) |
| Server data | React Query: 5-minute stale time, no refetch on focus |
| Auth state | Zustand `authStore`: `user`, `profile`, `loading` |
| Routing | All routes are in `App.jsx`, and every page is `React.lazy()` |
| Maps | Leaflet for Browse and trips; MapLibre and OpenFreeMap for the 3D map (light and dark styles) |
| Home globe | Mounted only after the first paint or when the browser is idle |
| Errors | Sentry, only when `VITE_SENTRY_DSN` is set |

### Bundle budget

`vite.config.js` splits vendor code into groups with priorities:
- React: 50
- Supabase, React Query and Sentry: 40
- Stripe, MapLibre and Leaflet: 20
- globe: 10

The first page load is about 166 KB gzipped, and `chunks.test.js` fails the build above 250 KB. Only `BookingPage` may import Stripe.

## Main flows

### Recommendations (Browse, For You)

1. `useRecommendations()` loads every active listing, about 1,300. It pages through `fetchAllPages()` because PostgREST returns at most 1,000 rows per request. It also loads the user's quiz results and saved places.
2. `scoreExperience()` scores each listing in the browser:

   | Factor | Points |
   |---|---|
   | Category | 35 |
   | Budget | 25 |
   | City | 20 |
   | Travel style | 10 |
   | Rating | 5 |
   | Saved bonus | 5 |

   Rankings use a review-weighted Google rating (`rankScore`).
3. Browse searches, filters (price level, rating, neighborhood, vibe, open now) and sorts with `src/lib/experienceFilters.js`. Unknown prices and ratings always sort last.
4. **AI search** (`nl-search`) turns a sentence into filters only. The browser then runs the database query itself, under row-level security.
5. **The browse state** (search, filters, sort, scroll position) is saved in `sessionStorage`. It lasts 6 hours, stays in that tab only, and lets the Back button restore everything.

### Listing page

- **Photos:** `experiencePhoto()` → `place-photo` → a 302 redirect to a fresh Google photo link. See [ADR 0003](adr/0003-google-photos-through-a-proxy.md).
- **Prices:** `priceInfo()`. **Ratings:** `displayRating()`. See [ADR 0002](adr/0002-honest-prices-and-ratings.md).
- **Menus** come from `experience_menus`, filled by `scripts/fetchMenus.ts` from each restaurant's own website.
- **AI text:** `personalize-experience` writes the "About" blurb, and `experience-chat` runs the concierge.

### AI itinerary

`ItineraryQuiz` → `generate-itinerary`. Sign-in is required and each user can make 8 per hour. Claude streams the plan back, and each stop gets a "next step" button and the travel time to the next stop. Results are cached for the session so going back doesn't create a new plan.

### Group trips

Tables `trips`, `trip_members`, `trip_experiences` and `trip_experience_votes` (migration 015). People join with a share token. The trip dashboard offers a list, calendar and map, and stops can be dragged to reorder.

### Bookings

`BookingPage` → `create-payment-intent` checks that the booking belongs to the caller → Stripe Elements takes the card → `stripe-webhook` checks the signature and the amount, then confirms the booking and sends an email through Resend.

### Partners

These are reviewed in `/admin`:
- **List your experience** → `operator_submissions`. Approval emails the operator (`review-submission`).
- **Claim a listing** → `experience_claims`.
- **Become a guide** → `guide_applications`.

Admins can also send monthly operator reports (`operator-report`) and ad contracts (`generate-ad-contract` and `send-ad-contract`).

## Data pipeline

Scripts in `scripts/` are run by hand, with the service-role key, on the owner's machine:

| Script | What it does |
|---|---|
| `discoverExperiences.ts` | finds new places with the Google Places API |
| `enrichExperiences.ts` | adds hours, phone, website and cuisine |
| `tagExperiences.ts` | vibe tags and sentiment from reviews (stores only the tags) |
| `validateLinks.ts` | checks every outbound link |
| `fetchMenus.ts` | free menus from venue websites |
| `listenBuzz.ts` | reads local food and lifestyle RSS feeds |

The order to run them in for new places is in [CLAUDE.md](../CLAUDE.md#data-pipeline-scripts-in-scripts).

## Where things run

| Piece | Host | Deploys |
|---|---|---|
| Website | Vercel | automatically on every merge to `main` |
| Database and auth | Supabase (US East) | migrations are pasted into the SQL Editor by hand |
| Edge functions | Supabase | `supabase functions deploy <name>`, run by hand |
| Heartbeat | GitHub Actions | daily (`keep-supabase-alive.yml`) |

Details: [operations/deployment.md](operations/deployment.md).
