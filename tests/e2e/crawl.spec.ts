/**
 * Phase 2 of docs/TEST_PLAN.md: the "every control does something" crawler.
 *
 * For every public route at phone and desktop width it:
 *   - FAILS on uncaught exceptions, console errors, same-origin / Supabase
 *     requests ≥ 400, broken images, (phone) horizontal scroll, links with no
 *     target, controls that can't be clicked (covered by something), and
 *     controls where only their own label changes (the 3D map "Hide" bug);
 *   - WARNS (annotation + report, not a failure) on controls with no visible
 *     effect at all: often a real dead button, sometimes "already in that
 *     state" (e.g. "All of KC" while showing all of KC);
 *   - clicks every visible control (buttons, tabs, options, checkboxes,
 *     radios; selects get a different option), and every control that appears
 *     after a click (one level deep: panels, menus, sheets);
 *   - follows each distinct internal link and FAILS if it lands on the 404
 *     page or somewhere unexpected; external links are checked for a usable
 *     href but not opened;
 *   - FAILS on requests that never got a response (blocked, CORS, DNS) for our
 *     own origin, or for any script, stylesheet or font.
 *
 * Safety: all Supabase edge functions are stubbed (no Claude / Google / Stripe
 * spend, no emails), and controls that pay, delete, send or sign out are never
 * clicked. Run: npm run test:crawl   Reports: test-results/crawl/*.md
 */
import { test, expect, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'

// Every public route in src/App.jsx. Pages that need an id get either a real one
// (found on /browse) or a made-up one, which tests their "not found" state.
// Not crawled: /auth/callback (OAuth redirect target, no UI of its own) and the
// sign-in-only routes (/profile, /trips…, /admin…), which need test accounts:
// Phase 3 of docs/TEST_PLAN.md.
const ROUTES = [
  '/', '/browse', '/browse/kansas-city', '/explore', '/feed', '/kansas-city',
  '/itinerary', '/itinerary/results', '/itinerary/00000000-0000-4000-8000-000000000000',
  '/list-your-experience', '/become-a-guide', '/auth', '/privacy', '/terms',
  '/guide/00000000-0000-4000-8000-000000000000', '/trips/join/not-a-real-invite',
  '/world-cup/anything', '/no-such-page',
  'EXPERIENCE', // the first /experience/:id that Browse links to
  'CLAIM',      // /claim/:id for that same listing
]
const VIEWPORTS = { phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 800 } }
const NEVER_CLICK = /\b(pay|checkout|purchase|book now|reserve|delete|remove account|sign ?out|log ?out|send|submit|generate|confirm)\b/i
const MAX_CONTROLS = 80     // per page
const MAX_REVEALED = 6      // new controls tested per opened panel
const PAGE_BUDGET_MS = 150_000 // stop clicking after this; the report says so
const SETTLE_MS = 450
// Controls whose whole job is to change the panel they sit in.
const PANEL_TOGGLE = /^(hide|show|collapse|expand|close|open|more|less|show more|show less|see more|see less|read more|toggle)\b/i
const CONTROL_SEL = 'button, [role="button"], [role="tab"], [role="option"], [role="switch"], [role="checkbox"], summary, [aria-expanded], ' +
  'input[type="checkbox"], input[type="radio"], select'
// Native inputs whose whole job is to change their own value: that counts as working.
const NATIVE_INPUT = 'input[type="checkbox"], input[type="radio"], select'
const MAX_LINKS = 25        // distinct internal link targets followed per page
// Environment noise, not site bugs: our edge-function stub, and Google sign-in
// rejecting the localhost origin in dev. Matched by URL where there is one.
const IGNORE_CONSOLE = /stubbed by crawler|GSI_LOGGER/
const IGNORE_URL = /\/functions\/v1\/|accounts\.google\.com\/gsi\//
// Resources a page can't work without: a failure on any host is a bug
const NEEDED = ['document', 'script', 'stylesheet', 'font']

test.use({ geolocation: { latitude: 39.0997, longitude: -94.5786 }, permissions: ['geolocation'] })

