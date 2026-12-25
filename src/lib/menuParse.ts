/**
 * Free menu extraction from a venue's own website — no AI, no paid APIs.
 *
 * Pure functions over a parsed HTML Document (jsdom in the script, DOMParser in
 * tests) so they can be unit-tested offline. Used by scripts/fetchMenus.ts.
 *
 *   findMenuPages   links on a page that lead to the menu (own site or a known
 *                   menu host such as Toast/Popmenu/BentoBox)
 *   findMenuPdfs    linked PDF menus
 *   findMenuImages  pictures of the menu (file name / alt / container says "menu")
 *   parseJsonLdMenu schema.org Menu → items (many menu platforms publish this)
 *   parseTextMenu   "Brisket Sandwich ..... $14" lines → items
 */

export interface MenuItem {
  section: string | null
  name: string
  description: string | null
  price: number | null
}

export const MENU_HOSTS = [
  'toasttab.com', 'popmenu.com', 'bentobox.com', 'getbento.com', 'singleplatform.com',
  'menufy.com', 'clover.com', 'squareup.com', 'square.site', 'chownow.com', 'spoton.com',
  'olo.com', 'menus.com', 'beyondmenu.com', 'order.online',
]

const MENU_WORD = /\b(menus?|food|drinks?|brunch|lunch|dinner|happy[\s-]?hour|cocktails?|wine list|beer list|desserts?|carta)\b/i
const STRONG_MENU = /\bmenus?\b/i
const NOT_MENU = /\b(careers?|jobs|gift ?cards?|catering[\s-]?inquir|privacy|terms|login|sign ?in|account|cart|press|blog|events?)\b/i
const NOT_MENU_PDF = /\b(shipping|order[\s_-]?form|reheat|instructions?|application|waiver|catalog(ue)?|press|nutrition|allergen|employment|donation|lease)\b/i
const MAX_PRICE = 500

/** "Q39_LunchMenu-6.pdf" → "Q39 Lunch Menu 6 pdf" so word checks see "Menu". */
const splitWords = (s: string) => s.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[-_./]/g, ' ')
const hostOf = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, '') } catch { return '' } }
const sameSite = (a: string, b: string) => {
  const ha = hostOf(a), hb = hostOf(b)
  return !!ha && (ha === hb || ha.endsWith('.' + hb) || hb.endsWith('.' + ha))
}
const isMenuHost = (u: string) => { const h = hostOf(u); return MENU_HOSTS.some(m => h === m || h.endsWith('.' + m)) }

/** Absolute http(s) URL or null (drops javascript:, mailto:, #anchors, data:). */
export function absoluteUrl(href: string | null | undefined, base: string): string | null {
  if (!href) return null
  const h = href.trim()
  if (!h || h.startsWith('#') || /^(javascript|mailto|tel|data):/i.test(h)) return null
  try {
    const u = new URL(h, base)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
    u.hash = ''
    return u.toString()
  } catch { return null }
}

/** Website URL without tracking parameters (utm_*, olonwp, fbclid…). */
export function cleanSiteUrl(url: string): string {
  try {
    const u = new URL(url)
    for (const k of [...u.searchParams.keys()]) {
      if (/^(utm_|olonwp$|fbclid$|gclid$|y_source$|ref$)/i.test(k)) u.searchParams.delete(k)
    }
    u.hash = ''
    return u.toString()
  } catch { return url }
}

