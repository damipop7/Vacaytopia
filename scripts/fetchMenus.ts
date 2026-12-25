/**
 * Free menus from each restaurant's own website. No AI calls, no paid APIs.
 *
 * For each active Food & Drink listing with a website it reads the home page,
 * follows the "Menu" link(s), and keeps the best of:
 *   jsonld  schema.org menu data (items + prices)
 *   text    menu text on the page ("Brisket Sandwich ..... $14")
 *   photos  pictures of the menu on the venue's site (linked, never copied)
 *   pdf     linked PDF menus
 *   link    just the menu page, when nothing above could be read
 * Respects robots.txt, identifies itself, waits between requests to the same
 * site, and never touches Yelp/DoorDash/Grubhub/social sites.
 *
 * Usage:
 *   npx tsx --env-file=.env scripts/fetchMenus.ts --limit 20           # dry run: report only
 *   npx tsx --env-file=.env scripts/fetchMenus.ts --write              # save to experience_menus
 *   npx tsx --env-file=.env scripts/fetchMenus.ts --ids a,b --write --refresh
 *   npx tsx --env-file=.env scripts/fetchMenus.ts --export             # photo/PDF menus with no items
 *                                                → .menus/batch-NNN.json (read them in a Claude Code
 *                                                  session, write .menus/result-NNN.json)
 *   npx tsx --env-file=.env scripts/fetchMenus.ts --import .menus/result-001.json --write
 */
import { createClient } from '@supabase/supabase-js'
import { JSDOM } from 'jsdom'
import { mkdirSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs'
import {
  cleanSiteUrl, findMenuPages, findMenuPdfs, findMenuImages, parseJsonLdMenu, parseTextMenu,
  priceRange, robotsAllows, type MenuItem,
} from '../src/lib/menuParse'
import { validateImportedMenu } from '../src/lib/menuImport'

const SUPABASE_URL = process.env.VITE_SUPABASE_URL || ''
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || ''
const USER_AGENT = 'VtopiaMenuBot/1.0 (+https://www.vtopia.world)'
const TIMEOUT_MS = 12_000
const MAX_BYTES = 3_000_000
const SAME_HOST_GAP_MS = 1_000
const CONCURRENCY = 4
const MAX_MENU_PAGES = 2
const MAX_PHOTOS = 12
const EXPORT_DIR = '.menus' // git-ignored
const EXPORT_BATCH = 20
// Never scraped: their terms forbid it, and they aren't the venue's own site.
const BLOCKED_HOSTS = /(^|\.)(yelp|doordash|ubereats|grubhub|postmates|seamless|tripadvisor|facebook|instagram|tiktok|x|twitter|google|goo|opentable|resy|allmenus|menupages|zmenu)\.[a-z.]+$/i

const argv = process.argv.slice(2)
const flag = (n: string) => argv.includes(`--${n}`)
const opt = (n: string) => { const i = argv.indexOf(`--${n}`); return i >= 0 ? argv[i + 1] : undefined }
const WRITE = flag('write'), REFRESH = flag('refresh'), EXPORT = flag('export'), VERBOSE = flag('verbose')
const IMPORT = opt('import')
const LIMIT = opt('limit') ? Number(opt('limit')) : undefined
const IDS = opt('ids')?.split(',').map(s => s.trim()).filter(Boolean)

if (!SUPABASE_URL || !SERVICE_KEY) { console.error('VITE_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set'); process.exit(1) }
const supabase = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } })
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

// ── polite fetching ───────────────────────────────────────────────────────────
const lastHit = new Map<string, number>()
const robotsCache = new Map<string, string | null>()

