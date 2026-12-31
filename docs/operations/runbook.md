# Runbook

What to do when something goes wrong. Each entry lists the symptom, how to confirm it, and the fix.

## The site is down or blank

1. Check **Vercel → Deployments**. If the latest build failed, the previous one is still serving. If the latest build succeeded but broke the site, **Promote to Production** on the last good deploy.
2. Check **Sentry** for a spike in errors.
3. Check the Supabase status page. If the database is down, the site loads with empty lists.

## The database is paused ("project paused" / every request fails)

Supabase's free plan pauses a project after a stretch with no database activity.

- **Fix:** Supabase Dashboard → **Restore project**.
- **Prevention:** the GitHub Action `keep-supabase-alive.yml` writes a heartbeat every day at 12:17 UTC.
  - GitHub turns off scheduled workflows after 60 days with no commits. The workflow turns itself back on, but check **Actions** if a pause ever happens again.

## AI features say "busy" or don't answer

1. This is probably the daily cap. Look at `ai_daily_usage` in the SQL Editor:
   ```sql
   select * from ai_daily_usage order by day desc limit 10;
   ```
2. **Real traffic:** raise the cap with a secret such as `AI_NL_SEARCH_DAILY_CAP=4000`. No deploy is needed.
3. **Abuse:** leave the cap as it is. The per-visitor limits already slow it down.
4. **If no AI feature works at all:**
   - Check that the `ANTHROPIC_API_KEY` secret is set and has credit (Anthropic Console).
   - Check the function logs: Supabase → Edge Functions → *name* → Logs.

## Listing photos are missing (grey placeholders)

- **The daily photo budget may be used up.** Check:
  ```sql
  select * from place_photo_budget order by day desc limit 3;
  ```
  Photos come back the next day. You can also raise `PHOTO_DAILY_CAP` if the Google bill allows it.
- **`place-photo` may have been deployed without `--no-verify-jwt`.** Redeploy it with the flag.
- **The `GOOGLE_PLACES_API_KEY` secret may be wrong**, or the key may be restricted. Check Google Cloud Console.

## Payments fail

- **Stripe Dashboard → Developers → Webhooks:** look for failed deliveries to `stripe-webhook`.
- **The webhook secret may not match.** Set `STRIPE_WEBHOOK_SECRET` again to the value Stripe shows.
- **A booking is stuck on "pending" after a successful payment:** the webhook didn't confirm it. Fix the webhook, then resend the event from Stripe.

## Emails don't arrive

- **Resend → Logs:** look for bounces, or a domain that isn't verified.
- **Inboxes on `@vtopia.world`** (support, privacy, hello) need email forwarding (ImprovMX). If messages to them bounce, the catch-all rule is missing.

## Sign-in problems

- **"Check your inbox" never arrives:** this is Supabase Auth email. Check its rate limits and the email settings.
- **Google sign-in shows the wrong app name:** see [../google-oauth-fix.md](../google-oauth-fix.md).
- **A confirmation link fails:** links expire. The page offers "Go to sign in", and the visitor can ask for a new link.

## A venue's details are wrong (closed, wrong price, dead link)

- **Dead link:** `/admin/links`, or run `npx tsx scripts/validateLinks.ts`.
- **Wrong "Free" label:** fix the tags with a migration (see migrations 040 and 042). Never set `price_per_person` to a guess.
- **Closed permanently:** set `is_active = false`. Never delete the row.

## Someone asks for their data or account deletion

- **Until migration 043 and PR #112 are live,** both are handled by hand: export the user's rows from the tables in [../data-model.md](../data-model.md), or delete the user under Admin → Users.
- **After that, Download my data:** Profile → Account → **Download my data** gives the visitor a JSON file.
- **After that, Delete account:** Profile → Account → **Delete account**.
  - If they have bookings, it can't delete automatically: bookings are payment records.
  - In that case, reply within 30 days and remove what you can by hand.
- What we hold and how long we keep it is listed in [../legal/data-inventory.md](../legal/data-inventory.md).

## Supabase CLI blocked on Windows

Windows Smart App Control blocks `supabase.exe`, so it can't run on the owner's machine.

- **Keep Smart App Control on.** Run SQL in the Dashboard SQL Editor instead.
- **For function deploys**, use one of these:
  - a machine where the CLI runs
  - `npx supabase` from WSL
  - the Dashboard's function editor

## Security incident

1. **Contain it:** rotate the exposed key.
   - Supabase → Settings → API, or the provider's own dashboard.
   - Update the secret or the Vercel setting that uses it.
2. **Find out what was exposed:** check Supabase logs, Sentry, and the provider dashboards.
3. **Fix it** in a PR that includes a test, the same way as #85, #86 and #100.
4. **If visitors' personal data was exposed, tell them.** Depending on where they live, the law may require notice within 72 hours. Get legal advice.
5. Write a short summary in CHANGELOG.md.
