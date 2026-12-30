# 0004: Behavior data stays in the visitor's browser

**Status:** Accepted (September and December 2026)

## Context
Recommendation apps usually log everything a visitor does. Vtopia's owner prefers not to hold customer data that isn't needed: less to protect, less to leak, and an easier privacy promise.

## Decision
- **What a visitor does without choosing to share it stays in their browser** and is never sent to the database. That covers:
  - time spent on cards, skips and swipes in the For You feed
  - location for Near Me
  - Browse state
- **It lives in `sessionStorage` or memory.** Browse state also expires after 6 hours.
- **Only what a visitor gives on purpose is stored:** account details, interest quiz answers, saved places, reviews, bookings, trips and itineraries they save.
- **AI search text is never stored or logged.**
- **AI limits identify a visitor only by a salted hash,** which is deleted after 2 days.
- **Settings on the device itself** (map theme, language) use `localStorage`.

## Consequences
- Recommendations start fresh each session apart from the quiz and saved places. That's accepted.
- Privacy policy and data inventory: [../legal/data-inventory.md](../legal/data-inventory.md).