type Issue = { kind: string; detail: string; warn?: boolean }
// hit: what a tap at the control's centre would land on: itself, something covering it, or off-screen
type Control = { key: string; name: string; toggle: boolean; hit: 'ok' | 'offscreen' | string }

/** Tags visible, enabled controls data-crawl-key="<name>#<n>" so they can be found again. */
async function controls(page: Page): Promise<Control[]> {
  return page.evaluate(sel => {
    const seen = new Map<string, number>()
    const out: { key: string; name: string; toggle: boolean; hit: string }[] = []
    for (const el of document.querySelectorAll(sel)) {
      el.removeAttribute('data-crawl-key')
      if (el.closest('[aria-hidden="true"]')) continue
      const r = el.getBoundingClientRect()
      if (!r.width || !r.height || getComputedStyle(el).visibility === 'hidden' || (el as HTMLButtonElement).disabled) continue
      const labelText = (el as HTMLInputElement).labels?.[0]?.innerText
      const name = (el.getAttribute('aria-label') || labelText || (el as HTMLElement).innerText || el.getAttribute('title') || '')
        .trim().replace(/\s+/g, ' ').slice(0, 60)
      const n = seen.get(name) ?? 0
      seen.set(name, n + 1)
      const key = `${name}#${n}`
      el.setAttribute('data-crawl-key', key)
      const cx = r.x + r.width / 2, cy = r.y + r.height / 2
      let hit = 'offscreen'
      if (cx >= 0 && cy >= 0 && cx < innerWidth && cy < innerHeight) {
        const top = document.elementFromPoint(cx, cy)
        hit = !top || el === top || el.contains(top) || top.contains(el) ? 'ok'
          : `<${top.tagName.toLowerCase()}${top.className && typeof top.className === 'string' ? ` class="${top.className.slice(0, 60)}"` : ''}>`
      }
      out.push({ key, name, toggle: el.hasAttribute('aria-expanded'), hit })
    }
    return out
  }, CONTROL_SEL)
}

/**
 * Did anything outside the clicked control change? Elements that were already
 * moving on their own before the click (map markers during a camera flight,
 * carousels, tours) are ignored, or every click would look like it worked.
 */
function othersDiff(before: string[], after: string[], unstable: Set<string>) {
  // compare as multisets: one element appearing must not shift every later one
  const count = (xs: string[]) => xs.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map<string, number>())
  const b = count(before), a = count(after)
  const added = after.filter(x => !unstable.has(x) && (a.get(x) ?? 0) > (b.get(x) ?? 0))
  const removed = before.filter(x => !unstable.has(x) && (b.get(x) ?? 0) > (a.get(x) ?? 0))
  return { changed: added.length + removed.length > 0, added: [...new Set(added)], removed: [...new Set(removed)] }
}

/**
 * What a user could perceive, split into the clicked control itself and
 * everything else, so "only its own label changed" can be told apart.
 */