/** Links on a page that probably lead to the menu, best first. */
export function findMenuPages(doc: Document, baseUrl: string): string[] {
  const scored = new Map<string, number>()
  for (const a of Array.from(doc.querySelectorAll('a[href]'))) {
    const url = absoluteUrl(a.getAttribute('href'), baseUrl)
    if (!url || /\.pdf($|\?)/i.test(url)) continue
    if (!sameSite(url, baseUrl) && !isMenuHost(url)) continue
    const text = `${a.textContent ?? ''} ${a.getAttribute('aria-label') ?? ''} ${a.getAttribute('title') ?? ''}`.replace(/\s+/g, ' ').trim()
    const path = (() => { try { return decodeURIComponent(new URL(url).pathname) } catch { return '' } })()
    if (NOT_MENU.test(text) || NOT_MENU.test(path)) continue
    let score = 0
    if (STRONG_MENU.test(text)) score += 5
    else if (MENU_WORD.test(text)) score += 2
    if (STRONG_MENU.test(path.replace(/[-_/]/g, ' '))) score += 4
    else if (MENU_WORD.test(path.replace(/[-_/]/g, ' '))) score += 1
    if (isMenuHost(url)) score += 3
    if (score < 3) continue
    if (url.replace(/\/$/, '') === baseUrl.replace(/\/$/, '')) continue
    scored.set(url, Math.max(scored.get(url) ?? 0, score))
  }
  return [...scored.entries()].sort((a, b) => b[1] - a[1]).map(([u]) => u)
}

/**
 * Linked PDF files that look like menus: a menu word in the link text or file
 * name (on a menu page, a meal word like "lunch" is enough). Shipping catalogs,
 * order forms, reheating instructions and the like are skipped.
 */
export function findMenuPdfs(doc: Document, baseUrl: string, onMenuPage = false): string[] {
  const out = new Set<string>()
  for (const a of Array.from(doc.querySelectorAll('a[href]'))) {
    const url = absoluteUrl(a.getAttribute('href'), baseUrl)
    if (!url || !/\.pdf($|\?)/i.test(url)) continue
    const label = splitWords(`${a.textContent ?? ''} ${decodeURIComponent(url.split('?')[0])}`)
    if (NOT_MENU.test(label) || NOT_MENU_PDF.test(label)) continue
    if (STRONG_MENU.test(label) || (onMenuPage && MENU_WORD.test(label))) out.add(url)
  }
  return [...out]
}

function imageSrc(img: Element, baseUrl: string): string | null {
  const srcset = img.getAttribute('srcset') || img.getAttribute('data-srcset')
  if (srcset) {
    // largest candidate
    const best = srcset.split(',').map(s => s.trim().split(/\s+/))
      .map(([u, w]) => ({ u, w: parseInt(w ?? '0', 10) || 0 }))
      .sort((a, b) => b.w - a.w)[0]
    const abs = absoluteUrl(best?.u, baseUrl)
    if (abs) return abs
  }
  return absoluteUrl(img.getAttribute('data-src') || img.getAttribute('src'), baseUrl)
}

/** Pictures of the menu itself (not food photos, logos or icons): "menu" in the file name or alt text. */
export function findMenuImages(doc: Document, baseUrl: string): string[] {
  const out = new Set<string>()
  for (const img of Array.from(doc.querySelectorAll('img'))) {
    const src = imageSrc(img, baseUrl)
    if (!src || /\.(svg|gif)($|\?)/i.test(src)) continue
    const file = splitWords(decodeURIComponent(src.split('?')[0].split('/').pop() ?? ''))
    if (/\b(logo|icon|favicon|sprite|badge|social|avatar)\b/i.test(file)) continue
    const w = parseInt(img.getAttribute('width') ?? '', 10)
    if (w && w < 250) continue
    // Only the image's own name/description counts: dish photos and logos often
    // sit inside elements classed "menu-item" or in the nav "menu".
    const alt = `${img.getAttribute('alt') ?? ''} ${img.getAttribute('title') ?? ''}`
    if (STRONG_MENU.test(file) || STRONG_MENU.test(alt)) out.add(src)
  }
  return [...out]
}

function toPrice(v: unknown): number | null {
  if (v === null || v === undefined) return null
  const m = String(v).replace(/,/g, '').match(/\d+(\.\d{1,2})?/)
  if (!m) return null
  const n = Number(m[0])
  return n > 0 && n <= MAX_PRICE ? n : null
}

const clip = (s: unknown, n: number) => {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim()
  return t ? t.slice(0, n) : null
}

