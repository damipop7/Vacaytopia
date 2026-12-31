# 0007: Free, permitted data sources only

**Status:** Accepted (December 2026, PRs #62, #84, #91)

## Decision
- **Listings** come from:
  - the Google Places API (paid, within its terms)
  - venues' own websites, respecting robots.txt and waiting 1 second between requests
  - OpenStreetMap
  - public RSS feeds, for "buzz"
- **Menus** come only from the restaurant's own site. Photo or PDF menus are linked, not copied.
- **Never scraped:** Yelp, DoorDash, Grubhub or any social network. Their terms forbid it.
- **From reviews, only derived results are stored** (tags, sentiment), never review text or reviewer names.

## Consequences
Coverage grows more slowly, but every source is legal to use and can be explained to a partner.
