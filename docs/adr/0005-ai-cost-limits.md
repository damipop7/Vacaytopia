# 0005: AI calls have per-visitor limits and daily caps

**Status:** Accepted (December 2026, PR #92, migration 039)

## Context
Several AI functions can be called without signing in. A single script could have run up an unlimited Anthropic bill.

## Decision
- **Every function that calls Claude runs `takeAiCall()` first, except `generate-itinerary`** (below). It enforces two things:
  - a per-visitor limit within a time window
  - a daily cap for the whole site
- **The defaults are in `DEFAULT_LIMITS`.** Any of them can be overridden with a secret, with no code change.
- **The exception: `generate-itinerary`** requires sign-in and allows 8 per user per hour (`itinerary_generation_log`, migration 029). It has **no site-wide daily cap** and no secret to change its limit, so many accounts together could still exceed the budget. Adding `takeAiCall()` to it is on the TODO list.
- **Prompts are injection-hardened:**
  - Visitor text goes in the user turn, not the system prompt.
  - Output is checked against an expected shape (AI search uses a strict schema).
- **The model is Claude Haiku**, cheap and fast enough for these tasks.

## Consequences
- `aiLimits.test.js` fails if a new function that calls Claude has no limit (it accepts `generate-itinerary`'s own per-user limit).
- On a very busy day, AI features show "busy" instead of costing more. Watch `ai_daily_usage`.
