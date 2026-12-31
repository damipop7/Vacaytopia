# Data model

All tables live in the `public` schema of one Supabase Postgres database. **Row-level security is on for every table:** each database request only sees the rows a policy allows. The browser uses the anon key, plus the user's sign-in token when there is one. Only edge functions and the owner's data scripts use the service-role key, which skips those policies.

The migrations in [`supabase/migrations/`](../supabase/migrations/) are the source of truth. This page describes what each table is for and who can see it.

## Tables

### Catalog (public read)

| Table | What it holds | Who can see it |
|---|---|---|
| `experiences` | Every listing, about 1,300 active: title, category, `experience_type`, location (`lat`/`lng`), hours, `google_rating`/`google_review_count`, `price_per_person` (0 = unknown), `price_tier`, `tags` (vibe tags), `link_status`, `is_active` | Anyone can read active rows. Only admins can write. A trigger keeps them to the home city (migration 031) |
| `experience_menus` | Menu items and prices, or a link to the venue's own menu (migration 038) | Anyone reads. Only the import script (service role) writes: browser clients, admins included, have read access only |
| `cities` | City records (only Kansas City is active) | Anyone reads |
| `guides` | Approved local guides | Anyone reads |
| `reviews` | Vtopia's own star ratings and comments | Anyone reads. A signed-in user writes only their own |
| `review_authors` (view) | First name, last name and avatar of people who wrote reviews | Anyone reads (migration 035) |
| `sponsored_listings` | Paid placements | Server only: row level security is on with no read policy, so the browser can't read it. The Sponsored badge comes from `experiences.is_sponsored` |

### Visitor data (private to the owner)

| Table | What it holds | Who can see it | When it's removed |
|---|---|---|---|
| `profiles` | Name, avatar, `role`: `user`, `guide` (an approved local guide), `partner` (a business partner, allowed into the admin dashboard) or `admin`. Created automatically by `handle_new_user` | **Only the user.** Admins read all. Only admins can change `role` (migrations 034 and 035) | When the account is deleted |
| `quiz_results` | Interest quiz answers, which drive recommendations | The user only | When the account is deleted |
| `wishlists` | Saved places | The user only | When the account is deleted |
| `itineraries` | Saved AI itineraries. Sharing goes through `get_shared_itinerary` | The owner only (migration 041) | When the account is deleted |
| `bookings` | Booking details, amount, status and the Stripe payment reference (never card numbers) | The user only. Admins read all | **Kept** as payment records: an account with bookings can't be deleted automatically |
| `ticket_alerts` | Email addresses from "Notify me" ticket alerts (World Cup era, migration 023) | Anyone can add one; only admins read | Not removed automatically: should be cleared (see TODO) |

### Group trips (members only, migration 015)

The tables are `trips`, `trip_members`, `trip_experiences`, `trip_experience_votes`, `trip_budget_contributions` and `trip_activity`.

- Access is checked by the functions `is_trip_member`, `is_trip_admin` and `is_trip_owner`.
- People join through a share token, made stronger in migration 025.

### Partners (admin review queue)

| Table | What it holds |
|---|---|
| `operator_submissions` | "List your experience" forms |
| `experience_claims` | "Claim this listing" requests. `get_experience_for_claim` supplies the limited listing data the claim form needs |
| `guide_applications` | "Become a guide" applications |
| `ad_contracts` | Advertising contracts: tier, status, contract text (migration 028) |

People can send these forms without signing in. Only admins read the full queues; a signed-in claimant can also read their own `experience_claims` rows (migration 014).

### Operations (server only, never readable from the browser)

| Table | What it holds |
|---|---|
| `ai_client_usage`, `ai_daily_usage` | AI limits: a hashed visitor id and call counts. Rows are deleted after 2 days (migration 039) |
| `itinerary_generation_log` | Itinerary rate limit, 8 per user per hour (migration 029) |
| `place_photo_cache`, `place_photo_budget` | Short-lived Google photo links and the daily spending cap (migration 033) |
| `keepalive` | Daily heartbeat row so the free Supabase project doesn't pause (migration 030) |

## Functions worth knowing

| Function | What it does |
|---|---|
| `is_admin()` | Checks `profiles.role`. Used in policies and safe to call without signing in |
| `protect_profile_role` (trigger) | Stops anyone but an admin from changing a role |
| `admin_get_users()` / `admin_delete_user(uuid)` | Admin → Users. Deleting removes reviews and then the auth user, which removes everything linked to it. It refuses when the user has bookings |
| `take_ai_call(...)` | Uses up one AI call: per-visitor window plus a daily cap |
| `take_photo_budget(...)` | Reserves one paid Google photo call |
| `get_recommendations`, `update_experience_rating`, `keepalive_ping` | Helpers |

## Values with special meaning

| Value | Meaning | Always display it with |
|---|---|---|
| `price_per_person = 0` | price unknown (not free) | `priceInfo()` |
| `rating` / `review_count` | Vtopia's own reviews, 0 until there are some | `displayRating()` |
| `google_rating` / `google_review_count` | the real public rating | `displayRating()` |
| `is_active = false` | hidden, but kept (for example, listings in other cities) | |
| `link_status` | result of the last link check (`ok`, `broken` or unverified) | |

## Changing the schema

Rules for migrations are in [CONTRIBUTING.md](../CONTRIBUTING.md#database-changes).

The quickest way to see a table's exact columns is **Supabase Dashboard → Table Editor**. You can also search the migrations, for example `grep -n "experiences" supabase/migrations/*.sql`.
