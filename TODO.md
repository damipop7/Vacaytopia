# Vtopia — things to do

One list for everything: bugs, security, features, workflows, research.
**How it works:** top of each section = do first. When a PR fixes something, the
same PR moves the line to **Done** with its PR number. Status tags:
`[open]` not started · `[wip #PR]` in a PR · `[you]` needs Dami (merge, deploy, decision, account).

Last updated: 2026-12-25

---

## 🔥 Now
- `[you]` **Social videos:** watch the 3 pilots on the review page and reply **post** / **keep editing**; send the TikTok and Instagram handles; connect a free scheduler (Buffer) when ready.

## 🐛 Bugs
- `[open]` Messy menu text on a few listings (The Brick add-on lines, some JINYA descriptions shown as dish names): re-read them in a session.
- `[open]` 17 dead venue websites (`validateLinks.ts` report).

## 🔒 Security
1. `[you]` **Run migrations 041 + 042 in the Supabase SQL Editor** (Windows Smart App Control now blocks the Supabase CLI here). Itineraries: anyone could list all 32 saved plans (owner id, dates, budget, interests) and insert rows. Migration 041 drops the open policies; share links read one plan via `get_shared_itinerary()` (no user id).
2. `[open]` Spam protection on public forms (operator_submissions, guide_applications, ticket_alerts).
3. `[open]` Content-Security-Policy header (Vercel).
4. `[open]` Audit indexes + RLS policies with per-row subqueries.

## ✨ Features
- `[open]` **Menus, step 3 (free):** read the 89 photo/PDF menus in a Claude Code session (`fetchMenus.ts --export` / `--import`).
- `[open]` Perf: slim Browse `select('*')` to the columns cards use; re-run PageSpeed.
- `[open]` Cuisine filter: run the Google Places cuisine backfill (~594 calls, costs money; needs a yes), then add a Browse chip.
- `[open]` Itinerary as the product: real travel times between stops, "return to my itinerary" without regenerating.
- `[open]` Flights + lodging through affiliates (IDs in `affiliates.config.js` still unset).
- `[open]` Service layer: trip confirmation email (Resend), cancellation rules, support inbox.
- `[you]` Switch AI chat from Claude Haiku 4.5 to Haiku 5.5 (~10× cheaper, slightly different voice)?

## ⚙️ Workflows to build
- `[open]` **Social short-video pipeline** (built in #97; next: weekly ideas, scheduler, Monday report) — `marketing/`, plan in the Social Media Manager doc: Brain folder → weekly ideas from live data → script → Remotion render → review page → you say **post** / **keep editing** → scheduler → Monday report.
- `[open]` **Weekly AI check:** ask ChatGPT / Claude / Gemini / Perplexity 20–50 KC travel questions; log whether Vtopia is named and which sites are cited.
- `[open]` **Campaign IDs:** `?c=VT014` on every shared link, read at signup.
- `[open]` Monthly data refresh: new places (`listenBuzz` → `discoverExperiences --list`), menus (`fetchMenus --refresh`), link check.
- `[open]` Monday metrics memo (signups, AI calls vs caps, photo budget, top listings).

## 🔬 Research / ideas (from the "Marketing Engineer" guide, 2026-12-24)
- App-growth ideas for a free web app (from the App Growth Skills topics, 2026-12-26): see the Social Media Manager doc; top 3 = save-to-account nudge at the moment of value, "plan it with friends" invite from a finished itinerary, win-back email when a saved trip is near.
- Free tool: **"What will dinner cost?"** calculator from real menu prices.
- Answer pages: "Best BBQ in KC under $20", "Free things to do in KC this weekend" (the pages AI assistants cite).
- "How did you first hear about us?" optional box at signup (one answer, no tracking).
- Vtopia **Brain** folder (customers, voice, offers, opinions, failed) for every agent that writes.
- Partners: KC bloggers/creators and hotels whose guests ask "what should we do?"
- Later: premium concierge tier, native apps, more cities one at a time.

---

## ✅ Done (recent)
- #104 New logo D4a (dotted-v trip route; compass → KC skyline → palm): header/footer/modals use the plain route mark + DM Sans "Vtopia" wordmark (always a capital V: utopia + V for vacation; copy fixed site-wide) (accessible name "Vtopia"); favicon, app icons, link-preview image replaced (all were Vite's purple bolt); brand is city-free ("Explore like a local", titles/manifest; "Now in Kansas City" only as availability) since more cities are planned; old purple `generateAssets.ts` removed; `scripts/brandAssets.mjs` regenerates them
- #102 Free tags, round 2: Johnson County Museum + Benton Home → paid (migration 042); Truman Site, Shawnee Mission, Grinter Place, Clay County Museum checked and free
- #101 Polish: modal logo shows the "v", globe fades in facing KC (no Africa jump), dark globe loader, "any city"/Airbnb-/Expedia-style copy removed, lint 0 warnings; itinerary "Top places" cards now show real rating/price/photo, ranked by review-weighted rating, honest heading
- #100 Itineraries private: share links read one plan via `get_shared_itinerary()` (migration 041 pending)
- #99 Ranking weighted by review count (a 5.0 from 4 reviews no longer tops Browse); "Top Rated" sort fixed (it sorted by Vtopia's own rating, 0 for all); homepage picks need 50+ reviews
- #98 Browse honesty: fake hotel ad removed; AI search keeps "cheap" honest (unpriced $$$$ places dropped), no "0 experiences" while typing, full-width search on phones; migration 040 applied: 18 wrong free tags fixed
- #97 Social video pipeline + 3 pilots
- #96 Homepage shows every Vtopia function · #95 TODO.md · #94 AI key hotfix
- #93 Honest prices: no more fake "Free"; menu ranges and Google price levels
- #92 Rate limits + daily caps on every AI function (migration 039 applied, functions deployed)
- #91 Free menus from restaurants' own websites (268 saved, 5,112 items)
- #90 Removed made-up OSM ratings; rank by Google rating
- #89 Personal files out of git; fake admin password gate removed
- #88 Click to enlarge photos
- #87 Admin policy hardening · #86 Profiles private · #85 Admin set role / delete user
- place-photo function: fresh Google photos with a daily budget
