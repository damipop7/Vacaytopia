# Edge functions

These are Deno functions in [`supabase/functions/`](../supabase/functions/). Code they share is in `_shared/`:
- `aiLimits.ts`: AI limits
- `placePhoto.ts`: the photo logic
- `publicKey.ts`: accepts the site's public key
- `searchVocab.ts`: the vocabulary for AI search

The functions the site calls send CORS headers for `vtopia.world`, `www.vtopia.world` and localhost. **CORS is not access control:** it only stops other websites' pages from reading the reply, and anyone can still call a function directly. Who may call a function is decided by the checks in the table below (public key, sign-in, admin role, Stripe signature, rate limits). Two exceptions on CORS: `place-photo` allows any origin, because it is an image URL, and `stripe-webhook` is called by Stripe's servers and trusts only Stripe's signature. Anything built into an email (HTML) is escaped.

## Reference

| Function | Who can call it | What it does | External services | Limits |
|---|---|---|---|---|
| `nl-search` | anyone | Turns a sentence into Browse filters. Never reads the database, and never stores or logs the query | Claude Haiku | 30 per 10 min per visitor, 2,000 a day for the whole site |
| `experience-chat` | anyone | Concierge chat on a listing page | Claude Haiku | 20 per 10 min, 1,000 a day |
| `personalize-experience` | signed-in user | The "About this experience" blurb | Claude Haiku | 30 per hour, 1,000 a day |
| `generate-itinerary` | signed-in user | Multi-day itinerary, streamed | Claude Haiku | 8 per user per hour |
| `create-payment-intent` | signed-in user | Creates the Stripe PaymentIntent after checking the booking is the caller's | Stripe | |
| `stripe-webhook` | Stripe only (signature checked) | Confirms the booking once the amount matches, then emails the guest | Stripe, Resend | |
| `place-photo` | anyone (it's used as an image URL) | Redirects to a fresh Google photo link, or returns 404 | Google Places | `PHOTO_DAILY_CAP`, default 300 paid calls a day |
| `review-submission` | admin | Approves or rejects an operator submission and emails the operator | Resend | |
| `operator-report` | admin | Emails an operator their monthly bookings and rating | Resend | |
| `generate-ad-contract` | admin | Writes an ad contract (starter, featured or premium) | Claude Haiku | 20 per hour, 100 a day |
| `send-ad-contract` | admin | Emails the contract | Resend | |

Each AI limit can be changed without a code change by setting a secret such as `AI_NL_SEARCH_DAILY_CAP` or `AI_EXPERIENCE_CHAT_PER_CLIENT`. When a limit is reached, the function returns a "busy" error and the page shows a friendly message instead of an AI answer.

`src/tests/aiLimits.test.js` fails if a function that calls Claude doesn't have a limit.

## Deploying

```bash
supabase functions deploy <name>                     # most functions
supabase functions deploy place-photo --no-verify-jwt
supabase functions deploy stripe-webhook --no-verify-jwt
supabase secrets set NAME=value
```

`--no-verify-jwt` is only for the two functions that get calls without a Supabase sign-in token: image requests (`place-photo`) and Stripe (`stripe-webhook`).

If the Supabase CLI is blocked on Windows, see [operations/runbook.md](operations/runbook.md#supabase-cli-blocked-on-windows).

## Adding a function

1. Create `supabase/functions/<name>/index.ts`. Copy the CORS allow-list from an existing function.
2. If it calls Claude:
   - Call `takeAiCall()` before the API call.
   - Add defaults to `DEFAULT_LIMITS`.
   - Keep visitor text out of the system prompt.
3. If it uses the service-role key, check who the caller is (`auth.getUser`, and the role for admin functions) before doing anything.
4. Add tests:
   - logic in `src/tests/`
   - optional live tests in `src/tests/live/`, which skip when `VITE_TEST_USER_JWT` is missing
5. Add it to the table above.
