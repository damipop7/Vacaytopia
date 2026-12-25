# Vtopia — things to do

One list for everything: bugs, security, features, workflows, research.
**How it works:** top of each section = do first. When a PR fixes something, the
same PR moves the line to **Done** with its PR number. Status tags:
`[open]` not started · `[wip #PR]` in a PR · `[you]` needs Dami (merge, deploy, decision, account).

Last updated: 2026-12-24

---

## 🔥 Now
- `[you]` **Merge PR #94 and redeploy `experience-chat` + `nl-search`.** AI chat and AI search have been failing on the live site since the #92 redeploy: the functions got Supabase's new public key, the site still sends the old one.
- `[open]` **Homepage: show everything Vtopia does** (travel agent, AI search, menus, booking, group trips, guides, for businesses) in an appealing way.
- `[you]` **Social videos:** watch the 3 pilots on the review page and reply **post** / **keep editing**; send the TikTok and Instagram handles; connect a free scheduler (Buffer) when ready.

## 🐛 Bugs
- `[open]` **Fake sponsored card on Browse:** "Stay close to the action · Exclusive vtopia hotel rates… View Deal" is hard-coded and the button does nothing. Remove it (or wire a real offer).
- `[open]` **AI search shows "0 experiences" while typing** (before Enter, the box filters by name). Don't name-filter long sentences, or wait for Enter.
- `[open]` **AI search ignores "cheap" for unpriced places:** "cheap date night" ranks 1587 Prime (steakhouse) near the top, because listings with no price pass the max-price filter. Use Google price level when there's no price.
- `[open]` **Wrong "free" tags:** WWI Museum, Powell Gardens and Overland Park Arboretum are `cultural_free`/`outdoor_free` but charge admission. Audit the 157 free-tagged listings.
- `[open]` Mobile Browse search box is narrow and cuts off the typed text.
- `[open]` Browse ranks tiny places first: raw Google rating puts a 5.0 with 4 reviews above Joe's KC with thousands. Use a review-count-weighted (Bayesian) score.
- `[open]` Messy menu text on a few listings (The Brick add-on lines, some JINYA descriptions shown as dish names): re-read them in a session.
- `[open]` 17 dead venue websites (`validateLinks.ts` report).
- `[open]` 4 lint warnings (React hook dependencies).
- `[open]` Polish: "topia" logo in the modal, globe faces Africa on load, white loading circle.
- `[open]` Homepage fake stats, multi-city copy and "Airbnb-style" wording.
- `[open]` Shared `/itinerary/:id` links may show "not found" to other people (owner-only RLS). Decide what a shared plan exposes (see Security #1).

## 🔒 Security
1. `[open]` Itineraries: drop the dashboard policies "Public can read itineraries by id" and "Anyone can insert itineraries" → unguessable share token.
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
- `[wip #97]` **Social short-video pipeline** (`marketing/`, plan in the Social Media Manager doc; 3 pilots rendered): Brain folder → weekly ideas from live data → script → Remotion render → review page → you say **post** / **keep editing** → scheduler → Monday report.
- `[open]` **Weekly AI check:** ask ChatGPT / Claude / Gemini / Perplexity 20–50 KC travel questions; log whether Vtopia is named and which sites are cited.
- `[open]` **Campaign IDs:** `?c=VT014` on every shared link, read at signup.
- `[open]` Monthly data refresh: new places (`listenBuzz` → `discoverExperiences --list`), menus (`fetchMenus --refresh`), link check.
- `[open]` Monday metrics memo (signups, AI calls vs caps, photo budget, top listings).

## 🔬 Research / ideas (from the "Marketing Engineer" guide, 2026-12-24)
- Free tool: **"What will dinner cost?"** calculator from real menu prices.
- Answer pages: "Best BBQ in KC under $20", "Free things to do in KC this weekend" (the pages AI assistants cite).
- "How did you first hear about us?" optional box at signup (one answer, no tracking).
- Vtopia **Brain** folder (customers, voice, offers, opinions, failed) for every agent that writes.
- Partners: KC bloggers/creators and hotels whose guests ask "what should we do?"
- Later: premium concierge tier, native apps, more cities one at a time.

---

## ✅ Done (recent)
- #94 hotfix written: AI functions accept both public keys *(waiting on merge)*
- #93 Honest prices: no more fake "Free"; menu ranges and Google price levels
- #92 Rate limits + daily caps on every AI function (migration 039 applied, functions deployed)
- #91 Free menus from restaurants' own websites (268 saved, 5,112 items)
- #90 Removed made-up OSM ratings; rank by Google rating
- #89 Personal files out of git; fake admin password gate removed
- #88 Click to enlarge photos
- #87 Admin policy hardening · #86 Profiles private · #85 Admin set role / delete user
- place-photo function: fresh Google photos with a daily budget
