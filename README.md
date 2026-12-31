# Vtopia

**Explore like a local.** Vtopia is a free guide to local places (food, drinks, nightlife, culture and the outdoors), with AI search, AI itineraries and group trip planning. Now in Kansas City.

**Live site:** [vtopia.world](https://www.vtopia.world)

## Features

- **Browse:** about 1,300 local places.
  - Honest prices and ratings.
  - Filters for price, rating, neighborhood, vibe and open now.
  - Seven sorts.
  - AI search that turns a sentence into filters.
- **For You:** a swipeable feed built on the recommendation engine.
- **3D map** of neighborhoods, in light and dark modes.
- **AI itinerary:** day-by-day plans with travel times and the next step for each stop.
- **Plan with friends:** shared trips, voting, budget, and calendar and map views.
- **Bookings** through Stripe.
- **For businesses:** list, claim, guide applications, monthly reports and advertising.

## Quick start

```bash
npm install
cp .env.example .env.local   # fill in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
npm run dev                  # http://localhost:5173
```

| Command | What it does |
|---|---|
| `npm run build` | Production build |
| `npm run lint` | ESLint, must stay at 0 problems |
| `npm test` | Vitest unit tests |
| `npm run test:e2e` | Playwright end-to-end tests |

Full setup, including every environment variable: [docs/development.md](docs/development.md).

## Stack

| Part | What it uses |
|---|---|
| App | React 19, React Router 7, Vite 8, Tailwind |
| Backend | Supabase (Postgres with row-level security, sign-in, Deno edge functions) |
| AI | Claude Haiku |
| Payments | Stripe |
| Maps | MapLibre and Leaflet |
| Hosting | Vercel |

## Documentation

All the docs are listed in **[docs/README.md](docs/README.md)**. The main ones:

| For | Start here |
|---|---|
| Developers | [Architecture](docs/architecture.md) · [Development](docs/development.md) · [Data model](docs/data-model.md) · [Edge functions](docs/edge-functions.md) · [Decisions (ADRs)](docs/adr/README.md) |
| Operations | [Deployment](docs/operations/deployment.md) · [Runbook](docs/operations/runbook.md) |
| Investors and programs | [Product overview](docs/product/overview.md) |
| Venues and guides | [Working with Vtopia](docs/partners/venues-and-guides.md) |
| Privacy and legal | [Data inventory](docs/legal/data-inventory.md) · [Security policy](SECURITY.md) |
| Contributing | [CONTRIBUTING.md](CONTRIBUTING.md) · [TODO.md](TODO.md) · [CHANGELOG.md](CHANGELOG.md) |
| AI coding assistants | [CLAUDE.md](CLAUDE.md) |

## License

Proprietary. All rights reserved. See [LICENSE](LICENSE).