async function rawGet(url: string): Promise<{ status: number; type: string; body: string; finalUrl: string } | null> {
  const host = new URL(url).host
  const wait = (lastHit.get(host) ?? 0) + SAME_HOST_GAP_MS - Date.now()
  if (wait > 0) await sleep(wait)
  lastHit.set(host, Date.now())
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS)
  try {
    const res = await fetch(url, { redirect: 'follow', signal: ctl.signal, headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,*/*;q=0.5' } })
    const type = res.headers.get('content-type') ?? ''
    if (Number(res.headers.get('content-length') ?? 0) > MAX_BYTES) return { status: res.status, type, body: '', finalUrl: res.url }
    const body = /text|html|xml/i.test(type) ? (await res.text()).slice(0, MAX_BYTES) : ''
    return { status: res.status, type, body, finalUrl: res.url || url }
  } catch { return null } finally { clearTimeout(timer) }
}

async function allowed(url: string): Promise<boolean> {
  const u = new URL(url)
  if (!robotsCache.has(u.origin)) {
    const r = await rawGet(`${u.origin}/robots.txt`)
    robotsCache.set(u.origin, r && r.status === 200 && /text\/plain/i.test(r.type) ? r.body : null)
  }
  return robotsAllows(robotsCache.get(u.origin) ?? null, u.pathname + u.search)
}

async function getPage(url: string): Promise<{ doc: Document; url: string } | null> {
  if (BLOCKED_HOSTS.test(new URL(url).hostname) || !(await allowed(url))) return null
  const r = await rawGet(url)
  if (!r || r.status >= 400 || !/html/i.test(r.type) || !r.body) return null
  return { doc: new JSDOM(r.body, { url: r.finalUrl }).window.document, url: r.finalUrl }
}

/** Page text with line breaks at block elements (jsdom has no innerText). */
function pageText(doc: Document): string {
  doc.querySelectorAll('script,style,noscript,svg,nav,footer,header').forEach(e => e.remove())
  // real page headings become "## Section" lines for parseTextMenu
  doc.querySelectorAll('h1,h2,h3').forEach(h => { h.textContent = `\n## ${(h.textContent ?? '').replace(/\s+/g, ' ').trim()}\n` })
  doc.querySelectorAll('br').forEach(br => br.replaceWith('\n'))
  doc.querySelectorAll('p,div,li,h4,h5,h6,tr,td,th,section,article,dt,dd,span[class*="price"]')
    .forEach(el => { el.prepend('\n'); el.append('\n') })
  return doc.body?.textContent ?? ''
}

// ── one listing ───────────────────────────────────────────────────────────────
interface Listing { id: string; title: string; site: string }
interface MenuRow {
  experience_id: string; menu_url: string | null; photo_urls: string[]; pdf_urls: string[]
  items: MenuItem[]; price_min: number | null; price_max: number | null; source: string
}

async function menuFor(l: Listing): Promise<MenuRow | null> {
  const home = await getPage(l.site)
  if (!home) return null
  let items = parseJsonLdMenu(home.doc)
  let source = items.length >= 3 ? 'jsonld' : ''
  const photos = new Set(findMenuImages(home.doc, home.url))
  const pdfs = new Set(findMenuPdfs(home.doc, home.url))
  const pages = findMenuPages(home.doc, home.url)
  let menuUrl: string | null = pages[0] ?? null

  for (const p of pages.slice(0, MAX_MENU_PAGES)) {
    const page = await getPage(p)
    if (!page) continue
    menuUrl ??= page.url
    findMenuImages(page.doc, page.url).forEach(u => photos.add(u))
    findMenuPdfs(page.doc, page.url, true).forEach(u => pdfs.add(u))
    if (!source) {
      const ld = parseJsonLdMenu(page.doc)
      if (ld.length >= 3) { items = ld; source = 'jsonld'; menuUrl = page.url }
    }
    if (!source) {
      const txt = parseTextMenu(pageText(page.doc))
      if (txt.length) { items = txt; source = 'text'; menuUrl = page.url }
    }
  }
  if (!source) {
    items = []
    source = photos.size ? 'photos' : pdfs.size ? 'pdf' : menuUrl ? 'link' : ''
  }
  if (!source) return null
  const range = priceRange(items)
  return {
    experience_id: l.id, menu_url: menuUrl, photo_urls: [...photos].slice(0, MAX_PHOTOS), pdf_urls: [...pdfs].slice(0, 6),
    items, price_min: range?.min ?? null, price_max: range?.max ?? null, source,
  }
}

// ── runs ──────────────────────────────────────────────────────────────────────
async function loadListings(): Promise<Listing[]> {
  let q = supabase.from('experiences').select('id, title, place_website, website, external_url')
    .eq('is_active', true).eq('category', 'Food & Drink')
  if (IDS) q = q.in('id', IDS)
  const { data, error } = await q.order('google_review_count', { ascending: false, nullsFirst: false }).limit(2000)
  if (error) throw error
  let done = new Set<string>()
  if (!REFRESH && !IDS) {
    const { data: have } = await supabase.from('experience_menus').select('experience_id')
    done = new Set((have ?? []).map(r => r.experience_id))
  }
  const out: Listing[] = []
  for (const r of data ?? []) {
    const raw = r.place_website || r.website || r.external_url
    if (!raw || done.has(r.id)) continue
    try {
      const site = cleanSiteUrl(raw)
      if (BLOCKED_HOSTS.test(new URL(site).hostname)) continue
      out.push({ id: r.id, title: r.title, site })
    } catch { /* bad URL */ }
  }
  return LIMIT ? out.slice(0, LIMIT) : out
}

async function crawl() {
  const listings = await loadListings()
  console.log(`${listings.length} restaurant(s) to check${WRITE ? '' : ' (dry run — add --write to save)'}\n`)
  const tally: Record<string, number> = { jsonld: 0, text: 0, photos: 0, pdf: 0, link: 0, none: 0 }
  let next = 0
  const worker = async () => {
    while (next < listings.length) {
      const l = listings[next++]
      let row: MenuRow | null = null
      try { row = await menuFor(l) } catch (e) { console.log(`  ! ${l.title}: ${(e as Error).message}`) }
      tally[row?.source ?? 'none']++
      const detail = row
        ? `${row.source}${row.items.length ? `, ${row.items.length} items` : ''}${row.price_min !== null ? `, $${row.price_min}–$${row.price_max}` : ''}${row.photo_urls.length ? `, ${row.photo_urls.length} photos` : ''}${row.pdf_urls.length ? `, ${row.pdf_urls.length} PDF` : ''}`
        : 'no menu found'
      console.log(`  ${row ? '✓' : '·'} ${l.title} — ${detail}`)
      if (row && VERBOSE) {
        console.log(`      menu page: ${row.menu_url}`)
        row.items.slice(0, 6).forEach(it => console.log(`      - [${it.section ?? ''}] ${it.name} ${it.price ?? ''}`))
        row.photo_urls.slice(0, 4).forEach(u => console.log(`      photo: ${u}`))
        row.pdf_urls.slice(0, 3).forEach(u => console.log(`      pdf: ${u}`))
      }
      if (row && WRITE) {
        const { error } = await supabase.from('experience_menus').upsert({ ...row, fetched_at: new Date().toISOString() })
        if (error) console.log(`    save failed: ${error.message}`)
      }
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker))
  console.log(`\nItems+prices: ${tally.jsonld + tally.text} (structured ${tally.jsonld}, text ${tally.text}) · photos only: ${tally.photos} · PDF only: ${tally.pdf} · link only: ${tally.link} · nothing: ${tally.none}`)
}

async function exportBatches() {
  const { data, error } = await supabase.from('experience_menus')
    .select('experience_id, menu_url, photo_urls, pdf_urls, experiences(title)')
    .in('source', ['photos', 'pdf'])
  if (error) throw error
  mkdirSync(EXPORT_DIR, { recursive: true })
  const rows = (data ?? []).map(r => ({
    experience_id: r.experience_id,
    title: (r.experiences as unknown as { title: string } | null)?.title ?? '',
    menu_url: r.menu_url, photo_urls: r.photo_urls, pdf_urls: r.pdf_urls,
  }))
  for (let i = 0; i < rows.length; i += EXPORT_BATCH) {
    const n = String(i / EXPORT_BATCH + 1).padStart(3, '0')
    writeFileSync(`${EXPORT_DIR}/batch-${n}.json`, JSON.stringify(rows.slice(i, i + EXPORT_BATCH), null, 2))
  }
  console.log(`Exported ${rows.length} photo/PDF menu(s) to ${Math.ceil(rows.length / EXPORT_BATCH)} batch file(s) in ${EXPORT_DIR}/.`)
  console.log('Read each batch in a Claude Code session and save .menus/result-NNN.json as')
  console.log('[{ "experience_id": "...", "items": [{ "section": "...", "name": "...", "description": null, "price": 12.5 }] }]')
}

async function importResults(file: string) {
  if (!existsSync(file)) { console.error(`No such file: ${file}`); process.exit(1) }
  const parsed = JSON.parse(readFileSync(file, 'utf8'))
  const { rows, rejected } = validateImportedMenu(parsed)
  rejected.forEach(r => console.log(`  skipped: ${r}`))
  for (const r of rows) {
    const range = priceRange(r.items)
    console.log(`  ${r.experience_id}: ${r.items.length} items${range ? `, $${range.min}–$${range.max}` : ''}`)
    if (!WRITE) continue
    const { error } = await supabase.from('experience_menus')
      .update({ items: r.items, price_min: range?.min ?? null, price_max: range?.max ?? null, source: 'session', fetched_at: new Date().toISOString() })
      .eq('experience_id', r.experience_id)
    if (error) console.log(`    save failed: ${error.message}`)
  }
  if (WRITE) {
    rmSync(file)
    const batch = file.replace('result-', 'batch-')
    if (batch !== file && existsSync(batch)) rmSync(batch)
  }
  console.log(`${rows.length} menu(s) ${WRITE ? 'saved' : 'ready (dry run — add --write)'}`)
}

const run = IMPORT ? importResults(IMPORT) : EXPORT ? exportBatches() : crawl()
run.catch(e => { console.error(e); process.exit(1) })
