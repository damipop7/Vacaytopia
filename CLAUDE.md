# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Task tracker

`TODO.md` (repo root) is the single list of bugs, security, features, workflows and research. Each PR updates it: move the line to **Done** with the PR number, or add what it found.

## Commands

```bash
npm run dev          # dev server at http://localhost:5173
npm run build        # production build (Vite 8 / rolldown)
npm run lint         # ESLint — must stay at 0 errors
npm test             # Vitest unit tests (jsdom, ~120 tests)
npm run test:watch   # Vitest in watch mode
npm run test:live    # live API tests against real Supabase (needs VITE_TEST_USER_JWT)
npm run test:e2e     # Playwright end-to-end
```

Run a single test file: `npx vitest run src/tests/highlights.test.js`

## Architecture

**Stack:** React 19 · React Router 7 · Vite 8 · Tailwind CSS · Supabase (PostgreSQL + Auth + Edge Functions) · Stripe · Claude Haiku · Leaflet

**State management:**
- `src/store/authStore.js` — Zustand store, single source of truth for `user`, `profile`, `loading`. `init()` is called once in `App.jsx` and sets up the Supabase auth listener; always returns a cleanup fn to prevent HMR double-listener leaks.
- React Query (`@tanstack/react-query`) for all server data. `queryClient` is created in `App.jsx` with 5-min stale time and no refetch on window focus.

**Data flow for recommendations:**
1. `useRecommendations()` in `src/hooks/useRecommendations.js` fetches experiences from Supabase and the user's `quiz_results` + `wishlists` in parallel. Queries are ordered (Google rating, then id) by `applyExperienceQuery()`. With no `limit` (Browse) it fetches **every** active listing via `fetchAllPages()` — KC has ~1,300, over PostgREST's 1,000-rows-per-request cap, so never use a single unpaged query for "all". BrowsePage then draws `BROWSE_PAGE_SIZE` (24) cards per "Show more".
2. `scoreExperience()` (same file) runs client-side scoring — category match (35pt), budget fit (25pt), city match (20pt), travel style (10pt), rating (5pt), saved bonus (5pt).
3. BrowsePage re-sorts/filters scored results in-component for search, "open now", and sort mode.

**Routing:** All routes in `App.jsx`. The World Cup 2026 pages were removed after the tournament; `/world-cup/*` redirects to `/kansas-city`. Protected routes use `<ProtectedRoute>` (redirects to `/auth`). Admin routes use `<AdminRoute>` (checks `profiles.role = 'admin'`). Roles: only admins can change `profiles.role` (trigger `protect_profile_role`, migration 034 — the own-row UPDATE policy used to let anyone make themselves admin). Admin → Users uses `updateUserRole()` / `deleteUser()` from `src/lib/adminUsers.js`, which report failures; RLS-filtered updates return no error, so never assume an update saved without checking the returned rows. All 30+ page components are `React.lazy()`-loaded.

**Supabase edge functions** live in `supabase/functions/` (Deno runtime):
- `generate-itinerary` — calls Claude Haiku; requires user JWT (not anon key)
- `create-payment-intent` — Stripe; verifies booking ownership before creating intent
- `stripe-webhook` — validates amount before confirming payment
- `review-submission` — admin-only; updates `operator_submissions` and emails operator via Resend
- `personalize-experience` — Claude blurb for the Experience detail page
- **AI cost caps:** every function that calls Claude runs `takeAiCall()` (`_shared/aiLimits.ts`, migration 039) before the API call: per-visitor limit per window + daily site-wide ceiling, defaults in `DEFAULT_LIMITS`, overridable with secrets like `AI_EXPERIENCE_CHAT_DAILY_CAP`. Visitors are an HMAC of IP/user id (never stored raw, deleted after 2 days). `src/tests/aiLimits.test.js` fails if a Claude-calling function lacks a limit.

**Database migrations** are in `supabase/migrations/` (numbered `001_`…). Apply via Supabase Dashboard → SQL Editor or `supabase db push`.

