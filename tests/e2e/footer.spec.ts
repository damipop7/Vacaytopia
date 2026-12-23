import { test, expect } from '@playwright/test'

// On phones the footer's last row (Privacy, Terms, Support…) sat behind the fixed
// bottom nav, so tapping those links hit the nav instead.
test.use({ viewport: { width: 390, height: 844 } })

for (const path of ['/privacy', '/browse', '/kansas-city']) {
  test(`${path}: footer links are tappable above the bottom nav`, async ({ page }) => {
    await page.goto(path)
    const footer = page.locator('footer')
    await expect(footer).toBeVisible({ timeout: 15_000 })
    for (const name of ['Privacy', 'Terms', 'Support']) {
      const link = footer.getByRole('link', { name, exact: true })
      // scroll to the very bottom each time: lazy content can still be growing the page
      await expect.poll(async () => {
        await page.evaluate(() => window.scrollTo({ top: document.scrollingElement!.scrollHeight, behavior: 'instant' }))
        return link.evaluate(el => {
          const r = el.getBoundingClientRect()
          const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
          return hit === el || el.contains(hit) ? 'on top' : `covered by <${hit?.tagName.toLowerCase()}> ${hit?.closest('nav')?.getAttribute('aria-label') ?? ''}`
        })
      }, { message: name, timeout: 8_000 }).toBe('on top')
    }
  })
}