/** schema.org Menu / MenuSection / MenuItem in JSON-LD → items. */
export function parseJsonLdMenu(doc: Document): MenuItem[] {
  const items: MenuItem[] = []
  const types = (n: Record<string, unknown>) => ([] as unknown[]).concat(n['@type'] ?? []).map(String)
  const walk = (node: unknown, section: string | null) => {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) { node.forEach(n => walk(n, section)); return }
    const n = node as Record<string, unknown>
    const t = types(n)
    if (t.includes('MenuItem')) {
      const offers = ([] as unknown[]).concat(n.offers ?? [])[0] as Record<string, unknown> | undefined
      const name = clip(n.name, 120)
      if (name) items.push({ section, name, description: clip(n.description, 300), price: toPrice(offers?.price ?? offers?.lowPrice) })
      return
    }
    const nextSection = t.includes('MenuSection') ? clip(n.name, 80) ?? section : section
    for (const key of ['@graph', 'hasMenu', 'hasMenuSection', 'hasMenuItem', 'mainEntity', 'menu']) {
      if (n[key]) walk(n[key], nextSection)
    }
  }
  for (const s of Array.from(doc.querySelectorAll('script[type="application/ld+json"]'))) {
    try { walk(JSON.parse(s.textContent ?? ''), null) } catch { /* invalid JSON-LD: skip */ }
  }
  return dedupe(items)
}

const PRICE_AT_END = /^(.{2,90}?)[\s.·…:-]*\$\s?(\d{1,3}(?:\.\d{2})?)(?:\s*(?:\/|\|)\s*\$?\d{1,3}(?:\.\d{2})?)?\s*$/
const PRICE_ONLY = /^\$?\s?(\d{1,3}(?:\.\d{2})?)$/