**Data pipeline scripts** in `scripts/` (TypeScript, run with `npx tsx scripts/<name>.ts`):
- `discoverExperiences.ts` — Google Places API → inserts new KC experiences (84 search queries)
- `enrichExperiences.ts` — fills in hours, phone, website from Places API
- ~~`fetchPlacePhotos.ts`~~ removed: it stored Google's expiring `photoUri` in `image_url` (494 of 510 went dead). Listing photos now come from the `place-photo` edge function — see **Photos** below.
- `validateLinks.ts` — HEAD-checks all external URLs, updates `link_status`
- `tagExperiences.ts` — vibe tags + sentiment from Google reviews/attributes (free `--ai export` / `--import` path)
- `listenBuzz.ts` — free social listening: reads KC food/lifestyle RSS feeds, reports which listings are mentioned and which recurring names Vtopia lacks; `--list-out` feeds the next step
- `discoverExperiences.ts --list <json> [--dry-run]` — add specific named places; only inserts a name match that is open, has 10+ reviews and is within 60 km of KC (`src/lib/placeMatch.ts`)
- `fetchMenus.ts` — **free** menus from each restaurant's own website into `experience_menus` (migration 038): schema.org data or menu text → items + prices; otherwise links to menu photos/PDFs (never copied). Respects robots.txt, 1 s per site, skips Yelp/DoorDash/social. Dry run by default; `--write` saves. Photo/PDF-only menus: `--export` → read `.menus/batch-NNN.json` in a Claude Code session → `.menus/result-NNN.json` → `--import <file> --write`. Parsing is in `src/lib/menuParse.ts` (tests: `menuParse.test.js`); the listing page shows it via `MenuSection`.
- `fetchPlacePhotos.ts --ids a,b` — photos for specific rows only (without it, it processes every photo-less listing)

Buzz → listings flow: `listenBuzz.ts --list-out f.json` → edit categories by hand → `discoverExperiences.ts --list f.json --dry-run` → without `--dry-run` → `fetchPlacePhotos.ts --ids` → `tagExperiences.ts --ids … --ai export --write` → `--import`.

## Key conventions

**The name is Vtopia** — always a capital V in copy, logo, emails, videos and posts: it's *utopia* with a **V for vacation**. Said "vee-TOH-pee-uh". Only domains, handles and code ids are lowercase (`vtopia.world`, `@vtopiaexperiences`). `src/tests/brandLogo.test.jsx` fails on lowercase "vtopia" in `src/` text. Logo: D4a dotted-v route (compass → suitcase → palm), files and generator in `scripts/brandAssets.mjs`; UI sizes use the plain route (`src/components/ui/LogoMark.jsx`). **No city names in the brand** (logo, tagline "Explore like a local", app/page titles, manifest, link preview, legal/official text): more cities are planned. Say where it's live as availability ("Now in Kansas City"); city pages and listings name the city as normal.

**Profiles are private** (migration 035): a user reads only their own `profiles` row, admins read all. Never embed `profiles(...)` outside the admin dashboard — public reviewer names come from the `review_authors` view (first/last name + avatar, review authors only) via `attachReviewAuthors()`. `src/tests/profilesPrivacy.test.js` enforces this.

**Ratings:** `rating`/`review_count` are Vtopia's own (0 until Vtopia has reviews); the real public rating is `google_rating`/`google_review_count`. Rank and display with `displayRating()` (`src/lib/rating.js`), never invent values — the old `sync-osm-places` function did and was removed (migration 037 cleared its numbers; `src/tests/honestRatings.test.jsx`).

**Prices:** `price_per_person = 0` means *unknown*, not free. Always label prices with `priceInfo()` (`src/lib/price.js`): "Free" only for `outdoor_free`/`cultural_free` (or a `free` tag), else the menu range (`experience_menus`, embedded via `EXPERIENCE_COLUMNS`), else tier (`price_tier` → `google_price_level` → real price), else nothing. `src/tests/honestPrices.test.jsx` guards it.

**City gating:** Vtopia serves Kansas City only. `HOME_CITY` / `HOME_CITY_SLUG` / `isCityActive()` in `src/lib/cityConfig.js` are the single source of truth — never hardcode city names in conditionals. Non-KC listings stay in the DB but are `is_active = false` (migration 031); `src/tests/kcOnly.test.js` fails if a former city name reappears in `src/`, the sitemap, or edge functions.

