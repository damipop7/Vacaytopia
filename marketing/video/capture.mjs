// Captures phone-size screens of the live site for the videos.
// Google listing photos are hidden: Vtopia may show them in the app, not re-post them.
import { chromium } from '@playwright/test'

const SITE = process.env.SITE || 'https://www.vtopia.world'
const OUT = process.env.OUT || 'marketing/video/public/vt001' // run from the repo root (uses its Playwright)
const HIDE_PHOTOS = `img[src*="place-photo"], img[src*="googleusercontent"], img[src*="places.googleapis"] { visibility: hidden !important; }`

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3 })
// The Browse page still has a placeholder "Exclusive vtopia hotel rates" sponsored card (see TODO.md);
// it is not a real offer, so it never appears in a Vtopia video.
const hidePlaceholders = () => page.evaluate(() => {
  for (const el of document.querySelectorAll('section')) {
    if (el.textContent.includes('Stay close to the action')) el.style.display = 'none'
  }
})
const shot = async name => { await page.addStyleTag({ content: HIDE_PHOTOS }); await hidePlaceholders(); await page.screenshot({ path: `${OUT}/${name}.png` }); console.log('saved', name) }
const dismiss = async () => {
  const skip = page.getByText(/browse without an account/i)
  if (await skip.isVisible().catch(() => false)) await skip.click()
}

await page.goto(`${SITE}/browse`, { waitUntil: 'networkidle' })
await page.waitForTimeout(2500); await dismiss(); await page.waitForTimeout(800)
await shot('1-browse')

const box = page.getByRole('searchbox')
await box.scrollIntoViewIfNeeded(); await box.click()
await page.keyboard.type('cheap date night with live music', { delay: 40 })
await shot('2-typed')

await page.keyboard.press('Enter')
const t0 = Date.now()
await page.getByText(/^Reading “/).waitFor({ state: 'detached', timeout: 30000 }).catch(() => console.log('still reading after 30 s'))
console.log('AI search took', ((Date.now() - t0) / 1000).toFixed(1), 's')
await page.waitForTimeout(2500)
await shot('3-results')
await page.mouse.wheel(0, 520); await page.waitForTimeout(1200)
await shot('4-more')
await page.mouse.wheel(0, 640); await page.waitForTimeout(1200)
await shot('5-more')

await browser.close()
