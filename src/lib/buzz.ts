/**
 * Buzz listening — which KC places local media are talking about.
 * Used by scripts/listenBuzz.ts. Free: public RSS feeds only, no API keys.
 *
 * Only derived facts are kept (place name, mention count, article title+link);
 * article text is processed in memory and never stored.
 */
import { normalizePlaceName } from './placeMatch'

export interface FeedItem {
  feed: string
  title: string
  link: string
  published: string | null
  body: string // description + content, HTML stripped (no headline)
  text: string // title + body
}

const ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—', hellip: '…',
  eacute: 'é', egrave: 'è', aacute: 'á', auml: 'ä', ouml: 'ö', uuml: 'ü', ntilde: 'ñ',
}

export function decodeEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m)
}

export function stripHtml(html: string): string {
  return decodeEntities(
    html
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<br\s*\/?>|<\/p>|<\/li>|<\/h\d>/gi, '. ')
      .replace(/<[^>]+>/g, ' '),
  ).replace(/\s+/g, ' ').trim()
}

/** WordPress/newsletter furniture that isn't article prose. */
export function stripBoilerplate(text: string): string {
  return text
    // a credit name is up to 4 words; a word is letters or one initial ("J."), so it can't run past a full stop
    .replace(/\b(?:Photo|Photos|Courtesy|Image|Credit)\s*(?:by|courtesy of|:)?\s+[A-Z](?:[\p{L}'’-]+|\.)(?:\s+[A-Z](?:[\p{L}'’-]+|\.)){0,3}/gu, ' ')
    .replace(/\b(?:Categories|Tags|Filed under|Related|Read more|Share this|Subscribe)\b[^.]*\.?/g, ' ')
    .replace(/The post .*? appeared first on .*?\./g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function tag(block: string, name: string): string {
  const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}>`, 'i'))
  return m ? m[1] : ''
}

/** Minimal RSS 2.0 / Atom parser — enough for WordPress and NPR feeds. */
export function parseFeed(xml: string, feed: string): FeedItem[] {
  const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>|<entry[\s>][\s\S]*?<\/entry>/gi) ?? []
  return blocks.map(b => {
    const title = stripHtml(tag(b, 'title'))
    const atomLink = b.match(/<link[^>]*href="([^"]+)"/i)?.[1]
    const link = stripHtml(tag(b, 'link')) || atomLink || ''
    const published = stripHtml(tag(b, 'pubDate') || tag(b, 'published') || tag(b, 'updated')) || null
    const body = stripBoilerplate([tag(b, 'description'), tag(b, 'content:encoded'), tag(b, 'summary'), tag(b, 'content')]
      .map(stripHtml).join(' '))
    return { feed, title, link, published, body, text: `${title}. ${body}`.trim() }
  }).filter(i => i.title && i.link)
}

// ── Known places: which existing listings get mentioned ─────────────────────

export interface KnownPlace { id: string; title: string }

/** Phrases that are listing titles but also ordinary words or publication
 *  names — matched case-sensitively, so "City Market" counts but "city market" doesn't. */
const GENERIC_TITLES = new Set(['city market', 'jazz district', 'crown center', 'union station', 'the plaza'])

/** Listing titles that are really the name of a feed/publication or a common word. */
const NEVER_MATCH = new Set(['visit kc', 'social', 'lions', 'the pitch', 'flatland', 'kcur', 'creative culture', 'something good'])

/** A listing title as a mention pattern, or null if it's too risky to match
 *  (one short or common word, a publication name). Single-word titles must
 *  appear capitalized, exactly as written. */
export function mentionPattern(title: string): RegExp | null {
  const base = title.replace(/\s+[-–|(].*$/, '').trim() // "Jack Stack Barbecue - Freight House" → "Jack Stack Barbecue"
  const words = normalizePlaceName(base)
  if (!words.length || NEVER_MATCH.has(base.toLowerCase())) return null
  if (words.length === 1 && words[0].length < 5) return null
  const caseSensitive = words.length === 1 || GENERIC_TITLES.has(base.toLowerCase())
  const escaped = base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/['’]/g, "['’]")
  return new RegExp(`(^|[^\\p{L}])${escaped}(?=$|[^\\p{L}])`, caseSensitive ? 'u' : 'iu')
}

/** "Jack Stack Barbecue - Freight House" and "- Martin City" are one mention. */
function mentionKey(title: string): string {
  return normalizePlaceName(title.replace(/\s+[-–|(].*$/, '')).join(' ')
}

export interface Mention { id: string; title: string; count: number; articles: Array<{ title: string; link: string; feed: string }> }

export function findKnownMentions(items: FeedItem[], places: KnownPlace[]): Mention[] {
  const patterns = places
    .map(p => ({ p, re: mentionPattern(p.title) }))
    .filter((x): x is { p: KnownPlace; re: RegExp } => x.re !== null)
  const byKey = new Map<string, Mention>()
  for (const item of items) {
    for (const { p, re } of patterns) {
      if (!re.test(item.text)) continue
      const key = mentionKey(p.title)
      const m = byKey.get(key) ?? { id: p.id, title: p.title.replace(/\s+[-–|(].*$/, ''), count: 0, articles: [] }
      if (!m.articles.some(a => a.link === item.link)) {
        m.count++
        m.articles.push({ title: item.title, link: item.link, feed: item.feed })
      }
      byKey.set(key, m)
    }
  }
  return [...byKey.values()].sort((a, b) => b.count - a.count || a.title.localeCompare(b.title))
}

// ── Unknown places: names near food/venue words that Vtopia doesn't list ────

const CUE = /\b(restaurant|bar|bakery|cafe|café|coffee|brewery|taproom|tavern|kitchen|eatery|bistro|diner|pizzeria|taqueria|izakaya|steakhouse|lounge|speakeasy|food hall|food truck|barbecue|bbq|bar-b-q|opens?|opening|opened|closing|closed|chef|menu|patio|popup|pop-up)\b/i

const NOT_PLACES = new Set([
  'kansas city', 'kansas', 'missouri', 'overland park', 'lee’s summit', "lee's summit", 'independence',
  'olathe', 'lenexa', 'shawnee', 'north kansas city', 'crossroads', 'westport', 'river market', 'midtown',
  'downtown', 'northland', 'waldo', 'brookside', 'power & light', 'country club plaza', 'plaza',
  'the pitch', 'kcur', 'flatland', 'kansas city magazine', 'visit kc', 'here kansas city', 'in kansas city',
  'the kansas city star', 'kansas city star', 'james beard', 'new york times', 'bon appétit', 'eater',
  'instagram', 'tiktok', 'facebook', 'google', 'yelp', 'christmas', 'thanksgiving', 'new year', 'new year’s eve',
  'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday',
  'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december',
  'chiefs', 'royals', 'sporting kc', 'kc current', 'world cup', 'fifa', 'hy-vee', 'price chopper',
  // recurring column / section names in the feeds
  'kc sipps', 'eat this now', 'mise en place', 'top stories', 'food & drink', 'food and drink', 'this weekend',
  'things to do', 'best of kc', 'photo', 'categories', 'tags',
])

/** Ordinary words that get capitalized at the start of a sentence or in a heading. */
const COMMON_SINGLE = new Set((
  'the a an in at on it this that we our their his her its but and for with after before when while if as ' +
  'chef owner co-owner opening opened opens closing closed coming most more best new next last first ' +
  'here there now today tonight time place spot menu food drinks drink coffee bar flights spirits kimchi ' +
  'halloween christmas holiday holidays winter summer spring fall photo categories tags read share'
).split(' '))

/** Words that can't start a multi-word place name (holidays, seasons, list
 *  words). Narrower than COMMON_SINGLE: "Coffee and Hangout" is a real place. */
const BAD_FIRST_WORD = new Set((
  'a an in at on it this that we our their his her its but and for with after before when while if as ' +
  'opening opened opens closing closed coming most more best new next last first here there now today tonight ' +
  'halloween christmas holiday holidays winter summer spring fall photo categories tags read share chef owner'
).split(' '))

/** A single-word name only counts in a venue-like position: "at Anjin",
 *  "Anjin opens", "Anjin, the new...", "called Anjin". */
function singleWordInVenueContext(sentence: string, name: string): boolean {
  const n = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`\\b(?:at|from|called|named|inside|to|of)\\s+${n}\\b|\\b${n}(?:['’]s)?\\s*(?:,|\\s+(?:opens|opened|is opening|will open|reopens|closed|closes|serves|offers|has))`, 'u').test(sentence)
}

const NAME_RE = /(?:^|[\s(“"‘'])((?:[A-Z][\p{L}’'.-]*|&|and|of|the|de|la|y)(?:\s+(?:[A-Z][\p{L}’'.-]*|&|and|of|the|de|la|y)){0,4})/gu

function cleanCandidate(raw: string): string {
  return raw
    .replace(/^(?:the|and|of|&|de|la|y)\s+/i, (m) => /^the\s/i.test(m) ? m : '') // keep a leading "The"
    .replace(/\s+(?:and|of|the|&|de|la|y)$/i, '')
    .replace(/['’]s$/, '’s')
    .replace(/[.,]+$/, '')
    .trim()
}

/** Capitalized phrases in sentences that also contain a venue cue word. */
export function extractCandidateNames(text: string): string[] {
  const out = new Set<string>()
  for (const sentence of text.split(/(?<=[.!?])\s+/)) {
    if (!CUE.test(sentence)) continue
    for (const m of sentence.matchAll(NAME_RE)) {
      const name = cleanCandidate(m[1])
      const words = name.split(/\s+/)
      if (words.length < 1 || name.length < 4) continue
      if (NOT_PLACES.has(name.toLowerCase())) continue
      if (BAD_FIRST_WORD.has(words[0].toLowerCase())) continue
      if (words.length === 1) {
        if (!singleWordInVenueContext(sentence, name)) continue
      }
      out.add(name)
    }
  }
  return [...out]
}

export interface Candidate { name: string; count: number; articles: Array<{ title: string; link: string; feed: string }> }

/**
 * Names that recur across articles (or appear in a headline) and don't match
 * any existing listing. Noisy by design: it's a review queue for a human,
 * feeding discoverExperiences.ts --list --dry-run, never an auto-insert.
 */
export function findCandidates(items: FeedItem[], places: KnownPlace[], minCount = 2): Candidate[] {
  const known = places.map(p => normalizePlaceName(p.title).join(' ')).filter(Boolean)
  const isKnown = (name: string) => {
    const n = normalizePlaceName(name).join(' ')
    return !n || known.some(k => k === n || k.startsWith(n + ' ') || n.startsWith(k + ' '))
  }
  const byName = new Map<string, Candidate & { inHeadline: boolean }>()
  for (const item of items) {
    // Body only: headlines are Title Case, so every word would look like a name.
    for (const name of extractCandidateNames(item.body)) {
      if (isKnown(name)) continue
      const key = normalizePlaceName(name).join(' ')
      const c = byName.get(key) ?? { name, count: 0, articles: [], inHeadline: false }
      if (!c.articles.some(a => a.link === item.link)) {
        c.count++
        c.articles.push({ title: item.title, link: item.link, feed: item.feed })
      }
      if (item.title.includes(name)) c.inHeadline = true
      byName.set(key, c)
    }
  }
  const kept = [...byName.values()].filter(c => c.count >= minCount || c.inHeadline)
  // "Coffee and Hangout Coffee Flights" is the same place as "Coffee and Hangout"
  const collapsed = kept.filter(c => !kept.some(o =>
    o !== c && o.name.length < c.name.length && c.name.startsWith(o.name + ' ') && o.count >= c.count))
  return collapsed
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .map(({ inHeadline: _inHeadline, ...c }) => c)
}

/** Candidates → the --list format discoverExperiences.ts understands. */
export function toDiscoveryList(candidates: Candidate[]) {
  return candidates.map(c => ({
    name: c.name,
    category: 'Food & Drink',
    experience_type: 'food_walkup',
    why: `${c.count} mention(s): ${[...new Set(c.articles.map(a => a.feed))].join(', ')} (review category/type before running)`,
  }))
}
