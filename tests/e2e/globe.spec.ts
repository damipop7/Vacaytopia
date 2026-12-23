import { test, expect } from '@playwright/test'

// The home globe's texture is served by the site itself (it used to come from unpkg.com).
test('home globe loads its earth texture from the site, not a CDN', async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem('vtopia_onboarding_shown', '1')
    sessionStorage.setItem('vtopia_gate_dismissed', '1')
  })
  const cdn: string[] = []
  page.on('request', r => { if (/unpkg\.com|jsdelivr\.net/.test(r.url())) cdn.push(r.url()) })
  const texture = page.waitForResponse(r => /earth-blue-marble[^/]*\.webp/.test(r.url()), { timeout: 30_000 })

  await page.goto('/')
  const res = await texture
  expect(res.status()).toBe(200)
  expect(new URL(res.url()).origin).toBe(new URL(page.url()).origin)
  expect(cdn).toEqual([])
})
