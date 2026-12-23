import { test, expect } from '@playwright/test'

// Smoke test for the 3D explorer. Headless browsers may lack WebGL, in which
// case the page must show the fallback that links to the 2D map instead.
test('3D explorer: pick a district, open a spot, see what is close by', async ({ page }) => {
  await page.goto('/explore')
  const fallback = page.getByRole('link', { name: /Open the map on Browse/ })
  const explorer = page.getByTestId('city-explorer')
  await expect(fallback.or(explorer)).toBeVisible({ timeout: 30_000 })
  if (await fallback.isVisible()) return

  const districts = page.getByRole('listbox', { name: 'Kansas City districts' })
  await expect(districts.getByRole('option')).toHaveCount(14)
  await districts.getByRole('option', { name: /Crossroads/ }).click()
  await expect(districts.getByRole('option', { name: /Crossroads/ })).toHaveAttribute('aria-selected', 'true')

  const topSpots = page.getByTestId('top-spots').getByRole('button')
  await expect(topSpots.first()).toBeVisible({ timeout: 20_000 })
  await topSpots.first().click()

  await expect(page.getByTestId('nearby-list')).toContainText(/min walk/)
  await page.getByRole('button', { name: /Add to route/ }).click()
  await page.getByTestId('nearby-list').getByRole('button').first().click()
  await page.getByRole('button', { name: /Add to route/ }).click()

  const route = page.getByTestId('route-panel')
  await expect(route).toContainText('2 stops')
  await expect(page.getByRole('link', { name: /Directions in Google Maps/ }))
    .toHaveAttribute('href', /google\.com\/maps\/dir\/\?api=1/)
})

test('Browse: the 3D Map button opens the 3D map page (no in-page map)', async ({ page }) => {
  await page.goto('/browse')
  await page.getByText('Browse without an account').click({ timeout: 5_000 }).catch(() => {})
  await expect(page.locator('.leaflet-container')).toHaveCount(0)
  await page.getByRole('link', { name: '3D Map' }).last().click()
  await expect(page).toHaveURL(/\/explore$/)
})

// Regression: Hide used to add max-h-12 next to max-h-[42vh], which Tailwind's
// stylesheet order let win, so the label flipped but the panel never shrank.
// Checks the real rendered height, on a phone and on desktop.
for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
  test(`3D explorer: Hide collapses the details panel (${viewport.width}px)`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await page.goto('/explore')
    const fallback = page.getByRole('link', { name: /Open the map on Browse/ })
    await expect(fallback.or(page.getByTestId('city-explorer'))).toBeVisible({ timeout: 30_000 })
    test.skip(await fallback.isVisible(), 'no WebGL here: the 3D panel cannot open')

    await page.getByRole('listbox', { name: 'Kansas City districts' })
      .getByRole('option', { name: /Crossroads/ }).click()
    const panel = page.getByRole('complementary', { name: 'Explorer details' })
    await expect(panel).toBeVisible()
    const openHeight = (await panel.boundingBox())!.height
    expect(await panel.getByRole('button').count()).toBeGreaterThan(1) // Hide + the top spots

    await panel.getByRole('button', { name: 'Hide' }).click()
    await expect.poll(async () => (await panel.boundingBox())!.height).toBeLessThanOrEqual(50)
    await expect(panel.getByRole('button', { name: 'Show' })).toHaveAttribute('aria-expanded', 'false')
    // the clipped body is out of the tab order and hidden from screen readers
    await expect(panel.getByRole('button')).toHaveCount(1) // just "Show"
    expect(openHeight).toBeGreaterThan(100)

    await panel.getByRole('button', { name: 'Show' }).click()
    await expect.poll(async () => (await panel.boundingBox())!.height).toBeGreaterThan(100)
  })
}
