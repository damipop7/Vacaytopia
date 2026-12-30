# Changelog

All notable changes to Vtopia, newest first. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Vtopia ships continuously from `main`, so entries are grouped by month and link to their pull request (`#123`) instead of version numbers.

> **Stack:** React 19 · React Router 7 · Vite 8 · Tailwind CSS · Supabase (PostgreSQL + Auth + Edge Functions) · Stripe · Claude Haiku
> **Repository:** https://github.com/damipop7/Vacaytopia

## Unreleased

### Docs
- Documentation set: README, CONTRIBUTING, SECURITY, LICENSE, architecture, development, data model, edge functions, deployment, runbook, decision records, data inventory, product overview, partner guide
- **site:** Help & FAQ page at `/help`; Terms updated (listing information, AI features)

## December 2026

### Added
- **browse:** Sorting and filtering for Browse, Saved and the 3D map (#110)
- **browse:** Keep the search when you open a listing and come back (#109)
- **marketing:** Upbeat videos (round 3) (#108)
- **nav:** Menu is Browse, For You, 3D Map, Interests, AI Itinerary (#107)
- **explore:** Dark mode for the 3D map (#106)
- **marketing:** Upbeat voice audition (13 voices) (#105)
- **brand:** New Vtopia logo (D4a) + favicon, app icons, link preview (#104)
- **marketing:** Livelier free AI voice + vee-topia pronunciation (#103)
- **marketing:** Social short-video pipeline + 3 pilot videos (#97)
- **home:** "Everything in one place" section showing all Vtopia does (#96)
- **security:** Rate limits and daily caps on every AI function (#92)
- **menus:** Free menus from each restaurant's own website (#91)
- **photos:** Click to enlarge — full-screen photo viewer (#88)
- **data:** Free buzz listening over KC food & lifestyle RSS (#84)
- **photos:** Fresh Google listing photos via place-photo edge function (#80)
- **auth:** Password reset — "Forgot password?" emails a link to /reset-password (#78)
- **feed:** TikTok/Atmosfy-style "For You" feed on the recommendation engine (#69)
- **explore:** Smoother globe→3D handoff, scroll-scrubbed districts; Browse → 3D map; fix Near Me (#67)
- **explore:** Interactive 3D Kansas City map — districts, nearby spots, route planning (#66)
- **data:** Targeted discovery for places local press talks about (#64)
- **search:** Natural-language search on Browse (#63)
- **tags:** Vibe tags + review sentiment for KC experiences (#62)
- Remove World Cup 2026 pages now the tournament is over (#61)
- Make Vtopia Kansas City only (#60)
- **scripts:** Optional ENRICH_CITY scope for enrichExperiences.ts (#57)
- **itinerary:** Right next step per stop + travel time between stops (#56)

### Fixed
- **data:** Two more paid places tagged free (migration 042) (#102)
- Polish bugs, honest itinerary picks, lint to zero (#101)
- **security:** Itineraries no longer readable or insertable by anyone (#100)
- **browse:** Rank by review-weighted rating; fix Top Rated sort (#99)
- **browse:** Remove fake hotel ad; honest AI search budget; fix wrong free tags (#98)
- **ai:** Accept the site's anon key after Supabase's key change (#94)
- **prices:** Stop calling unknown prices "Free" (#93)
- **data:** Remove sync-osm-places and its made-up ratings; rank by Google rating (#90)
- **db:** Drop user_metadata admin policy; let anon evaluate is_admin() (#87)
- **privacy:** Profiles are private; reviewer names via review_authors (#86)
- **admin:** Set role actually saves; delete users; block self-promotion (#85)
- **browse:** Rank and search every KC listing, not an arbitrary 40 (#82)
- **auth:** Email signup shows "check your inbox" instead of a blank form (#81)
- **a11y:** Label the phone filter sheet's close button (#79)
- **layout:** Footer links hidden behind the phone bottom nav (#77)
- Pages opened with an unknown id say "not found" without Supabase errors (#76)
- **globe:** Self-host the earth texture instead of loading it from unpkg.com (#75)
- **layout:** Controls hidden under other elements on the 3D map, concierge and phone header (#74)
- **wishlist:** Signed-out heart goes to sign in; failed saves are reported (#73)
- **a11y:** Keyboard-usable cards, labelled menu close, auth switch, photo picker (#72)
- **explore:** Hide button collapses the 3D map details panel (#70)
- **browse:** 3D Map button opens /explore; unblock Near Me location (#68)
- **deps:** Patch react-router + ws; guard the Near Me header (#59)
- **ops:** Keep Supabase awake with a daily DB heartbeat (#58)
- **browse:** Stop showing a fake booking CTA on walk-up/walk-in cards (#51)
- **browse:** Make the Near Me denied banner actionable (#50)

### Performance
- 4x smaller first load; globe, Leaflet and Stripe off the critical path (#83)

### Tests
- **e2e:** Site crawler that clicks every control + full-site test plan (#71)

### Docs
- TODO.md tracker (bugs, security, features, workflows, research) (#95)

### Maintenance
- **security:** Keep personal files out of git; drop fake admin password gate (#89)

## September 2026

### Added
- **browse:** Collapsible Personalized for you / Sponsored sections (#54)
- **itinerary:** Rate-limit generate-itinerary edge function per user (#52)
- **data:** Derive cuisine tags from Google Places during enrichment (#49)

### Fixed
- **scripts:** EnrichExperiences.ts writes were silently no-ops (#55)
- **near-me:** Stop misreporting geolocation timeouts as permission denial (#53)
- **admin:** Stop sending Bearer undefined to review-submission/operator-report (#46)

### Maintenance
- Gitignore Playwright/Vitest test output (#48)
- Keep Supabase project alive with a scheduled health ping (#47)

## June 2026

### Added
- Email capture + itinerary OG tags + KC mode env vars (#43)

### Fixed
- **admin:** Show all users by querying profiles directly instead of RPC (#42)
- **security:** Harden edge functions, plug prompt injection, lock CORS, escape email HTML (#41)

## May 2026

### Added
- **itinerary:** 'Plan with friends' directly imports itinerary to group trip (#35)
- **profile+nav:** Unify My Trips — single destination, no duplicates (#34)
- **trip:** Split empty slot into Suggest vs Add-own; My Trips nav link (#33)
- **experience:** Opening hours badge + Google rating (#31)
- **trip:** Calendar grid view for trip dashboard (#29)
- **experience:** Personalized 'About this experience' blurb via Claude (#28)
- **trip:** Map view for trip dashboard with day-coloured pins (#27)
- **cta:** Solo-to-group upgrade — turn AI itinerary into a group trip (#26)
- **trip:** Drag-and-drop reordering of experiences within a time slot (#25)
- **ai:** Experience concierge chat, FAQ intake, operator monthly reports (#17)
- **guides:** Become-a-guide form + admin review tab (#16)
- **ui:** VtopiaLogo, Airbnb-style polish, browse city fix, review submission (#14)
- **itinerary:** Streaming generation, back-navigation cache, JWT rate-limit (#13)
- **auth:** Replace Supabase OAuth proxy with Google Identity Services (#10)

### Fixed
- **tests:** Skip edge function tests when no user JWT is configured (#37)
- **trip:** Add dark background to TripDashboard and MyTripsPage (#32)
- **links:** Precise link validation, graceful unverified degradation (#30)
- **highlights:** Parse OSM-format tags for readable experience chips (#24)
- **itinerary:** Abort hung generation after 55s + halve max_tokens (#11)

### Tests
- Add Playwright E2E suite + Vitest unit tests for affiliates, quiz labels, city config (#12)

### Maintenance
- Consolidate post-WC migration docs, remove scattered TODOs (#15)

---

# Sprint history (May 2026, PRs #1–#9)

The detailed sprint notes below were written at the time and are kept as they were.

## 2026-05-07 — Sprint 1 · Security, Performance & World Cup Foundation (PR #1)

### Critical security fixes
| Severity | Fix |
|----------|-----|
| CRITICAL | `create-payment-intent` now verifies the booking belongs to the requesting user before creating a Stripe PaymentIntent |
| CRITICAL | `stripe-webhook` validates the PaymentIntent amount matches the booking total before confirming |
| CRITICAL | Supabase client replaced raw REST URLs with the typed SDK in Edge Functions |
| HIGH | `generate-itinerary` now sends the user's JWT as the Authorization Bearer instead of the anon key |
| HIGH | `ANTHROPIC_API_KEY` absence is caught and returns a clear 500 rather than crashing silently |
| HIGH | `Promise.allSettled` used in user-prefs to prevent one failed preference from blocking all others |
| MEDIUM | `alert()` removed from ProfilePage save handler — replaced with inline error state |
| MEDIUM | All broken `href="#"` links replaced with real routes across footer, auth page, and booking page |
| MEDIUM | JWT validation is now forced before any payment step (prevents expired-session payment attempts) |
| LOW | `Sentry.captureException` wired correctly into `ErrorBoundary.componentDidCatch` |

### Performance
- Experience card images now carry `loading="lazy"`, explicit `width`/`height`, and `decoding="async"` — eliminates layout shift and reduces LCP
- Render-blocking CSS `@import` for fonts removed; duplicate `focus:ring-2` in `input-field` cleaned up
- `manualChunks` migrated from object to function for Vite 8 / rolldown compatibility (was crashing the build)
- ESLint brought to zero errors

### SEO
- `react-helmet-async` added: per-page `<title>`, `<meta name="description">`, Open Graph tags, and JSON-LD (`LocalBusiness` schema) on Browse and Experience pages
- `robots.txt` and `sitemap.xml` generated with all city routes

### Features
- **KC-only mode** — `VITE_ACTIVE_CITIES` env flag hides all non-KC cities; activates single-city focus for launch
- **Kansas City** added as first/default city in both quiz flows; duplicate traveler steps merged into one
- **World Cup KC visitor guide** (`/world-cup`) — curated routes, neighborhoods, match schedule stub, multilingual share; feature-flagged behind `VITE_FEATURE_WORLD_CUP=true`
- **i18n scaffold** — lightweight English/Spanish locale system; drop-in translation ready with no build changes
- **Service worker** — cache-first strategy for static assets + offline fallback page for stadium/poor-connectivity environments

---

## 2026-05-07 — Sprint 2 · Experience Types & Operator Tools (PR #2)

### Features
- **Experience type taxonomy** — 16 distinct types (`restaurant_reserve`, `food_walkup`, `outdoor_free`, `cultural_paid`, `ticketed`, `nightlife_ticketed`, `sports_event`, `hotel`, `transport`, …)
- **Smart CTA engine** — each experience type maps to a tailored primary/secondary CTA (e.g. restaurants get "Reserve a table" + OpenTable affiliate; free outdoor gets "Get directions" only); all external links carry UTM tracking (`utm_source=vtopia&utm_medium=referral&utm_campaign=wc2026`)
- **Terms of Service page** (`/terms`) with real legal content wired to footer link
- **Kansas City World Cup landing page** (`/kansas-city`) — hero section, 5 curated itineraries, neighborhood guide, getting around section
- **Booking confirmation emails** via Resend — guest receipt + operator notification; gated behind `RESEND_API_KEY` env var

### Fixes
- BrowsePage redirect moved after all hooks (Rules of Hooks violation fixed)
- Itinerary page blank on first load — idle state guard prevents empty flash before redirect

---

## 2026-05-08 — Sprint 3 · Experience Data Overhaul (PR #3)

### Data
- 15 real Kansas City experiences added with verified prices, tips, and accurate `experience_type` labels
- Chain businesses hidden from browse (Starbucks, McDonald's, etc.) via `is_active = false`

### UI
- Experience cards: price tier badges replace the old booking CTA for non-reservable experiences ("View details" instead of "Book")
- Experience card images now loaded from `image_url` in the database; bright Unsplash KC fallbacks replace the previous dark placeholder images
- Map popup uses price tier display instead of raw `price_per_person` number

### Developer tooling
- Experience schema documented; migration `005` adds the full `experience_type` enum to the database
- 16-type taxonomy: `restaurant_reserve`, `food_walkup`, `food_delivery`, `outdoor_free`, `outdoor_paid`, `cultural_free`, `cultural_paid`, `nightlife_walkin`, `nightlife_ticketed`, `ticketed`, `shopping`, `sports_event`, `transport`, `hotel`, `free_no_booking`, `outdoor_info`

### Operator tools
- **Self-listing page** (`/list-your-experience`) — public form for operators to submit their experience; linked in footer
- Supabase migration for `operator_submissions` table

---

## 2026-05-09 — Sprint 4 · Platform Polish & Data Quality (PR #4)

### Design polish
- Global design system refinements: spacing, card radius, shadow tokens
- Frosted glass top nav (scroll-triggered `backdrop-blur` + border)
- Button and pill component consistency pass

### Multilingual
- Language selector component added to top nav
- i18n hook wired to existing locale files

### Affiliates
- Booking.com, Viator, Uber, and Lyft affiliate links integrated across Experience and Itinerary pages
- Affiliate config centralised in `src/lib/affiliates.config.ts`

### ML foundations
- User interest model scaffolded — interest tags stored on profile, used to personalise Browse ordering and BookableExperiences widget on itinerary results

### Infrastructure
- Migration fix: `NOW()` predicate in a partial index replaced with an immutable timestamp constant (PostgreSQL requires immutable expressions in index predicates)

---

## 2026-05-10 — Sprint 5 · Google Places Discovery Pipeline (PR #5)

### Data pipeline
- **`scripts/discoverExperiences.ts`** — searches Google Places API (New) across 28 Kansas City query terms; filters chain businesses via `CHAIN_BLACKLIST`; skips venues with fewer than 10 reviews; maps to the Vtopia experience schema and inserts via the Supabase service-role key (bypasses RLS)
- Result: **434 new KC experiences inserted**, 88 skipped (chains or low-review-count)
- **`scripts/enrichExperiences.ts`** upgraded to Places API (New) — POST endpoint, `X-Goog-FieldMask` header, `PRICE_LEVEL_MAP` for string-to-number conversion, `weekdayDescriptions` field

### Infrastructure
- GitHub branch protection enabled on `main`
- All future changes shipped via branch + PR workflow (no direct commits to main)
- ImprovMX email forwarding configured: `hello@`, `support@`, `privacy@` → `damivtopia@gmail.com`
- Resend domain verification: DKIM, SPF, DMARC records added in Namecheap Advanced DNS

---

## 2026-05-10 — Sprint 6 · UX Bug Fix Sprint (PR #6)

### BUG 11 — Experience card highlight chips
- `pickHighlights()` helper added to `ExperienceCard.jsx`; scores and filters tags, suppressing generic single-word labels (food, drink, outdoors, arts…)
- Cards now render up to 3 specific highlight chips below the meta row (e.g. "Live music", "Rooftop terrace", "Dog friendly")
- "+N more" overflow pill shown when additional tags exist

### BUG 12 — Highlights section on Experience detail page
- ExperiencePage Highlights section uses the same `pickHighlights(exp.tags, 4)` with a "+N more" pill — consistent display between card and detail views

### BUG 13 — CTA link quality (`link_status`)
- `link_status` column added (`verified | unverified | broken`) — migration `009`
- ExperiencePage `resolveCta()` suppresses external URLs when `link_status = 'broken'`, falling back to Google Maps
- **`scripts/validateLinks.ts`** — HEAD-request validator with a `TRUSTED_DOMAINS` allowlist and `VALID_PATH_PATTERNS` check; marks each experience as verified/broken/unverified; requires `SUPABASE_SERVICE_ROLE_KEY`
- **`/admin/links`** — password-protected admin dashboard showing all experiences with colour-coded link status pills, filter tabs, and instructions to run the validator

### BUG 14 — Mobile navigation & browse filters
- **AppLayout** — hamburger button added (mobile only); full-screen slide-in drawer from the left edge with 48px touch targets, logo, close button, nav links, and sign-in CTA; closes on route change
- **BrowsePage** — horizontal scrollable category pill bar with right-fade mask image gradient; "Filters" button (SlidersHorizontal icon) opens a bottom slide-up drawer with category, budget, and sort controls; tapping outside dismisses it

### BUG 15 — Back-to-itinerary navigation
- After generating an itinerary, the full JSON is saved to `sessionStorage` under `vtopia_active_itinerary`
- "Book on Vtopia" links in `TimeBlock` now pass `?from=itinerary` to the Experience detail page
- ExperiencePage detects the `from=itinerary` search param and shows a dismissible sticky blue banner — "← Back to your itinerary" — that calls `navigate(-1)`; dismissed with the × button

### BUG 16 — Booking page auth guard & error UX
- Explicit in-component auth guard: if `user` is null after auth finishes loading, `<Navigate to="/auth" state={{ from: location }} replace />` sends the user to sign-in with a return URL (belt-and-suspenders alongside `ProtectedRoute`)
- Loading state replaced with a branded spinner and "Loading your booking…" text
- Step 2 error messages now carry `role="alert"` and a warning icon; a `useEffect` watches the `error` state and calls `scrollIntoView` so the message is always visible
- `docs/booking-qa.md` — full QA checklist covering auth, all 4 steps, and edge cases

### Additional fixes
- `privacy@vtopia.com` corrected to `privacy@vtopia.world` in PrivacyPage (body text and mailto link)
- Google OAuth consent screen documented in `docs/google-oauth-fix.md` (Supabase-managed; no client credentials in codebase)

---

## 2026-05-11 — Sprint 7 · Codebase cleanup & open item completion (PR #7)

### Completed
- **CITY_LABELS & BUDGET_LABELS centralised** — extracted to `src/lib/cities.js`; `ItineraryResults.jsx` and `ItineraryView.jsx` now import from it; test file updated to import from the shared module instead of maintaining a third inline copy
- **Plausible analytics wired** — privacy-first, no-cookie, GDPR-compliant script added to `index.html`; activates as soon as `vtopia.world` is registered at plausible.io/sites (safe to ship before registration — script does nothing if domain is unknown)
- **PWA manifest added** — `public/site.webmanifest` created with name, theme colour `#034694`, and icon references; `<link rel="manifest">` added to `index.html`
- **`public/test.html` removed** — dev-only QA artifact was publicly accessible and exposed internal Supabase URLs and owner email address
- **All locale files confirmed complete** — `es.js`, `fr.js`, `de.js`, `pt.js` all have every key from `en.js`; no missing translations

### Open — requires external action

| Item | Status | Notes |
|------|--------|-------|
| ~~Migration 009 applied to production~~ | ✅ Done 2026-05-12 | `link_status` column live |
| ~~Link validator run~~ | ✅ Done 2026-05-12 | 1 verified, 0 broken, 199 unverified — homepage URLs expected |
| ~~`provider_email` empty in DB~~ | ✅ Done 2026-05-12 | Migration 011 reset `requires_booking=false` for 588 unpartnered experiences; webhook falls back to `hello@vtopia.world` |
| ~~Migration 010 & 011 applied to production~~ | ✅ Done 2026-05-12 | `provider_email` column live; 588 unpartnered experiences reset to `requires_booking=false` |
| ~~Favicon PNGs missing~~ | ✅ Done 2026-05-12 | `apple-touch-icon.png` (180×180) and `icon-512.png` (512×512) generated from `favicon.svg` via `scripts/generateAssets.ts` |
| ~~OG image missing~~ | ✅ Done 2026-05-12 | `public/og-image.png` (1200×630) generated — dark branded background, logo, tagline, purple→blue accent |
| ~~FIFA match schedule~~ | ✅ Done 2026-05-12 | All 6 KC matches hardcoded in `WorldCupPage.jsx` — 4 group stage + Round of 32 + Quarter-Final; knockout opponents update after group stage |
| ~~Plausible account~~ | ✅ Done 2026-05-12 | Live tracking script installed in `index.html`; trial runs until 2026-06-11; calendar reminder set |
| Post-WC cleanup | Time-based | After tournament ends: search `// TODO: re-enable post-World-Cup` in `src/` and revert all flagged code |

---

## 2026-05-12 — Sprint 8 · Operator Email & Booking Integrity (PR #8)

### Booking integrity
- **Migration 010** — `provider_email` column added to `experiences` table (`TEXT DEFAULT NULL`); was referenced by `stripe-webhook` but never existed in schema
- **Migration 011** — `requires_booking` reset to `false` for all 588 active experiences with no `provider_email`; experiences without an onboarded operator remain discoverable but no longer generate Stripe PaymentIntents
- **Operator onboarding flow** — to make an experience Vtopia-bookable: set `provider_email` in the dashboard, then flip `requires_booking = true`

### Webhook resilience
- `stripe-webhook` now falls back to `hello@vtopia.world` when `provider_email` is null — no booking notification is ever silently dropped

### Tooling
- **`scripts/exportMissingProviderEmails.ts`** — exports a CSV of bookable experiences missing `provider_email`; scoped to `requires_booking = true` only so discovery-only experiences are excluded

---

## 2026-05-12 — Sprint 9 · Experience Images & Admin Submissions (PR #9)

### Experience images — 524/524 covered
- **`scripts/fetchPlacePhotos.ts`** — fetches real venue photos from Google Places API (New) for all active KC experiences with a `google_place_id`; stores the permanent `photoUri` CDN URL in `image_url`; result: **434 real Google Places photos updated, 0 failures**
- **`scripts/assignCategoryImages.ts`** — zero-cost fallback; assigns curated Unsplash photo pools per category (Food & Drink, Outdoors, Nightlife, Arts & Culture, Sports, Wellness) to the **90 remaining experiences** (no Google Place ID); rotates through 6–10 hand-picked photos per category
- **`scripts/auditImages.ts`** — diagnostic script; writes `MISSING_IMAGES.md` listing every active KC experience by image status; confirmed 524 missing → 0 missing after scripts ran

### Admin — Operator Submissions tab
- **`AdminPage.jsx`** — new Submissions tab (📬) with pending-count badge; filter pills (All / Pending / Approved / Rejected); expandable detail panel showing all submission fields; inline approve/reject form with admin notes; calls `review-submission` edge function
- **`supabase/functions/review-submission/index.ts`** — new edge function; verifies admin JWT + `profiles.role = 'admin'`; updates `operator_submissions` (status, admin_notes, reviewed_at); sends Resend notification email to operator (approval or rejection copy)

### Summary table update
| Category | Changes |
|----------|---------|
| Images | 434 real Google Places photos + 90 Unsplash category fallbacks = **524/524 KC experiences have images** |
| Admin | Operator submissions review flow (tab + edge function + email notifications) |

---

## Launch configuration — required env vars

| Variable | Where set | Value / notes |
|----------|-----------|---------------|
| `VITE_ACTIVE_CITIES` | Vercel | `Kansas City` — enables KC-only mode. Clear after World Cup to restore all cities. |
| `VITE_FEATURE_WORLD_CUP` | Vercel | `true` — enables `/world-cup` page and nav link |
| `VITE_STRIPE_PUBLISHABLE_KEY` | Vercel | `pk_live_…` |
| `VITE_SUPABASE_URL` | Vercel | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Vercel | Supabase anon key |
| `VITE_OPENWEATHER_API_KEY` | Vercel | OpenWeatherMap key — enables 7-day forecast strip on itinerary |
| `VITE_BOOKING_AFFILIATE_ID` | Vercel | Booking.com affiliate ID |
| `VITE_GYG_PARTNER_ID` | Vercel | GetYourGuide partner ID |
| `RESEND_API_KEY` | Supabase secrets | `re_…` — activates booking confirmation emails |
| `STRIPE_WEBHOOK_SECRET` | Supabase secrets | `whsec_…` — validates Stripe webhook signatures |
| `ANTHROPIC_API_KEY` | Supabase secrets | Claude Haiku key for `generate-itinerary` |
| `SUPABASE_SERVICE_ROLE_KEY` | `.env` (scripts only) | Required for `discoverExperiences.ts` and `validateLinks.ts` |

To set Supabase edge function secrets:
```bash
supabase secrets set RESEND_API_KEY=re_xxx
supabase secrets set STRIPE_WEBHOOK_SECRET=whsec_xxx
supabase secrets set ANTHROPIC_API_KEY=sk-ant-xxx
```

---

## Summary by category

| Category | Changes |
|----------|---------|
| Security | 10 fixes (4 critical, 3 high, 2 medium, 1 low) |
| Performance & build | Lazy images, font loading, Vite 8 compat, ESLint zero |
| SEO | Helmet meta, OG tags, JSON-LD, robots.txt, sitemap.xml |
| Data | 15 hand-curated + 434 Google Places–discovered KC experiences |
| Experience types | 16-type taxonomy with smart CTA per type |
| Mobile UX | Nav drawer, browse filter drawer, highlight chips, back-banner |
| Booking flow | Auth guard, error scroll, loading state, QA checklist |
| Itinerary | sessionStorage persistence, back-navigation |
| Affiliate revenue | Booking.com, Viator, Uber, Lyft, OpenTable integrated |
| Infrastructure | Branch protection, email forwarding, Resend domain, Places API (New) |
| Operator | Self-listing page, link validator, admin dashboard, provider email fallback, booking integrity migration |
| i18n | English/Spanish/French/German/Portuguese scaffold, language selector |
| Legal | Terms of Service, Privacy policy corrections |
| Offline | Service worker, offline fallback page |
| Analytics | Plausible script wired (activation pending account registration) |
| PWA | site.webmanifest, manifest link in index.html |