const SIZE = /^(half|full|small|medium|large|regular|single|double|triple|petite|kids?|cup|bowl|pint|quart|slab|rack|one|two|three|four|five|six|eight|nine|ten|twelve|open[\s-]?faced?|\d+\s?(oz|pc|pcs|pieces?|wings?|ct|lb|lbs|pounds?)|\d+\/\d+\s?(lb|slab|rack))\b[\w\s/-]{0,15}$/i
const HEADING_MARK = /^##\s+(.{2,60})$/
const isDescription = (l: string) => /^[a-z]/.test(l) || /[.!?]$/.test(l) || /!\s/.test(l) || l.length > 70
const isDishName = (l: string) => /^[A-Z0-9"“(]/.test(l) && /[a-z]/.test(l) && !isDescription(l) && !SIZE.test(l)

/**
 * Plain menu text → items. Lines marked "## " are page headings (sections).
 * Understands the usual layouts:
 *   "Brisket Sandwich ..... $14"                  name and price on one line
 *   "Burnt End Brussels Sprouts" / "chopped beef burnt ends, …" / "$13.50"
 *                                                 name, description lines, price
 *   "Onion Rings" / "…" / "Three" / "$9.00" / "Six" / "$14.00"
 *                                                 sizes → "Onion Rings (Three)"
 * Returns [] unless it finds at least MIN_ITEMS items that mostly look like
 * dish names, so stray page text isn't taken for a menu.
 */
export function parseTextMenu(text: string, MIN_ITEMS = 8): MenuItem[] {
  const lines = text.split(/\r?\n/).map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean)
  const items: MenuItem[] = []
  let section: string | null = null
  let pending: string[] = []          // lines since the last price
  let sizeBase: string | null = null  // dish whose sizes are being listed

  const emit = (price: number | null) => {
    const last = pending[pending.length - 1]
    if (last && SIZE.test(last)) {
      const firstDesc = pending.findIndex(isDescription)
      const before = (firstDesc === -1 ? pending : pending.slice(0, firstDesc)).filter(isDishName)
      const base = before[before.length - 1] ?? sizeBase ?? section
      if (base) {
        const desc = pending.filter(l => isDescription(l)).join(' ').slice(0, 300) || null
        items.push({ section, name: `${base} (${last})`.slice(0, 120), description: desc, price })
        sizeBase = base
      }
    } else {
      const firstDesc = pending.findIndex(isDescription)
      const before = (firstDesc === -1 ? pending : pending.slice(0, firstDesc)).filter(isDishName)
      const name = before[before.length - 1]
      if (name) {
        const after = pending.slice(pending.indexOf(name) + 1).filter(isDescription)
        items.push({ section, name: name.slice(0, 120), description: after.join(' ').slice(0, 300) || null, price })
      }
      sizeBase = null
    }
    pending = []
  }

  for (const line of lines) {
    const h = line.match(HEADING_MARK)
    if (h) { section = h[1].trim(); pending = []; sizeBase = null; continue }
    const only = line.match(PRICE_ONLY)
    if (only && line.includes('$')) { emit(toPrice(only[1])); continue }
    const m = line.match(PRICE_AT_END)
    if (m && /[a-z]/i.test(m[1])) {
      const text = m[1].replace(/[.·…:\s-]+$/, '')
      if (isDishName(text) || SIZE.test(text)) { pending.push(text) } else { pending.push(text) }
      emit(toPrice(m[2]))
      continue
    }
    pending.push(line)
    if (pending.length > 8) pending.shift() // long prose between prices is not a menu card
  }
  const out = dedupe(items)
  const dishLike = out.filter(it => /^[A-Z0-9"“(]/.test(it.name) && !/^(add|with|extra|sub|\+)/i.test(it.name)).length
  return out.length >= MIN_ITEMS && dishLike / out.length >= 0.7 ? out : []
}

function dedupe(items: MenuItem[]): MenuItem[] {
  const seen = new Set<string>()
  return items.filter(it => {
    const k = `${(it.section ?? '').toLowerCase()}|${it.name.toLowerCase()}|${it.price ?? ''}`
    if (seen.has(k)) return false
    seen.add(k)
    return true
  }).slice(0, 400)
}

/** Typical price range: 10th–90th percentile of item prices (ignores add-ons and platters). */
export function priceRange(items: MenuItem[]): { min: number; max: number } | null {
  const p = items.map(i => i.price).filter((n): n is number => n !== null).sort((a, b) => a - b)
  if (p.length < 3) return null
  const at = (q: number) => p[Math.min(p.length - 1, Math.max(0, Math.round(q * (p.length - 1))))]
  return { min: at(0.1), max: at(0.9) }
}

/** Minimal robots.txt check for our user agent (and *). Longest matching rule wins. */
export function robotsAllows(robotsTxt: string | null, path: string, agent = 'VtopiaMenuBot'): boolean {
  if (!robotsTxt) return true
  const groups: { agents: string[]; rules: { allow: boolean; path: string }[] }[] = []
  let cur: (typeof groups)[number] | null = null
  let lastWasAgent = false
  for (const raw of robotsTxt.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim()
    const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/)
    if (!m) continue
    const key = m[1].toLowerCase(), val = m[2].trim()
    if (key === 'user-agent') {
      if (!cur || !lastWasAgent) { cur = { agents: [], rules: [] }; groups.push(cur) }
      cur.agents.push(val.toLowerCase())
      lastWasAgent = true
    } else {
      lastWasAgent = false
      if (cur && (key === 'allow' || key === 'disallow')) cur.rules.push({ allow: key === 'allow', path: val })
    }
  }
  const mine = groups.filter(g => g.agents.some(a => a !== '*' && agent.toLowerCase().includes(a)))
  const rules = (mine.length ? mine : groups.filter(g => g.agents.includes('*'))).flatMap(g => g.rules)
  let best: { allow: boolean; len: number } | null = null
  for (const r of rules) {
    if (!r.path) continue // "Disallow:" with no path allows everything
    const re = new RegExp('^' + r.path.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$'))
    if (re.test(path) && (!best || r.path.length > best.len || (r.path.length === best.len && r.allow))) {
      best = { allow: r.allow, len: r.path.length }
    }
  }
  return best ? best.allow : true
}
