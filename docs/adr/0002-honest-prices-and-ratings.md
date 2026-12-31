# 0002: Honest prices and ratings

**Status:** Accepted (December 2026, PRs #90, #93, #98, #99, #102, #110)

## Context
- **Ratings:** an old function (`sync-osm-places`) made up ratings.
- **Prices:** `price_per_person = 0` was displayed as "Free" for hundreds of paid places, so visitors were misled.

## Decision
- **Prices:**
  - `price_per_person = 0` means **unknown**.
  - Always label a price with `priceInfo()`. It uses, in order:
    1. "Free", only for free categories or a `free` tag
    2. the menu range
    3. the price tier
    4. nothing
- **Ratings:**
  - Vtopia's own `rating` is 0 until Vtopia has reviews. The public rating is `google_rating`.
  - Display it with `displayRating()`.
  - Rank with a review-weighted score (`rankScore`), so a 5.0 with 2 reviews doesn't beat a 4.7 with 2,000.
- **Sorting and filtering:**
  - Unknown prices and ratings sort **last**.
  - Filtering by price or rating leaves unknowns out.
- **Never fill a gap with a guess.**

## Consequences
- `honestPrices.test.jsx` and `honestRatings.test.jsx` guard this.
- Some cards show no price. That's accepted: it beats a wrong one.
