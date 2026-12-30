# 0005: Every AI call has a per-visitor limit and a daily cap

**Status:** Accepted (December 2026, PR #92, migration 039)

## Context
Several AI functions can be called without signing in. A single script could have run up an unlimited Anthropic bill.

## Decision
- **Every function that calls Claude runs `takeAiCall()` first.** It enforces two things:
  - a per-visitor limit within a time window
  - a daily cap for the whole site
- **The defaults are in `DEFAULT_LIMITS`.** Any of them can be overridden with a secret, with no code change.
- **`generate-itinerary` requires sign-in** and allows 8 per user per hour.
- **Prompts are injection-hardened:**
  - Visitor text goes in the user turn, not the system prompt.
  - Output is checked against an expected shape (AI search uses a strict schema).
- **The model is Claude Haiku**, cheap and fast enough for these tasks.

## Consequences
- `aiLimits.test.js` fails if a new function that calls Claude has no limit.
- On a very busy day, AI features show "busy" instead of costing more. Watch `ai_daily_usage`.