**Build chunks:** `vite.config.js` uses rolldown `codeSplitting.groups` **with priorities** (React 50 › Supabase/Query/Sentry 40 › Stripe/maplibre/Leaflet 20 › globe 10). Each group also pulls in its dependencies, so without priorities React landed in vendor-globe and every page preloaded the 3D globe + Leaflet (708 KB gz initial; now ~166 KB). `prop-types` must stay in vendor-react or the globe imports vendor-stripe, which injects js.stripe.com. Only `BookingPage` may import Stripe — don't add libraries that depend on it (e.g. `@formspree/react`; use `submitFormspree()` in `src/lib/formspree.js`). `src/tests/chunks.test.js` runs a real build and enforces all of this plus a 250 KB initial budget.

**Home globe** mounts via `useIdleMount()` (after first paint/idle; on Data Saver only on click) and uses a 2048×1024 WebP texture.

**Tailwind tokens:** `bg-blue-brand` (`#034694`), `bg-blue-tint`, `bg-gold-brand` (`#F5A623`), `bg-gold-tint`, `rounded-card`, `rounded-pill` — defined in `tailwind.config.js`. Use these instead of arbitrary values.

**CSS variables:** `var(--bg)` for page background (defined in `src/styles/index.css`).

## Auth and onboarding flow

`OnboardingQuiz` (popup on `HomePage`) stores persona in `localStorage` under `vtopia_persona` and a shown flag in `sessionStorage` under `vtopia_onboarding_shown`. It does **not** write to Supabase.

Full interest questionnaire (`/interests` → `InterestsPage`) saves to the `quiz_results` table in Supabase and is what powers recommendations.

New user routing:
- Email signup → `AuthPage`. "Confirm email" is on in Supabase, so `signUp()` returns no session: the page shows "Check your inbox" (with resend) — never navigate to `/interests` then, it's protected and bounces back to `/auth`. The emailed link goes to `/auth/callback` (`emailRedirectTo`). An already-registered email gets the same inbox screen on purpose (no account-existence leak). If a session does come back, sets the flag below and navigates to `/interests`. `signupOutcome()` in `src/lib/authFlow.js` decides which.
- `AuthCallback` → if `isFreshAccount()` (created or email-confirmed < 3 min ago: new Google account or a just-clicked confirmation link), same flag + redirect to `/interests`. A link error (expired/used, `authLinkError()`) or no session within 10 s shows "Sign-in link problem" + Go to sign in, never an endless spinner.
- Existing user → redirects to `location.state.from` or `/browse`

`ONBOARD_INTERESTS_KEY = 'vtopia_onboarding_interests'` is the sessionStorage key that prevents `AuthPage`'s `useEffect` from redirecting away mid-onboarding.

## Photos

Google listing photos are served by the `place-photo` edge function (`supabase/functions/place-photo`, core in `_shared/placePhoto.ts`): `<img src={experiencePhoto(exp)}>` (`src/lib/photos.js`) → 302 to a fresh Google link, or 404 so the page shows its fallback. Never store a Google `photoUri` — it expires. The function caches links in `place_photo_cache` (re-verified with a free HEAD before reuse) and reserves every paid Google call against a daily cap (`take_photo_budget`, `PHOTO_DAILY_CAP`, default 300). Non-Google `image_url`s (stock/own) are used as stored. Deploy: `supabase functions deploy place-photo --no-verify-jwt` (it's an image URL, so no auth header) with secret `GOOGLE_PLACES_API_KEY`.

## Map

`BrowseMap` uses Leaflet via `react-leaflet`. Experiences with `lat`/`lng` columns (added in migration 023) get precise pins; others fall back to a deterministic jitter around `CITY_CENTERS`. The map is lazy-loaded. `TripMap` (in trip dashboard) follows the same pattern.

## Testing

Unit tests use Vitest + jsdom + `@testing-library/react`. Setup file is `src/tests/setup.js` (just imports `@testing-library/jest-dom`). Live tests in `src/tests/live/` hit real Supabase — require `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and optionally `VITE_TEST_USER_JWT`. Skip JWT-gated tests gracefully when the env var is absent.
