# Data inventory

A record of what personal data Vtopia handles, where it's kept, who processes it and how long it stays. This is the factual basis for the Privacy Policy (`src/pages/PrivacyPage.jsx`). **Update this file and the policy in the same PR** whenever a feature changes what is collected.

> This is an engineering record, not legal advice. Have a lawyer review the Privacy Policy and Terms before taking payments at scale or expanding to the EU or UK.

## Stored in Vtopia's database (Supabase, US East)

| Data | Source | Purpose | Kept until |
|---|---|---|---|
| Email, hashed password (or Google sign-in id) | Sign-up | Account and sign-in | Account deleted |
| First and last name, avatar | Profile | Shown on reviews the user writes | Account deleted |
| Interest quiz answers (`quiz_results`) | The user | Recommendations | Account deleted |
| Saved places (`wishlists`) | The user | The Saved list and recommendations | Account deleted |
| Places marked "Been here" + loved it / not for me (`experience_visits`, migration 044) | The user, by tapping the button (never location tracking) | For You feed: hides places you've been, favors ones like places you loved | Account deleted, or un-tapped |
| Saved itineraries | The user | Coming back to a plan | Account deleted |
| Group trips, membership, votes, budget contributions | The user and their trip mates | Trip planning | Account deleted (trips they created stay for the other members, with the creator removed) |
| Reviews (stars and text) | The user | Shown publicly with first and last name | Account deleted |
| Bookings: contact name, contact email, contact phone, special requests, amount, status, Stripe payment id | The user | Fulfilling the booking, refunds, tax | **7 years** (financial records). This blocks automatic account deletion |
| Partner forms: name, email, phone, business details, guide bio and links | Venues and guides | Reviewing applications | Until handled. Delete on request |
| Ticket-alert emails | "Notify me" (World Cup era) | Ticket news | **Clear them out**: that feature has ended (see TODO) |
| AI limit counters: salted hash of IP or user id | Automatic | Abuse and cost protection | **2 days** |
| Itinerary rate-limit log | Automatic (signed-in users) | Limiting to 8 an hour | Rolling, kept short |

## Stored only in the visitor's browser (never sent to Vtopia)

| Key | Storage | What |
|---|---|---|
| `vtopia_browse_state` | session | Search, filters, sort and scroll position on Browse (expires after 6 hours) |
| `vtopia_feed_session` | session | What was seen or skipped in For You |
| `vtopia_active_itinerary` | session | The itinerary being viewed |
| `vtopia_onboarding_shown`, `vtopia_onboarding_interests`, `vtopia_gate_dismissed`, `vtopia_oauth_from` | session | Flow flags |
| `vtopia_persona` | local | Answers from the welcome popup |
| `vtopia_local_favs` | local | Favorites saved before signing in |
| `vtopia_cosave_session` | session | Places saved during this visit, for "also saved" suggestions |
| `vtopia_cosave` | local | Groups of places saved together, the last 200 visits at most (ids only, no names or times). Stays until browser data is cleared; never sent to a server |
| `vtopia_map_theme`, `vtopia_locale` | local | Dark map, language |
| Supabase sign-in session | local | Staying signed in |
| Near Me location | memory only | Used once for distance, never saved |

Vtopia uses **no advertising or tracking cookies** and no third-party analytics.

## Processors (third parties that receive data)

| Service | What it receives | Why |
|---|---|---|
| **Supabase** (US) | Everything in the database table above | Database, sign-in, functions |
| **Vercel** | IP address and request logs | Hosting |
| **Stripe** | Card details (entered on Stripe's form; Vtopia never sees them), amount, email | Payments |
| **Anthropic** (Claude) | Search text, chat messages, quiz answers for itineraries, listing details | AI search, concierge, itineraries, "About" blurbs. Sent through the API, which by default isn't used to train models |
| **Google** | Google sign-in. Listing ids for photos. Visitors' browsers fetch fonts from Google Fonts (IP address) | Sign-in, photos, fonts |
| **Resend** | Recipient email and message | Transactional email |
| **Sentry** | Error reports: page URL, browser. Page-load and navigation timings, with the page address, for 20% of visits (`tracesSampleRate`) | Fixing bugs (only when configured) |
| **Formspree** | Email address | Newsletter sign-up on the home page |
| **OpenFreeMap** | The visitor's IP address (map tiles) | 3D map |
| **OpenWeather** | City coordinates only | Weather widget (when configured) |

## Rights

| Request | How it's handled | Deadline |
|---|---|---|
| **Access / portability** | Profile → Account → **Download my data** (JSON file). "List an experience" forms aren't linked to an account: by email | instant / 30 days |
| **Deletion** | Profile → Account → **Delete account** (migration 043). With bookings, handled by hand by email | instant / 30 days |
| **Correction** | Edit the profile, or email privacy@vtopia.world | 30 days |
| **Anything else** | Email privacy@vtopia.world | 30 days |

## Open items

- **Delete the old `ticket_alerts` emails.**
- **Make sure `privacy@`, `support@` and `hello@` forward to a real inbox** (ImprovMX catch-all).
- **Tell visitors before Vtopia adds:** analytics, advertising pixels, or any new processor.
- **Visitors under 13:** the Terms require users to be 18 or older; never knowingly collect data from children under 13.
