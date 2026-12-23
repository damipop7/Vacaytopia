# Vtopia — full-site test & troubleshooting plan

_Written 2026-12-22, prompted by the 3D map "Hide" bug._

## Why the Hide bug got through — and what that tells us

The Hide button toggled its label, so a test that read state or class names would
have passed. The panel never shrank because `max-h-[42vh]` sat next to `max-h-12`
and Tailwind's **stylesheet order** decided the winner, not the class string.
Lesson: **assert what the user sees** (size, visibility, URL, network) in a real
browser, not what the component thinks it did. Same family of risk: any
conditional Tailwind class that overrides an always-on one (`hidden`/`flex`,
`max-h-*`, `overflow-*`, `md:` variants). Phase 2 hunts that class of bug
everywhere at once instead of one page at a time.

## Phase 0 — Get to green first (½ day)

A suite that's already red hides new failures.

| Known red | Action |
|---|---|
| `src/tests/place-photo.test.js` (10 fail + 1 lint error) | Rewritten on the photo branch (26 tests, mutation-checked) |
| `src/tests/live/experience-links.test.js` — 11 dead venue sites | Data, not code: mark broken at `/admin/links`; keep the test |
| 4 `react-hooks/exhaustive-deps` warnings | Review each; they're where stale-closure bugs live |

Exit: `npm test`, `npm run lint`, `npm run test:e2e` all green.

## Phase 1 — Coverage map (what's tested vs. not)

E2E today: auth guards, browse, explore, feed, itinerary cache, nav/404, quiz.
Everything below marked ✗ has **no browser test**.

| Area | Routes | E2E | Notes |
|---|---|---|---|
| Home + onboarding popup | `/` | partial | persona → `localStorage`, shown-once → `sessionStorage` |
| Browse / search / filters / sort / Near Me | `/browse`, `/browse/:city` | ✓ | add "open now", sort modes, empty states |
| 3D explorer | `/explore` | ✓ | districts, tour, 2D/3D, route, Hide (now covered) |
| Feed | `/feed` | ✓ | |
| Experience detail + AI blurb + chat + photos | `/experience/:id` | ✗ | gallery 404 fallback, `personalize-experience`, `experience-chat` |
| Guide pages | `/guide/:id`, `/become-a-guide` | ✗ | |
| Itinerary quiz → results → saved view | `/itinerary*` | partial | `generate-itinerary` is paid: stub it in E2E |
| Kansas City landing, World Cup redirect | `/kansas-city`, `/world-cup/*` | ✗ | redirect is one line to test |
| Operator flows | `/list-your-experience`, `/claim/:id` | ✗ | → `review-submission` email |
| Auth: email, Google OAuth, callback, new-user → `/interests` | `/auth*`, `/interests` | guards only | the <3-min account-age rule |
| Booking + Stripe | `/book/:id` | guard only | Stripe test mode + `stripe listen` webhook |
| Trips: create, dashboard, map, calendar, DnD reorder, share/join | `/trips*` | ✗ | biggest untested surface |
| Profile | `/profile` | guard only | |
| Admin, link review | `/admin*` | guard only | needs admin test user |
| Legal, 404 | `/privacy`, `/terms`, `*` | 404 only | |

## Phase 2 — The "every control does something" crawler (the big lever)

**Built:** `tests/e2e/crawl.spec.ts`, run with `npm run test:crawl` (separate from
`test:e2e`; takes minutes). Per-page reports land in `test-results/crawl/*.md`.

For **every public route in `src/App.jsx` × {390px phone, 1280px desktop}** it
loads the page, then clicks every visible control (buttons, tabs, options,
checkboxes, radios; selects get a different option), plus every control a click
reveals (one level deep: panels, menus, sheets), then follows each distinct
internal link. Id routes use a real id found on `/browse` (`/experience/:id`,
`/claim/:id`) or a made-up one, which tests the "not found" state (`/guide/:id`,
`/itinerary/:id`, `/trips/join/:token`).

**Not crawled:** `/auth/callback` (OAuth redirect target, no UI of its own) and
the sign-in-only routes (`/profile`, `/interests`, `/trips*`, `/book/:id`,
`/admin*`), which need test accounts (Phase 3).

**Fails on:** uncaught exceptions · `console.error` · our/Supabase requests ≥400 ·
requests that never got a response (blocked, CORS, DNS) for our origin, or for
any host's scripts, styles and fonts · those same resources answering ≥400 ·
broken images · phone horizontal scroll · links with no usable target · internal
links that don't navigate, can't be tapped, land on the 404 page or somewhere
unexpected · checkboxes/radios/selects that don't take a new value · unlabeled
controls · controls a tap can't reach (reports what covers them) · controls where
only their own label changes · **Hide/Show/Expand/More/Close-style controls that
don't change their panel** (size, scroll height or content) and open no menu,
drawer or dialog elsewhere.

