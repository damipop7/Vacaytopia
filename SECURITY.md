# Security policy

## Reporting a vulnerability

Please report security problems **privately**. Do not open a public issue.

1. **Preferred:** use GitHub's private reporting. Go to the repository's **Security** tab, then **Report a vulnerability**.
2. **Or:** email **support@vtopia.world** with the subject line `SECURITY`.

Please include:
- what you found and where (a URL, file or edge function name)
- the steps to reproduce it
- what an attacker could do with it

| What | When |
|---|---|
| We confirm we received it | within 3 business days |
| First assessment | within 7 days |
| Fix for a critical issue | as soon as possible, usually within 14 days |

We will credit you when the fix ships, unless you'd rather we didn't.

## Scope

**In scope:**
- `vtopia.world` and `www.vtopia.world`
- the Supabase edge functions in `supabase/functions/`
- the database security rules (row-level security policies) in `supabase/migrations/`

**Out of scope:**
- denial-of-service or volume testing
- social engineering
- physical attacks
- reports from automated scanners with no working proof

**Third-party services** (Supabase, Stripe, Vercel, Google, Anthropic, Resend, Sentry): report problems in their platforms to them directly.

## Safe harbor

We won't take legal action over good-faith research that stays within these limits:
- Only touch your own test accounts and data.
- Don't access, change or keep other people's data.
- Don't degrade the service.
- Give us reasonable time to fix the problem before you disclose it.

## How Vtopia is protected

So researchers know what is intended behavior:

- **Row-level security** is on for every table, so each database query only returns the rows a user is allowed to see:
  - Profiles are private: you read only your own row (migration 035).
  - Only admins can change a user's role (migration 034).
  - Itineraries are readable only by their owner (migration 041).
- **Payments:**
  - `create-payment-intent` checks that the booking belongs to the person paying.
  - `stripe-webhook` checks the Stripe signature and the amount.
- **AI functions** have limits per visitor and a daily cap for the whole site (migration 039). Visitors are identified only by a salted hash, which is deleted after 2 days.
- **Google photos** are served through `place-photo`, which has a daily spending cap. Google links are never stored.
- **Secrets** are kept in Supabase function secrets. The browser only ever gets the public anon key and the Stripe publishable key.

The full history of security fixes is in [CHANGELOG.md](CHANGELOG.md). Open security items are listed in [TODO.md](TODO.md).