async function snapshot(page: Page, key: string) {
  return page.evaluate(k => {
    const self = document.querySelector(`[data-crawl-key=${JSON.stringify(k)}]`)
    const inSelf = (el: Element) => !!self && (self === el || self.contains(el))
    const others: string[] = [location.href, String(Math.round(window.scrollY))]
    let n = 0
    for (const el of document.querySelectorAll('body *')) {
      if (inSelf(el) || ++n > 4000) continue
      const r = el.getBoundingClientRect()
      const e = el as HTMLInputElement
      const state = ['aria-expanded', 'aria-pressed', 'aria-selected', 'aria-checked', 'aria-hidden', 'open']
        .map(a => el.getAttribute(a) ?? '').join('')
      const own = [...el.childNodes].filter(c => c.nodeType === 3).map(c => c.textContent?.trim()).join('')
      if (r.width || r.height || state || own) {
        others.push(`${el.tagName.toLowerCase()}.${String((el as HTMLElement).className?.baseVal ?? (el as HTMLElement).className ?? '').split(' ')[0]}:${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.width)},${Math.round(r.height)}${state}${own}${e.value ?? ''}${e.checked ?? ''}`)
      }
    }
    // the panel the control sits in: its size, scroll height and text (minus the control's own)
    const box = self?.parentElement?.closest('aside, section, dialog, details, form, nav, header, [role="dialog"], [role="region"], [role="complementary"]')
    let panel = 'none'
    if (box) {
      const r = box.getBoundingClientRect()
      const own = (self as HTMLElement).innerText.length
      panel = `${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.width)},${Math.round(r.height)}:${box.scrollHeight}:${(box as HTMLElement).innerText.length - own}:${getComputedStyle(box).display}`
    }
    // overlays anywhere on the page: menus and drawers often open outside the control's own panel
    const overlays = [...document.querySelectorAll('dialog, nav, aside, [role="dialog"], [role="menu"], [role="listbox"], [aria-modal="true"]')]
      .map(o => o.getBoundingClientRect()).filter(r => r.width && r.height)
      .map(r => `${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.width)},${Math.round(r.height)}`).join(';')
    const selfState = self
      ? `${(self as HTMLElement).innerText}|${['aria-expanded', 'aria-pressed', 'aria-selected', 'aria-checked'].map(a => self.getAttribute(a)).join()}|${(self as HTMLInputElement).checked ?? ''}|${(self as HTMLInputElement).value ?? ''}`
      : 'gone'
    return { others, self: selfState, panel, overlays, effects: (window as any).__effects ?? 0 }
  }, key).catch(() => ({ others: ['navigated'], self: 'gone', panel: 'gone', overlays: '', effects: -1 }))
}

// While following links we pass through other pages (each has its own crawl):
// don't charge their errors, or requests the navigation cut off, to this page.
const quiet = new WeakSet<Page>()

async function prepare(page: Page, issues: Issue[]) {
  await page.addInitScript(() => {
    sessionStorage.setItem('vtopia_onboarding_shown', '1')
    sessionStorage.setItem('vtopia_gate_dismissed', '1')
    // clipboard writes and window.open count as "did something"
    ;(window as any).__effects = 0
    try { Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => { (window as any).__effects++ } } }) } catch { /* ignore */ }
    const open = window.open
    window.open = (...a: any[]) => { (window as any).__effects++; return open.apply(window, a as any) }
  })
  await page.route(/\/functions\/v1\//, r => r.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"stubbed by crawler"}' }))
  page.on('pageerror', e => { if (!quiet.has(page)) issues.push({ kind: 'exception', detail: e.message.split('\n')[0] }) })
  page.on('console', m => {
    if (m.type() !== 'error' || quiet.has(page) || IGNORE_CONSOLE.test(m.text())) return
    // The browser's "Failed to load resource" carries no URL in its text. The
    // response / requestfailed handlers below report the same failure with its URL.
    if (m.text().startsWith('Failed to load resource')) return
    issues.push({ kind: 'console.error', detail: m.text().slice(0, 300) })
  })
  // requests that never got a response (blocked, DNS, CORS, dropped)
  page.on('requestfailed', r => {
    const why = r.failure()?.errorText ?? ''
    if (why.includes('ERR_ABORTED') || quiet.has(page) || IGNORE_URL.test(r.url())) return // cancelled by navigation or the app
    const u = new URL(r.url())
    const ours = u.hostname === 'localhost' || u.hostname.endsWith('.supabase.co')
    if (ours || NEEDED.includes(r.resourceType())) issues.push({ kind: 'request failed', detail: `${r.resourceType()} ${u.host}${u.pathname.slice(0, 80)} — ${why}` })
  })
  // error responses: ours of any kind, and any host's scripts, styles, fonts
  page.on('response', r => {
    if (r.status() < 400 || quiet.has(page) || IGNORE_URL.test(r.url())) return
    const u = new URL(r.url())
    const ours = u.hostname === 'localhost' || u.hostname.endsWith('.supabase.co')
    if (ours || NEEDED.includes(r.request().resourceType())) {
      issues.push({ kind: `http ${r.status()}`, detail: `${r.request().method()} ${ours ? '' : u.host}${u.pathname}${u.search.slice(0, 80)}` })
    }
  })
}

