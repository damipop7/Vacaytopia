/**
 * Free social listening: which Kansas City places local media are talking
 * about this week, and which of them Vtopia doesn't list yet.
 *
 * Reads public RSS feeds (no API keys, no cost), then:
 *   1. counts mentions of existing active listings   → what's buzzing
 *   2. finds recurring names near venue words         → what's missing
 *
 * Output: a console report, plus (with --out) a JSON file of names, counts and
 * article links only. Article text is never saved. With --list-out it also
 * writes candidates in discoverExperiences.ts --list format, to review and
 * then run with --dry-run. Nothing is ever inserted automatically.
 *
 * Usage:
 *   npx tsx --env-file=.env scripts/listenBuzz.ts
 *   npx tsx --env-file=.env scripts/listenBuzz.ts --out scripts/data/buzz-report.json --list-out scripts/data/buzz-candidates.json
 *
 * Reddit is not included: it rate-limits automated readers (HTTP 429).
 */
import { createClient } from '@supabase/supabase-js'
import { writeFileSync } from 'node:fs'
import { parseFeed, findKnownMentions, findCandidates, toDiscoveryList, type FeedItem, type KnownPlace } from '../src/lib/buzz'

export const FEEDS: Array<{ name: string; url: string }> = [
  { name: 'Kansas City Magazine', url: 'https://kansascitymag.com/feed/' },
  { name: 'The Pitch (Food & Drink)', url: 'https://www.thepitchkc.com/category/food-drink/feed/' },
  { name: 'KCUR Food & Drink', url: 'https://www.kcur.org/food.rss' },
  { name: 'Visit KC blog', url: 'https://www.visitkc.com/blog/feed/' },
  { name: 'Flatland', url: 'https://flatlandkc.org/feed/' },
  { name: 'IN Kansas City', url: 'https://www.inkansascity.com/feed/' },
  { name: 'Here Kansas City', url: 'https://www.herekansascity.com/feed/' },
]

const args = process.argv.slice(2)
const opt = (name: string) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : undefined)
const OUT = opt('out')
const LIST_OUT = opt('list-out')
const MIN = Number(opt('min') ?? 2)

const SUPABASE_URL = process.env.VITE_SUPABASE_URL ?? ''
const ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY ?? ''
if (!SUPABASE_URL || !ANON_KEY) { console.error('VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY not set'); process.exit(1) }
// Read-only: the anon key sees active listings only, which is exactly what we compare against.
const supabase = createClient(SUPABASE_URL, ANON_KEY)

async function fetchFeed(f: { name: string; url: string }): Promise<FeedItem[]> {
  try {
    const res = await fetch(f.url, {
      headers: { 'User-Agent': 'VtopiaBuzz/1.0 (+https://www.vtopia.world)', Accept: 'application/rss+xml, application/xml, text/xml' },
      signal: AbortSignal.timeout(20_000),
    })
    if (!res.ok) { console.warn(`  ! ${f.name}: HTTP ${res.status}`); return [] }
    return parseFeed(await res.text(), f.name)
  } catch (err) {
    console.warn(`  ! ${f.name}: ${(err as Error).message}`)
    return []
  }
}

async function loadPlaces(): Promise<KnownPlace[]> {
  const out: KnownPlace[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from('experiences').select('id,title')
      .eq('is_active', true).eq('city', 'Kansas City').range(from, from + 999)
    if (error) throw error
    out.push(...(data ?? []))
    if (!data || data.length < 1000) return out
  }
}

const [feeds, places] = await Promise.all([
  Promise.all(FEEDS.map(fetchFeed)),
  loadPlaces(),
])
const items = feeds.flat()
console.log(`Read ${items.length} articles from ${feeds.filter(f => f.length).length}/${FEEDS.length} feeds · comparing against ${places.length} active listings\n`)

const mentions = findKnownMentions(items, places)
console.log(`BUZZING — listings mentioned (${mentions.length})`)
for (const m of mentions.slice(0, 25)) console.log(`  ${String(m.count).padStart(2)}× ${m.title}  ← ${m.articles[0].feed}: ${m.articles[0].title}`)

const candidates = findCandidates(items, places, MIN)
console.log(`\nNOT IN VTOPIA — names near venue words, ${MIN}+ articles or in a headline (${candidates.length}; noisy, review by hand)`)
for (const c of candidates.slice(0, 40)) console.log(`  ${String(c.count).padStart(2)}× ${c.name}  ← ${c.articles[0].title}`)

if (OUT) {
  writeFileSync(OUT, JSON.stringify({
    generated_at: new Date().toISOString(),
    feeds: FEEDS.map((f, i) => ({ ...f, articles: feeds[i].length })),
    mentions, candidates,
  }, null, 2))
  console.log(`\nWrote ${OUT}`)
}
if (LIST_OUT) {
  writeFileSync(LIST_OUT, JSON.stringify(toDiscoveryList(candidates), null, 2))
  console.log(`Wrote ${LIST_OUT} — edit it, then: npx tsx --env-file=.env scripts/discoverExperiences.ts --list ${LIST_OUT} --dry-run`)
}