**Warns** (report, not failure) on "no visible effect": often a dead button,
sometimes already in that state (e.g. "All of KC" while showing all of KC).

How it avoids false alarms (each learned on `/explore`):
- Elements moving on their own (map camera, tours, carousels) are measured
  twice before the click and ignored.
- Only app/Supabase requests count as "did something"; map tiles don't.
- A control hidden by an earlier click (e.g. after Hide) is skipped, not failed;
  one merely scrolled out of sight in a panel is scrolled to first (only then,
  since scrolling a snap carousel selects things).
- Google sign-in's localhost-origin errors (`GSI_LOGGER`, its 403) are dev-only
  noise, matched by URL. The browser's URL-less "Failed to load resource" console
  line is dropped because the network handlers report the same failure with its URL.
- While following links it passes through other pages; their errors are left to
  their own crawl.

**Proof it works:** on `main` it reported the 3D map "Hide"/"Show" bug; with the
fix from PR #70 those findings disappear. Its first full runs found the bugs
fixed in #72–#77 (mouse-only cards, silent wishlist, controls under overlays,
unpkg globe texture, 406s on unknown ids, footer behind the phone nav).

**Open finding:** the Plausible analytics script
(`plausible.io/js/pa-….js`) answers 404 from every origin, so analytics is not
loading in production either. Needs the Plausible site re-created or the
snippet updated; the crawl fails every page until then.

**Safety:** every `/functions/v1/*` call is stubbed (no Claude, Google, Stripe
or email); controls named pay/checkout/book now/reserve/delete/send/submit/
generate/confirm/sign out are never clicked. Geolocation is granted at KC
coordinates so "Near me" / "Find my location" actually run.

Next: signed-in pass (regular + admin test users), and `@axe-core/playwright`
for contrast/focus checks.

## Phase 3 — Real user journeys (scripted E2E, one per flow)

Each is a story with a real assertion at the end:

1. **New visitor → account → interests → personalized Browse** (recs change after quiz)
2. **Plan a trip**: wizard → add experiences → reorder → map/calendar agree → share link → second browser joins
3. **Book & pay**: experience → book → Stripe test card `4242…` → webhook → booking `paid`; also decline `4000 0000 0000 0002` and 3-D Secure `4000 0025 0000 3155`
4. **Itinerary**: quiz → results (stubbed AI) → save → reopen from cache
5. **Operator**: list experience → admin approves → email queued; claim a listing
6. **Admin**: non-admin bounced; admin marks a link broken → it disappears from Browse

Test users: one regular, one admin, in env vars (like `VITE_TEST_USER_JWT`). Skip
gracefully when absent.

## Phase 4 — Backend contract tests (edge functions + DB)

Per function, against a local `supabase start` stack (cheap, no prod data):

| Function | Must reject | Must do |
|---|---|---|
| `create-payment-intent` | no JWT; someone else's booking | amount from DB, not client |
| `stripe-webhook` | bad signature; amount mismatch | idempotent on replay |
| `generate-itinerary` | anon key; over rate limit | cache hit costs nothing |
| `review-submission` | non-admin | status + email |
| `place-photo` | bad id / idx; over daily cap | 302 / 404 |
| `experience-chat`, `personalize-experience` | anon / oversized input | |
| `operator-report`, `generate-ad-contract`, `send-ad-contract`, `sync-osm-places` | unauth | |

DB: RLS check per table (anon can't read `place_photo_cache`, users can't read
others' trips/bookings), and each migration applies cleanly from zero.

## Phase 5 — Data health (scheduled, live)

Extend `src/tests/live/`: dead links (exists), every active listing is KC with
`lat/lng` inside the KC bounding box, photo resolution rate, no orphaned trips.
Run weekly; failures are work items, not blockers.

## Phase 6 — Real devices & the non-automatable

A 30-minute manual pass on a real phone and a laptop: Google OAuth consent
screen, emails actually arriving (Resend), 3D map pinch/rotate, iOS Safari
address-bar resizing (`vh` units!), slow 3G (DevTools throttling), Lighthouse
scores per key page. Check Sentry for the top errors in production; real users
have already found bugs we haven't.

## Working rules

- Every bug: its own branch, **failing test first**, then the fix, then a PR.
- Fix order: money/auth/data loss → broken core flow → dead control → cosmetic.
- Keep one running list (GitHub issues, label `qa-sweep`).

## Suggested order

Phase 0 → Phase 2 crawler (finds the most for the least effort) → Phase 3
journeys 2 & 3 (trips + payments, the riskiest untested code) → 4 → 1/5/6 ongoing.