async function settle(page: Page) {
  // map pages never go network-idle, so cap the wait…
  await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {})
  // …then wait for lazy routes / data: until the number of controls stops changing
  let last = -1
  for (let i = 0; i < 20; i++) {
    const n = await page.locator(CONTROL_SEL).count().catch(() => 0)
    if (n === last && n > 0) break
    last = n
    await page.waitForTimeout(500)
  }
  await page.waitForTimeout(SETTLE_MS)
}

async function pageChecks(page: Page, issues: Issue[], phone: boolean) {
  const r = await page.evaluate(() => ({
    broken: [...document.images]
      .filter(i => i.complete && i.naturalWidth === 0 && i.getBoundingClientRect().width > 0 && getComputedStyle(i).display !== 'none')
      .map(i => i.currentSrc || i.src).slice(0, 10),
    over: document.documentElement.scrollWidth - window.innerWidth,
    // clickable-looking elements that are neither links nor buttons: mouse-only
    clickOnly: (() => {
      const ctl = 'a[href], button, [role="button"], [role="link"], [role="tab"], [role="option"], [role="switch"], [role="checkbox"], [role="menuitem"], input, select, textarea, summary, label, [tabindex]:not([tabindex="-1"])'
      const groups = new Map<string, number>()
      for (const el of document.querySelectorAll('body *')) {
        if (getComputedStyle(el).cursor !== 'pointer' || el.matches(ctl) || el.closest(ctl)) continue
        if (el.parentElement && getComputedStyle(el.parentElement).cursor === 'pointer') continue // report the outermost
        if (el.closest('.maplibregl-map, .leaflet-container, canvas')) continue // map libraries handle their own input
        const r = el.getBoundingClientRect()
        if (!r.width || !r.height) continue
        const k = `<${el.tagName.toLowerCase()} class="${String((el as HTMLElement).className).slice(0, 50)}">`
        groups.set(k, (groups.get(k) ?? 0) + 1)
      }
      return [...groups].map(([k, n]) => `${n}× ${k}`)
    })(),
    badLinks: [...document.querySelectorAll('a')]
      .filter(a => a.getBoundingClientRect().width > 0)
      .filter(a => { const h = a.getAttribute('href'); return !h || h === '#' || h.startsWith('javascript:') })
      .map(a => (a.textContent || a.getAttribute('aria-label') || '?').trim().slice(0, 60)),
  }))
  for (const src of r.broken) issues.push({ kind: 'broken image', detail: src.slice(0, 140) })
  if (phone && r.over > 2) issues.push({ kind: 'horizontal scroll', detail: `page is ${r.over}px wider than the phone screen` })
  for (const l of r.badLinks) issues.push({ kind: 'link without target', detail: l })
  for (const c of r.clickOnly) issues.push({ kind: 'mouse-only click target', detail: `${c} — looks clickable but isn't a link or button, so keyboards and screen readers can't use it` })
}

