# Architecture decision records

Short notes on decisions that shape the code. Each record says what was decided and why, so nobody undoes it by accident. Add a new record (`000N-title.md`) whenever a choice would surprise a future developer. If a decision changes later, mark the old record **Superseded** instead of deleting it.

| # | Decision | Status |
|---|---|---|
| [0001](0001-one-city-at-a-time.md) | One city at a time, and no city in the brand | Accepted |
| [0002](0002-honest-prices-and-ratings.md) | Honest prices and ratings: unknown is never shown as free or rated | Accepted |
| [0003](0003-google-photos-through-a-proxy.md) | Google photos are served through a proxy, never stored | Accepted |
| [0004](0004-session-only-behavior-data.md) | Behavior data stays in the visitor's browser | Accepted |
| [0005](0005-ai-cost-limits.md) | Every AI call has a per-visitor limit and a daily cap | Accepted |
| [0006](0006-migrations-by-hand.md) | Migrations are applied by hand in the SQL Editor | Accepted |
| [0007](0007-free-data-sources-only.md) | Free, permitted data sources only | Accepted |
