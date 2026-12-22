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

test('Browse: the map view is the 3D map, filtered by Browse', async ({ page }) => {
  await page.goto('/browse')
  await page.getByText('Browse without an account').click({ timeout: 5_000 }).catch(() => {})
  const toggle = page.getByRole('button', { name: /^(3D Map|Map)$/ })
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-pressed', 'true')
  if ((await toggle.textContent())?.includes('3D')) {
    const map = page.getByTestId('browse-3d-map')
    await expect(map).toBeVisible({ timeout: 30_000 })
    await expect(map.getByRole('listbox', { name: 'Kansas City districts' }).getByRole('option')).toHaveCount(14)
    await expect(map.getByRole('link', { name: /Full screen/ })).toHaveAttribute('href', '/explore')
  } else {
    await expect(page.locator('.leaflet-container')).toBeVisible({ timeout: 30_000 })
  }
})
