# Vtopia — Kansas City Experience Discovery

Vtopia helps visitors and locals discover, plan and book Kansas City experiences, with AI-powered itineraries. Kansas City is the only city Vtopia serves.

## Getting started

```bash
npm install
npm run dev        # dev server at http://localhost:5173
npm run build      # production build
npm run lint       # ESLint (0 errors expected)
npm test           # Vitest unit tests
npm run test:e2e   # Playwright end-to-end
```

## Environment variables

Copy `.env.example` to `.env` and fill in the values. Server-side secrets (Anthropic, Stripe secret, Resend) live in Supabase Edge Function secrets, never in `.env`.

## More

- Architecture, conventions and data pipeline: [`CLAUDE.md`](CLAUDE.md)
- Release history: [`CHANGELOG.md`](CHANGELOG.md)
- The FIFA World Cup 2026 launch sprint (May 2026) and its World Cup pages are in git history; the pages were removed after the tournament and `/world-cup/*` now redirects to `/kansas-city`.