async function resolveRoute(page: Page, route: string): Promise<string | null> {
  if (route !== 'EXPERIENCE' && route !== 'CLAIM') return route
  await page.goto('/browse')
  // click the first card's link, as a visitor would, and read where it went
  const card = page.locator('a[href^="/experience/"]').first()
  await card.waitFor({ timeout: 20_000 }).catch(() => {})
  await card.click({ timeout: 5000 }).catch(() => {})
  await page.waitForURL(/\/experience\//, { timeout: 10_000 }).catch(() => {})
  const m = page.url().match(/\/experience\/([^/?#]+)/)
  if (!m) return null
  return route === 'CLAIM' ? `/claim/${m[1]}` : m[0]
}

const NOT_FOUND_TEXT = /got lost in transit|page not found/i

/**
 * Follow each distinct internal link on the page by clicking it, and check it
 * lands on a real page: same path as the link (or a known redirect), not the 404
 * page, no crash. External links are only checked for a usable href.
 */
async function linkChecks(page: Page, path: string, issues: Issue[], reset: () => Promise<void>) {
  // an earlier click may have left this page: collect the links of the page itself
  if (new URL(page.url()).pathname !== path) await reset()
  const links = await page.evaluate(() => {
    const out = new Map<string, string>()
    const bad: string[] = []
    for (const a of document.querySelectorAll('a[href]')) {
      if (!a.getBoundingClientRect().width || a.closest('[aria-hidden="true"]')) continue
      const href = a.getAttribute('href')!
      const text = (a.getAttribute('aria-label') || (a as HTMLElement).innerText || '').trim().replace(/\s+/g, ' ').slice(0, 50)
      let u: URL
      try { u = new URL(href, location.href) } catch { bad.push(`${text} → ${href}`); continue }
      if (u.origin === location.origin) {
        const target = u.pathname
        if (target !== location.pathname && !out.has(target)) out.set(target, text)
      } else if (!['http:', 'https:', 'mailto:', 'tel:'].includes(u.protocol)) {
        bad.push(`${text} → ${href}`)
      }
    }
    return { internal: [...out], bad }
  })
  for (const b of links.bad) issues.push({ kind: 'link without target', detail: b })
  // where a link may legitimately end up somewhere else
  const REDIRECTS: Record<string, RegExp> = { '/world-cup': /^\/kansas-city$/, '/profile': /^\/auth$/, '/trips': /^\/auth$/, '/interests': /^\/auth$/ }
  for (const [target, text] of links.internal.slice(0, MAX_LINKS)) {
    if (NEVER_CLICK.test(text) || target === path) continue
    if (new URL(page.url()).pathname !== path) await reset()
    const link = page.locator(`a[href="${target}"]:visible, a[href^="${target}?"]:visible, a[href^="${target}#"]:visible`).first()
    if (!(await link.count())) continue
    try {
      await link.click({ timeout: 3000 })
    } catch (e) {
      const msg = (e as Error).message
      const why = msg.match(/<[^>]+> (from <[^>]+> subtree )?intercepts pointer events/)?.[0] ?? msg.split('\n')[0]
      issues.push({ kind: 'link not clickable', detail: `"${text}" → ${target} — ${why.slice(0, 200)}` })
      continue
    }
    try {
      await page.waitForURL(u => u.pathname !== path, { timeout: 5000 })
    } catch {
      issues.push({ kind: 'link does not navigate', detail: `"${text}" → ${target}` })
      continue
    }
    await page.waitForLoadState('domcontentloaded').catch(() => {})
    await page.waitForTimeout(600)
    const landed = new URL(page.url()).pathname
    const expected = landed === target || Object.entries(REDIRECTS).some(([from, to]) => target.startsWith(from) && to.test(landed))
    const notFound = NOT_FOUND_TEXT.test(await page.locator('main').innerText({ timeout: 2000 }).catch(() => ''))
    if (notFound) issues.push({ kind: 'link to a missing page', detail: `"${text}" → ${target} shows the 404 page` })
    else if (!expected) issues.push({ kind: 'link lands elsewhere', detail: `"${text}" → ${target} ended up at ${landed}` })
  }
}

/** Click one control and judge what happened. */
async function probe(page: Page, c: Control, issues: Issue[], where: string): Promise<'changed' | 'same' | 'skip'> {
  if (NEVER_CLICK.test(c.name)) return 'skip'
  let now = (await controls(page)).find(x => x.key === c.key)
  if (!now) return 'skip'
  if (now.hit !== 'ok' && now.hit !== 'offscreen') {
    // maybe just scrolled out of sight inside a panel: scroll to it as a user
    // would. Only when covered, since scrolling can itself act (scroll-snap
    // carousels select what they scroll to).
    await page.locator(`[data-crawl-key=${JSON.stringify(c.key)}]`).evaluate(e => e.scrollIntoView({ block: 'center', inline: 'nearest' })).catch(() => {})
    await page.waitForTimeout(150)
    now = (await controls(page)).find(x => x.key === c.key)
    if (!now) return 'skip'
  }
  if (now.hit !== 'ok' && now.hit !== 'offscreen') {
    // covered now but tappable when found: an earlier click hid it (e.g. Hide) — not a bug
    if (c.hit === 'ok') return 'skip'
    issues.push({ kind: 'covered', detail: `${where}"${c.name}" — a tap lands on ${now.hit} instead` })
    return 'skip'
  }
  const el = page.locator(`[data-crawl-key=${JSON.stringify(c.key)}]`)
  if (!c.name) issues.push({ kind: 'unlabeled control', detail: `${where}a control has no accessible name (screen readers say just "button")` })

  const pageUrl = page.url()
  const before = await snapshot(page, c.key)
  await page.waitForTimeout(250)
  const before2 = await snapshot(page, c.key)
  // anything that changed between the two pre-click looks is moving on its own
  const drift = othersDiff(before.others, before2.others, new Set())
  const unstable = new Set([...drift.added, ...drift.removed])
  let requests = 0
  // only app/data requests count: map tiles and analytics stream in regardless
  const onReq = (r: { url(): string; resourceType(): string }) => {
    const h = new URL(r.url()).hostname
    if ((h === 'localhost' || h.endsWith('.supabase.co')) && !['image', 'font', 'stylesheet'].includes(r.resourceType())) requests++
  }
  page.on('request', onReq)
  const popup = page.context().waitForEvent('page', { timeout: SETTLE_MS + 500 }).then(p => { p.close(); return true }).catch(() => false)
  const isNative = await el.first().evaluate((e, sel) => e.matches(sel), NATIVE_INPUT).catch(() => false)
  try {
    const isSelect = await el.first().evaluate(e => e.tagName === 'SELECT').catch(() => false)
    if (isSelect) {
      // a click only opens the native list; choose a different option instead
      const next = await el.first().evaluate(e => {
        const s = e as HTMLSelectElement
        const o = [...s.options].find(o => !o.disabled && o.value !== s.value)
        return o?.value ?? null
      })
      if (next === null) { page.off('request', onReq); return 'skip' }
      await el.first().selectOption(next, { timeout: 3000 })
    } else {
      // A bare timeout (nothing reported as covering it) is usually a busy page
      // (globe animation, two workers): try once more before calling it a bug.
      await el.first().click({ timeout: 3000 }).catch(async (e: Error) => {
        if (/intercepts pointer events/.test(e.message)) throw e
        await el.first().scrollIntoViewIfNeeded({ timeout: 2000 }).catch(() => {})
        await el.first().click({ timeout: 5000 })
      })
    }
  } catch (e) {
    page.off('request', onReq)
    const msg = (e as Error).message
    const why = msg.match(/<[^>]+> (from <[^>]+> subtree )?intercepts pointer events/)?.[0] ?? msg.split('\n')[0]
    issues.push({ kind: 'unclickable', detail: `${where}"${c.name}" — ${why.slice(0, 200)}` })
    return 'skip'
  }
  await page.waitForTimeout(SETTLE_MS)
  const opened = await popup
  page.off('request', onReq)
  const after = await snapshot(page, c.key)

  const othersChanged = othersDiff(before2.others, after.others, unstable).changed || opened || after.effects !== before2.effects || requests > 0
  if (process.env.CRAWL_DEBUG) {
    const d = othersDiff(before2.others, after.others, unstable)
    if (d.changed) console.log(`   +${d.added.length} ${d.added.slice(0, 3).join(' ; ')}
   -${d.removed.length} ${d.removed.slice(0, 3).join(' ; ')}`.slice(0, 700))
    console.log(`[crawl] ${where}${c.key}: others=${othersDiff(before2.others, after.others, unstable).changed} unstable=${unstable.size} self=${after.self !== before2.self} panel=${before2.panel}→${after.panel} popup=${opened} effects=${after.effects !== before2.effects} requests=${requests}`)
  }
  // A Hide/Show/Expand… control must change its own panel; checked on the panel
  // alone, so motion elsewhere (a map tour, a carousel) can't mask it. Opening
  // a menu, drawer or dialog elsewhere also counts.
  if ((PANEL_TOGGLE.test(c.name) || c.toggle) && before2.panel !== 'none' && after.panel === before2.panel && after.overlays === before2.overlays && !opened && page.url() === pageUrl) {
    issues.push({ kind: 'toggle does not change its panel', detail: `${where}"${c.name}" — the panel it sits in keeps the same size and content` })
  } else if (isNative && after.self !== before2.self) {
    // a checkbox, radio or select that took the new value works
  } else if (isNative) {
    issues.push({ kind: 'input does not change', detail: `${where}"${c.name}" — clicking it doesn't change its value` })
  } else if (!othersChanged && after.self !== before2.self) {
    issues.push({ kind: 'only its own label changes', detail: `${where}"${c.name}" — the control updates but nothing else on the page does` })
  } else if (!othersChanged) {
    issues.push({ kind: 'no visible effect', detail: `${where}"${c.name}"`, warn: true })
  }
  return othersChanged || after.self !== before2.self ? 'changed' : 'same'
}

for (const [vpName, viewport] of Object.entries(VIEWPORTS)) {
  for (const route of ROUTES) {
    test(`crawl ${route} @ ${vpName}`, async ({ page }) => {
      test.setTimeout(360_000)
      await page.setViewportSize(viewport)
      const issues: Issue[] = []
      await prepare(page, issues)

      const path = await resolveRoute(page, route)
      if (!path) throw new Error('no /experience/ link found on /browse')
      const reset = async () => { await page.goto(path); await settle(page) }
      await reset()
      const loadedAt = page.url() // after any redirect
      await pageChecks(page, issues, vpName === 'phone')

      const top = (await controls(page)).slice(0, MAX_CONTROLS)
      const tested = new Set(top.map(c => c.key))
      let clicked = 0, skipped = 0
      const started = Date.now()
      const writeReport = () => {
        const unique = [...new Map(issues.map(i => [`${i.kind}|${i.detail}`, i])).values()]
        const dir = 'test-results/crawl'
        mkdirSync(dir, { recursive: true })
        const slug = path === '/' ? 'home' : path.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '')
        const fail = unique.filter(i => !i.warn), warn = unique.filter(i => i.warn)
        writeFileSync(`${dir}/${slug}-${vpName}.md`, [
          `# ${path} @ ${vpName}`, '',
          `${top.length} controls on load, ${clicked} clicked (incl. revealed), ${skipped} skipped (unsafe or state-dependent).`, '',
          '## Failures', ...(fail.length ? fail.map(i => `- **${i.kind}**: ${i.detail}`) : ['None.']), '',
          '## No visible effect (check by hand)', ...(warn.length ? warn.map(i => `- ${i.detail}`) : ['None.']), '',
        ].join('\n'))
        return { fail, warn }
      }
      try {
        for (const c of top) {
          if (Date.now() - started > PAGE_BUDGET_MS) {
            issues.push({ kind: 'time budget', detail: `stopped after ${PAGE_BUDGET_MS / 1000}s; later controls not clicked`, warn: true })
            break
          }
          // Reload only when we've left the page or this control is gone;
          // otherwise keep the state (reloading after every click is too slow).
          if (page.url() !== loadedAt || !(await controls(page)).some(x => x.key === c.key)) {
            await reset(); await controls(page)
          }
          const result = await probe(page, c, issues, '')
          if (result === 'skip') { skipped++; continue }
          clicked++
          if (result !== 'changed' || page.url() !== loadedAt) continue
          // one level deeper: controls this click revealed (panels, menus, sheets)
          const revealed = (await controls(page)).filter(n => !tested.has(n.key)).slice(0, MAX_REVEALED)
          for (const n of revealed) {
            tested.add(n.key)
            if (page.url() !== loadedAt) break
            if (!(await controls(page)).some(x => x.key === n.key)) continue
            const r = await probe(page, n, issues, `after "${c.name}": `)
            if (r !== 'skip') clicked++
          }
        }
        if (Date.now() - started < PAGE_BUDGET_MS) {
          quiet.add(page)
          try { await linkChecks(page, new URL(loadedAt).pathname, issues, reset) } finally { quiet.delete(page) }
        }
      } finally {
        writeReport() // even on timeout, so a slow page still leaves its findings
      }
      const { fail: failures, warn: warnings } = writeReport()
      for (const w of warnings) test.info().annotations.push({ type: 'no visible effect', description: w.detail })

      expect(failures.map(i => `${i.kind}: ${i.detail}`), `issues on ${path} @ ${vpName}`).toEqual([])
    })
  }
}
