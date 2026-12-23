/**
 * Fills experiences.site_image_url with each business website's own share
 * image (og:image / twitter:image). Free: it reads the venue's site, not Google.
 * The gallery (src/lib/photos.js) shows it after the first Google photo.
 *
 * Usage:
 *   npx tsx --env-file=.env scripts/fetchSiteImages.ts            # only rows without one
 *   npx tsx --env-file=.env scripts/fetchSiteImages.ts --force    # re-check every row
 *   npx tsx --env-file=.env scripts/fetchSiteImages.ts --dry-run  # print, write nothing
 *
 * With --force, a row whose image is gone is cleared (set to null).
 */

import { createClient } from '@supabase/supabase-js'
import { extractShareImage, isPlatformSite } from '../src/lib/siteImage.js'

const SUPABASE_URL         = process.env.VITE_SUPABASE_URL         || ''
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || ''
const FORCE       = process.argv.includes('--force')
const DRY_RUN     = process.argv.includes('--dry-run')
const CONCURRENCY = 6
const TIMEOUT_MS  = 10000
const MAX_HTML    = 512 * 1024 // share tags live in <head>; don't read whole pages
const HEADERS     = { 'User-Agent': 'Mozilla/5.0 (compatible; Vtopia-SiteImages/1.0)' }

if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
  console.error('VITE_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set')
  process.exit(1)
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY)

async function withTimeout<T>(fn: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try { return await fn(controller.signal) } finally { clearTimeout(timer) }
}

/** The start of the page's HTML and the URL it ended up at, or null. */
async function fetchHead(url: string): Promise<{ html: string; finalUrl: string } | null> {
  try {
    return await withTimeout(async signal => {
      const res = await fetch(url, { redirect: 'follow', signal, headers: HEADERS })
      if (!res.ok || !(res.headers.get('content-type') ?? '').includes('html') || !res.body) return null
      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let html = ''
      while (html.length < MAX_HTML) {
        const { done, value } = await reader.read()
        if (done) break
        html += decoder.decode(value, { stream: true })
        if (/<\/head>/i.test(html)) break
      }
      reader.cancel().catch(() => {})
      return { html, finalUrl: res.url || url }
    })
  } catch {
    return null
  }
}

/** True if the URL serves an image (HEAD, falling back to GET for servers that refuse HEAD). */
async function isLiveImage(url: string): Promise<boolean> {
  for (const method of ['HEAD', 'GET']) {
    try {
      const ok = await withTimeout(async signal => {
        const res = await fetch(url, { method, redirect: 'follow', signal, headers: HEADERS })
        res.body?.cancel().catch(() => {})
        return res.ok && (res.headers.get('content-type') ?? '').startsWith('image/')
      })
      if (ok) return true
    } catch { /* try the next method */ }
  }
  return false
}

function pool(tasks: (() => Promise<void>)[], limit: number): Promise<void> {
  let next = 0
  const worker = async () => { while (next < tasks.length) await tasks[next++]() }
  return Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker)).then(() => {})
}

async function run() {
  const query = supabase
    .from('experiences')
    .select('id, title, website, site_image_url')
    .eq('is_active', true)
    .not('website', 'is', null)
    .limit(1000)
  if (!FORCE) query.is('site_image_url', null)

  const { data: rows, error } = await query
  if (error) { console.error('Fetch error:', error.message); process.exit(1) }
  if (!rows?.length) { console.log('Nothing to check.'); return }

  console.log(`Checking ${rows.length} websites${DRY_RUN ? ' (dry run)' : ''}…\n`)
  let found = 0, none = 0, skipped = 0, cleared = 0

  const save = async (id: string, value: string | null) => {
    if (DRY_RUN) return
    const { error: err } = await supabase.from('experiences').update({ site_image_url: value }).eq('id', id)
    if (err) console.error(`  ! update failed for ${id}: ${err.message}`)
  }

  await pool(rows.map(row => async () => {
    if (isPlatformSite(row.website)) { skipped++; return }

    const page = await fetchHead(row.website)
    const image = page ? extractShareImage(page.html, page.finalUrl) : null
    if (image && await isLiveImage(image)) {
      found++
      console.log(`  ✓ ${row.title} — ${image}`)
      if (image !== row.site_image_url) await save(row.id, image)
      return
    }

    none++
    if (row.site_image_url) {
      cleared++
      console.log(`  ✗ ${row.title} — image gone, clearing`)
      await save(row.id, null)
    } else {
      console.log(`  · ${row.title} — no share image`)
    }
  }), CONCURRENCY)

  console.log(`\nDone.  ✓ Found: ${found}  · None: ${none} (cleared ${cleared})  ⤳ Platform sites skipped: ${skipped}`)
}

run().catch(err => { console.error(err); process.exit(1) })
