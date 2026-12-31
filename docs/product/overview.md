# Vtopia: product overview

*For investors, accelerators and startup programs. Last updated: December 2026.*

> **Explore like a local.** Vtopia is a free guide and planner for local experiences: where to eat, drink, go out and explore, with AI that plans the day for you. Now in Kansas City.

## The problem

- **Visitors juggle many apps** for reviews, maps, menus, tickets and group chats, and still end up at tourist traps.
- **Locals miss what's new** in their own city.
- **Small venues can't reach either group** without paying for expensive ads on platforms that bury them.

## What Vtopia does

| For visitors | For venues and guides |
|---|---|
| **Browse** about 1,300 vetted local places, with honest prices and ratings, filters (price, rating, neighborhood, vibe, open now) and sorting | **List** an experience, or **claim** an existing listing |
| **AI search:** "cheap date night with live music" becomes the right filters | **Monthly reports** on bookings and ratings |
| **For You:** a swipeable feed that learns what you like during the visit | **Advertising:** a Sponsored badge today; Browse placement and a homepage spotlight are planned |
| **3D map** of neighborhoods, with light and dark modes | **Become a guide:** apply to host experiences |
| **AI itinerary:** a day-by-day plan with travel times and the next step for every stop | |
| **Plan with friends:** shared trips, voting, budget and calendar | |
| **Book** experiences that need a ticket or reservation | |

## Why it's different

1. **Honest by design.**
   - Unknown prices are never shown as "Free", and ratings are never made up.
   - Listings come from Google Places, the venues' own websites and public feeds.
   - Nothing is scraped from platforms that forbid it.
2. **Private by default.**
   - Browsing behavior stays in the visitor's browser.
   - Vtopia stores only what people give on purpose and never sells data.
   - AI searches aren't stored.
3. **Local depth before breadth.**
   - One city done well: menus, vibe tags, neighborhood guides.
   - The pipeline adds a new city as a data job, not a rebuild.
4. **AI is the planner, not a gimmick.**
   - Claude turns intent into filters and plans, with cost caps on every call.

## How Vtopia makes money

| Stream | Status |
|---|---|
| **Booking service fee:** 15% included in the price shown | Built (Stripe) |
| **Venue advertising:** tiers starting at $299 a month | Built (contract pipeline), selling not started |
| **Affiliate links:** tours, tickets and stays through partner programs | Links built, partner IDs pending |
| **Premium planning / concierge** | Planned |

## Technology

- **App:** React and Vite, hosted on Vercel.
- **Backend:** Supabase (Postgres with row-level security, sign-in, edge functions).
- **AI:** Claude Haiku for search, chat and itineraries.
- **Payments:** Stripe.
- **Quality:** about 1,000 automated tests, plus security reviews in December 2026.
- **Cost:** running costs are small. Every paid API has a daily cap.

Details: [architecture.md](../architecture.md).

## Where we are

| | |
|---|---|
| Live | vtopia.world, Kansas City |
| Listings | about 1,300 active |
| Shipped | 110 pull requests since May 2026 (see [CHANGELOG.md](../../CHANGELOG.md)) |
| Team | founder-led, building with AI-assisted engineering |

**Traction (fill in before sharing):**
- monthly visitors
- sign-ups
- saved places
- itineraries generated
- bookings
- venue partners

Take them from the Vercel dashboard, Supabase table counts and Stripe. **Never estimate.**

## Roadmap

1. **Now:** the itinerary as the product. Every stop gets a next step and real travel logistics.
2. **Next:** flights and stays through affiliate partners rather than our own inventory, so Vtopia doesn't need seller-of-travel licenses.
3. **Then:** a service layer (trip confirmations, support, a paid concierge) and the first venue ad customers.
4. **Later:** more cities, one at a time, and native iOS and Android apps.

## Contact

hello@vtopia.world
