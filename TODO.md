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
1. `[you]` **Run migration 042 in the Supabase SQL Editor** (Windows Smart App Control blocks the Supabase CLI here). 041 is applied and verified 2026-12-27: the public key lists no itineraries; share links use `get_shared_itinerary()`.
2. `[open]` Spam protection on public forms (operator_submissions, guide_applications, ticket_alerts).
3. `[open]` Content-Security-Policy header (Vercel).
4. `[open]` Audit indexes + RLS policies with per-row subqueries.
5. Migration 043 (`delete_my_account()`) applied by Dami 2026-12-31. `[you]` **Run migration 044** (`experience_visits`, Feed "Been here") before merging #118.
6. `[open]` Clear the World Cup-era `ticket_alerts` emails (feature ended; nothing deletes them).
7. `[you]` Have a lawyer review the Privacy Policy and Terms before taking payments at scale (`docs/legal/data-inventory.md` is the fact sheet).
8. `[open]` **`generate-itinerary` has no site-wide daily AI cap** (only 8 per user per hour): add `takeAiCall()` + a `DEFAULT_LIMITS` entry like the other Claude functions (ADR 0005). Needs a function deploy.

## ✨ Features
- `[open]` **UI cleanup, part 3 (Home layout):** 2–3 written directions for approval before building; one obvious primary action.
- `[open]` **UI cleanup, part 4 (motion):** respect prefers-reduced-motion on the globe, map and card hover lifts (only 3 files do now).
- `[you]` Browse filters in the URL (shareable searches; not personal data) or keep them tab-only (#109)?
- `[you]` **Ad tiers promise placements that aren't built:** Admin → Ad contract describes "priority listing", "homepage spotlight/hero", "category #1 pin", newsletter and social post, but Browse and Home never look at `is_sponsored`/`is_featured`. Decide: build sponsored placement (clearly labeled, never in Top Rated) or change the tier text before selling any. Partner docs now say badge only.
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
- Design refs (X post, 2026-12-27): after the logo is picked, write our own `DESIGN.md` brand guide (colors, type, logo use, tone) for every page and video to follow — styles.refero.design shows the format; use it for structure, never copy another product's look. Polish CTAs and the footer with cta.gallery / footer.design as inspiration. Skip shader libraries (the 250 KB first-load budget and the globe already cover the 'wow').

## ✅ Done (recent)
- #118 Feed "Been here": button on For You cards + "Loved it / Not for me" prompt, synced per account (migration 044 `experience_visits`, own-row RLS, cascades on account delete, in Download my data); the feed drops places you have been and ranks places like ones you loved first ("Because you loved X"); guests are asked to sign in; feed pool paged (was capped at 1,000). Privacy, Help, data inventory updated. `feedBeenHere*.test.jsx`
- #112 Privacy promises kept: Profile → Account has working Download my data (JSON of every personal table + this browser's Vtopia keys), Delete account (type DELETE; migration 043 `delete_my_account()`, blocked with an explanation when there are bookings or you're the only admin), Change email (Supabase confirmation) and Send reset link; fake toggles, Upgrade ★ and the "Full GDPR compliance" claim removed; Privacy page rewritten to match the site (all processors named, device-only data, retention, rights). Review fixes: last-admin check locks the admin rows (two admins deleting at once can't both pass), export adds trip places/votes/activity/budget contributions and guide profile (a test fails if a migration adds a user column that is neither exported nor explained), Privacy discloses Sentry page timings and booking contact name/email; Help, runbook and data inventory point to Profile → Account
- #114 CI: GitHub Actions runs lint + unit tests (no live tests, no secrets) on every PR and push to main; `ciWorkflow.test.js`. Optional: require the check in branch protection
- #115 Ad plans promise only what is built: generate-ad-contract tiers and the Admin summary = "Sponsored" badge on the listing card for 30/60/90 days, an explicit not-included line, "ranking is not for sale", no reports; AI prompt may not add deliverables. `adTiersHonest.test.js`. Needs `supabase functions deploy generate-ad-contract`. Prices unchanged: reset them with the marketing plan (Local $99 / Featured $299 / Launch $599 proposed)
- #116 UI cleanup part 2: no Sparkles icons (Plan = route, feed = thumbs up, AI search = enter/message icons); Browse header paragraph moved to Help; How it works without emoji and with current copy; "Everything in one place" is one compact row per feature on phones (previews, tags, long text from sm up), hero tile flat blue. `uiCleanup.test.jsx`
- #117 Filters in the URL and the tab: Browse and the 3D map write category, sort, price, rating, area, vibes, open now, today and budget to the address (shareable; typed/AI search text never), sessionStorage keeps search text, depth and scroll; fixes Home category buttons (`/browse?category=` was ignored); 3D map gets price, rating and open-now filters; 3D map data is paged (was capped at 1,000 rows). `filtersUrlAndMap.test.jsx`
- #113 UI cleanup part 1 (shared pieces): `navy` Tailwind token replaces the hand-typed #0D1B3E in 195 class names; one `SectionHeading` for Home sections (sentence-case label, readable blue on white instead of faint gold all-caps); listing cards show at most 2 tag chips, no "+N" chip, no ✦/✨ on badges. `uiCleanup.test.jsx`
- #111 Documentation: README, CONTRIBUTING, SECURITY, LICENSE (proprietary), PR template, `docs/` (architecture, development, data model, edge functions, deployment, runbook, 7 decision records, data inventory, product overview for investors, venue & guide guide), changelog caught up #10–#110; site: Help & FAQ page (`/help`, footer, sitemap), Terms add listing-information and AI sections; `docs.test.jsx` checks doc links, secrets and the name. Review fixes: migrations aren't all re-runnable (never re-run 001), generate-itinerary has no daily AI cap, CORS isn't access control, all 4 roles, sponsored_listings/menus access, booking contact fields + co-save keys in the data inventory, ad tiers = badge only, Help sends data requests to privacy@ until #112
- #110 Sort + filter: Browse gets price level (Free/$–$$$$), rating (4.0+/4.5+), neighborhood and vibe filters plus Most reviewed / Nearest / A–Z sorts (shared `src/lib/experienceFilters.js`, one `FilterPanel` for sidebar + phone drawer, kept with the saved search); Price sort no longer puts unknown prices first; Saved list gets sort (recently saved, rating, price, A–Z) + category/price filters; 3D map gets a category filter. Review fixes: "Personalized for you" now obeys the filters (picked from the filtered list, so no matching card is hidden), Nearest falls back to Recommended when Near Me is off, the phone drawer stays open after a category pick
- #109 Browse keeps your search: typed or AI search, filters, "Show more" depth and scroll come back after opening a listing (sessionStorage, this tab only, 6 h); AI searches restore from saved filters with no second AI call
- #108 Videos round 3: upbeat lines (exclamations, faster 1.2×), af_sarah picked (default in tts.mjs); VT001 end card "Explore like a local.", end cards say "Free · Now in Kansas City"
- #107 Menu: Browse · For You · 3D Map · Interests · AI Itinerary (no sparkle icon); Interests shown to everyone (guests sign in first); Plan with Friends moved to the account menu and the phone drawer
- #106 3D map dark mode: Light/Dark chip, starts from the device setting, choice kept on the device only; OpenFreeMap dark tinted Vtopia navy, buildings/pins/controls recoloured; camera stays put on switch
- #105 Upbeat voice round: 13 Kokoro voices (9 new) read a punchier line at speed 1.2 (`node samples.mjs hype`) for picking a livelier video voice
- #104 New logo D4a (dotted-v trip route; compass → suitcase → palm): header/footer/modals use the plain route mark + DM Sans "Vtopia" wordmark (always a capital V: utopia + V for vacation; copy fixed site-wide) (accessible name "Vtopia"); favicon, app icons, link-preview image replaced (all were Vite's purple bolt); brand is city-free ("Explore like a local", titles/manifest; "Now in Kansas City" only as availability) since more cities are planned; old purple `generateAssets.ts` removed; `scripts/brandAssets.mjs` regenerates them
- #103 Videos round 2: Kokoro voice (free, local) replaces Windows Zira, tighter pacing, "Vtopia" always said vee-TOH-pee-uh (`marketing/video/pronounce.mjs`); logo concepts canvas
- #102 Free tags, round 2: Johnson County Museum + Benton Home → paid (migration 042); Truman Site, Shawnee Mission, Grinter Place, Clay County Museum checked and free
- #101 Polish: modal logo shows the "v", globe fades in facing KC (no Africa jump), dark globe loader, "any city"/Airbnb-/Expedia-style copy removed, lint 0 warnings; itinerary "Top places" cards now show real rating/price/photo, ranked by review-weighted rating, honest heading
- #100 Itineraries private: share links read one plan via `get_shared_itinerary()` (migration 041 applied 2026-12-27)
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
