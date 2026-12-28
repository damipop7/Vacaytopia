// Writes the logo files in public/ (logo D4a, chosen 2026-12-27; suitcase replaced the skyline 2026-12-28) and renders the PNG icons.
// Run: node scripts/brandAssets.mjs   (PNG step needs Playwright's Chromium, already used by e2e tests)
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const BLUE = '#034694', GOLD = '#F5A623', WHITE = '#fff'
const DOTS = [[25.5, 45.7], [33, 58], [40.5, 70.3], [59, 71.1], [66, 59.7], [72.9, 48.3]]
const route = (dot, cut) =>
  DOTS.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4" fill="${dot}"/>`).join('') +
  `<circle cx="16" cy="30" r="8" fill="${dot}"/><circle cx="50" cy="86" r="8" fill="${dot}"/>` +
  `<circle cx="84" cy="30" r="12" fill="${GOLD}"/><circle cx="84" cy="30" r="4.5" fill="${cut}"/>`
const palm = `<g transform="translate(49.4 5) scale(.6)"><path d="M47 47 Q48 36 52 26 M52 26 Q43 16 35 28 M52 26 Q47 13 38 13 M52 26 Q56 12 64 14 M52 26 Q60 17 66 29" fill="none" stroke="${BLUE}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M37 50 Q50 40 63 50 Z" fill="${BLUE}"/></g>`
// Suitcase at the bottom stop (centre 50,78), drawn in gold with straps/handle in the cut-out colour.
const suitcase = cut => `<g transform="translate(30 54)"><path d="M16 19 V16 Q16 14 18 14 H22 Q24 14 24 16 V19" fill="none" stroke="${cut}" stroke-width="2.4"/><rect x="9.5" y="18.5" width="21" height="14.5" rx="2.6" fill="${GOLD}"/><path d="M14.7 18.5 V33 M25.3 18.5 V33" stroke="${cut}" stroke-width="2.2"/></g>`
const compass = (stop, cut) =>
  [[32.3, 46.2], [37.7, 55.8], [62.3, 55.8], [67.7, 46.2]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.5" fill="${stop}"/>`).join('') +
  `<circle cx="20" cy="24" r="18" fill="${stop}"/><circle cx="50" cy="78" r="18" fill="${stop}"/><circle cx="80" cy="24" r="18" fill="${GOLD}"/>` +
  [[20, 10.4], [33.6, 24], [20, 37.6], [6.4, 24]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.4" fill="${cut}"/>`).join('') +
  `<g transform="rotate(45 20 24)"><path d="M20 10.5 L25.2 24 H14.8 Z" fill="${GOLD}"/><path d="M20 37.5 L25.2 24 H14.8 Z" fill="${cut}"/></g>` +
  `<circle cx="20" cy="24" r="1.9" fill="${stop}"/>` +
  suitcase(cut) + palm
const svg = (body, label = 'Vtopia') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" role="img" aria-label="${label}"><title>${label}</title>${body}</svg>\n`
// App icon: blue tile, mark at ~78% of the tile. radius: 22% for favicons; 0 for PNGs the OS masks itself.
// [cx, cy] = the mark's visual centre, so it sits centred on the tile.
const tile = (inner, radius, [cx, cy] = [50, 50]) => svg(`<rect width="100" height="100" rx="${radius}" fill="${BLUE}"/><g transform="translate(${+(50 - 0.78 * cx).toFixed(2)} ${+(50 - 0.78 * cy).toFixed(2)}) scale(.78)">${inner}</g>`)
const ROUTE_C = [52, 56], COMPASS_C = [50, 51]

export const FILES = {
  'public/brand/route-on-blue.svg': svg(route(WHITE, BLUE)),
  'public/brand/route-on-white.svg': svg(route(BLUE, WHITE)),
  'public/brand/vtopia-mark-on-blue.svg': svg(compass(WHITE, BLUE)),
  'public/brand/vtopia-mark-on-white.svg': svg(compass(BLUE, WHITE)),
  'public/brand/vtopia-app-icon.svg': tile(compass(WHITE, BLUE), 22, COMPASS_C),
  'public/favicon.svg': tile(route(WHITE, BLUE), 22, ROUTE_C),
}
const PNGS = [ // plain route on blue (handoff: favicon + app icons); square, the OS rounds them
  ['public/apple-touch-icon.png', 180, tile(route(WHITE, BLUE), 0, ROUTE_C)],
  ['public/icon-192.png', 192, tile(route(WHITE, BLUE), 0, ROUTE_C)],
  ['public/icon-512.png', 512, tile(route(WHITE, BLUE), 0, ROUTE_C)],
]

if (process.argv[1]?.endsWith('brandAssets.mjs')) {
  for (const [p, s] of Object.entries(FILES)) writeFileSync(p, s)
  const browser = await chromium.launch()
  const page = await browser.newPage()
  for (const [p, size, s] of PNGS) {
    await page.setViewportSize({ width: size, height: size })
    await page.setContent(`<html><body style="margin:0">${s.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`)
    await page.screenshot({ path: p, omitBackground: false })
  }
  // Link preview (og:image / twitter:image), 1200×630: full D4a mark (big enough for the pictures) + wordmark.
  // No city names in brand assets: Vtopia will add cities (the site copy says where it's live).
  await page.setViewportSize({ width: 1200, height: 630 })
  await page.setContent(`<html><head><link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@500;700&display=swap" rel="stylesheet"></head>
<body style="margin:0;width:1200px;height:630px;background:${BLUE};display:flex;align-items:center;justify-content:center;gap:56px;font-family:'DM Sans',sans-serif">
${svg(compass(WHITE, BLUE)).replace('<svg ', '<svg width="300" height="300" ')}
<div style="display:flex;flex-direction:column;gap:22px">
<div style="font-weight:700;font-size:150px;line-height:.9;letter-spacing:-0.04em"><span style="color:#fff">V</span><span style="color:${GOLD}">topia</span></div>
<div style="font-weight:500;font-size:40px;color:#fff">Explore like a local</div>
<div style="font-weight:500;font-size:28px;color:#C9D8EE">vtopia.world</div></div></body></html>`, { waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: 'public/og-image.png' })
  await browser.close()
  console.log('wrote', Object.keys(FILES).length, 'svg +', PNGS.length, 'png')
}
