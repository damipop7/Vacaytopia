# Contributing to Vtopia

Vtopia is a small, private project, so changes come from the owner or from people invited by the owner. This guide explains how work moves from an idea to production.

## The workflow

1. **Branch:** never commit to `main`. Name branches `vtopia-<topic>-<yyyymmdd>`, for example `vtopia-sort-filter-20261228`.
2. **Build it with tests.** Every feature or fix ships with tests on the same branch:
   - Vitest for logic and components.
   - Playwright for browser flows.
3. **Check locally.** All three must pass:
   ```bash
   npm run lint     # must be 0 problems
   npm test         # all unit tests green
   npm run build    # also checked by src/tests/chunks.test.js
   ```
4. **Update [TODO.md](TODO.md):** move the item to **Done** with the PR number, or add anything new you found.
5. **Open a pull request.** Use the template, which asks what changed, how it was tested and what still needs doing.
6. **The owner reviews and merges.** Merging to `main` deploys to production on Vercel right away.

## Commit messages

Use [Conventional Commits](https://www.conventionalcommits.org/):

```
feat(browse): sorting and filtering
fix(prices): stop calling unknown prices "Free"
docs: architecture and runbook
```

The types are `feat`, `fix`, `perf`, `test`, `docs`, `chore` and `ci`. The scope is the area of the app.

## Database changes

- Add a new numbered file in `supabase/migrations/`, such as `043_<what>.sql`. Never edit a migration that has already been applied.
- Make new migrations safe to run twice: use `IF NOT EXISTS`, `DROP POLICY IF EXISTS` and `CREATE OR REPLACE`. (Older files aren't all like this, and `001` drops every table: never re-run one without reading it.)
- Every new table needs row-level security turned on, plus policies.
- Migrations are applied by hand in **Supabase Dashboard → SQL Editor**.
  - **Never run `supabase db push`.** The remote migration history is empty, so it would try to re-run every migration.
  - See [docs/operations/deployment.md](docs/operations/deployment.md).

## Rules the tests enforce

Several tests fail the build when a project rule is broken:

| Rule | Test |
|---|---|
| The name is written "Vtopia" with a capital V | `brandLogo.test.jsx` |
| No city names in the brand | `brandLogo.test.jsx`, `kcOnly.test.js` |
| Unknown prices are never shown as "Free" | `honestPrices.test.jsx` |
| Ratings are never made up | `honestRatings.test.jsx` |
| Profiles are never embedded outside the admin dashboard | `profilesPrivacy.test.js` |
| Every function that calls Claude has a limit | `aiLimits.test.js` |
| Initial bundle stays under 250 KB; only the booking page loads Stripe | `chunks.test.js` |

The reasons behind these rules are in [docs/adr/](docs/adr/).

## Data and privacy

- Prefer data that disappears when the visit ends: keep it in session storage or in memory rather than the database.
- Store only what a visitor gives on purpose, such as likes, saved places and quiz answers.
- Never store review text, reviewer names or Google photo links.
- Never scrape Yelp, DoorDash, Grubhub or social networks.

See [ADR 0004](docs/adr/0004-session-only-behavior-data.md).

## Secrets

Never commit any of these:
- `.env` or `.env.local`
- keys or tokens of any kind
- `missing-emails.csv`
- `Vtopia_Improvements.docx`

Secrets that run on the server belong in Supabase function secrets. See [docs/development.md](docs/development.md#environment-variables).
