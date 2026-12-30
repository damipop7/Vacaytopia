# Development guide

How to run Vtopia on your own machine, what each setting does, and how to test.

## Requirements

- **Node.js 20 or newer**, with npm.
- **A Supabase project.** The site reads the shared project through its public anon key, so you only need your own project to change the database.
- **Optional:** the Supabase CLI, for deploying edge functions. On Windows, Smart App Control blocks `supabase.exe` (see [operations/runbook.md](operations/runbook.md#supabase-cli-blocked-on-windows)).

## First run

```bash
npm install
cp .env.example .env.local    # then fill in the values below
npm run dev                   # http://localhost:5173
```

## Environment variables

### Browser variables (`.env.local`)

Every `VITE_` value ends up in the JavaScript sent to visitors. Put only public values here.

| Variable | Needed | What it does |
|---|---|---|
| `VITE_SUPABASE_URL` | yes | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | yes | Public anon key. Row-level security protects the data |
| `VITE_STRIPE_PUBLISHABLE_KEY` | for bookings | Stripe publishable key (`pk_…`) |
| `VITE_COMMISSION_RATE` | no | Booking service fee, default `0.15` |
| `VITE_GOOGLE_CLIENT_ID` | for Google sign-in | Google Identity Services client id |
| `VITE_APP_URL` | no | Site origin used in share links |
| `VITE_SENTRY_DSN` | no | Error reporting. Sentry stays off when this is empty |
| `VITE_OPENWEATHER_API_KEY` | no | Weather widget. Hidden when this is empty |
| `VITE_BOOKING_AFFILIATE_ID`, `VITE_VIATOR_PARTNER_ID`, `VITE_GYG_PARTNER_ID` | no | Affiliate ids added to outbound links |
| `VITE_TEST_USER_JWT` | tests only | Lets live tests call edge functions that require sign-in |

### Server secrets (Supabase → Edge Functions → Secrets)

These never go in `.env` files or the browser.

| Secret | Used by |
|---|---|
| `ANTHROPIC_API_KEY` | every function that calls Claude |
| `AI_LIMIT_SALT` | `_shared/aiLimits.ts`: the salt for hashing visitor ids |
| `AI_<FUNCTION>_PER_CLIENT` / `_WINDOW_MINUTES` / `_DAILY_CAP` | optional overrides of the AI limits |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | `create-payment-intent`, `stripe-webhook` |
| `RESEND_API_KEY` | emails: reviews, reports, ad contracts, booking confirmations |
| `GOOGLE_PLACES_API_KEY`, `PHOTO_DAILY_CAP` | `place-photo` |

Supabase provides `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` to every function automatically.

### Script variables (data pipeline)

The scripts in `scripts/` read these from `.env.local`:
- `SUPABASE_SERVICE_ROLE_KEY`
- `VITE_GOOGLE_MAPS_API_KEY` (Google Places)
- `VITE_FOURSQUARE_API_KEY` (optional)
- `ENRICH_CITY` (optional)

**Keep the service-role key on your own machine only.** It bypasses row-level security.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with hot reload |
| `npm run build` / `npm run preview` | Production build, and a local server for it |
| `npm run lint` | ESLint. Must stay at 0 problems |
| `npm test` | Vitest unit and component tests (about 1,000) |
| `npx vitest run src/tests/<file>` | Run one test file |
| `npm run test:live` | Tests against the real Supabase project |
| `npm run test:e2e` | Playwright browser tests |
| `npm run test:crawl` | Crawler that clicks every control on every page |

## Project layout

```
src/
  pages/          one file per route (all lazy-loaded from App.jsx)
  components/     cards, layout, explore (3D map), itinerary, profile, ui
  hooks/          data hooks (React Query + Supabase)
  lib/            pure logic: scoring, prices, ratings, filters, city config
  store/          Zustand auth store
  tests/          Vitest tests (live/ = real Supabase)
supabase/
  migrations/     numbered SQL, applied by hand
  functions/      Deno edge functions (_shared/ = common code)
scripts/          data pipeline (npx tsx scripts/<name>.ts)
marketing/        short-video pipeline (Remotion + Kokoro TTS) and the brand voice
tests/            Playwright end-to-end tests
docs/             this documentation
```

## Testing

- **Unit and component tests** use Vitest, jsdom and Testing Library.
  - Mock Supabase with `vi.mock('../lib/supabase')`.
  - Mock MapLibre the way `mapDarkMode.test.jsx` does.
- **Live tests** skip themselves when their environment variables are missing.
- **One live test is red on purpose:** `experience-links.test.js` keeps failing while some venue websites are dead. That's a data problem, not a code bug; fix the listings at `/admin/links`.
- **Test what the user sees** (size, visibility, URL, network), not internal state. [TEST_PLAN.md](TEST_PLAN.md) explains why.
