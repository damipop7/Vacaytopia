import { test, expect, type Locator, type Page } from '@playwright/test'

// Controls that were drawn underneath something else, so a tap landed on the
// wrong thing. Each check taps the control's centre the way a finger would and
// asks the browser what is actually there (elementFromPoint).

const PHONE = { width: 390, height: 844 }
const DESKTOP = { width: 1280, height: 800 }
const KC = { latitude: 39.0997, longitude: -94.5786 }

async function onTop(control: Locator) {
  await expect(control).toBeVisible({ timeout: 15_000 })
  return control.evaluate(el => {
    const r = el.getBoundingClientRect()
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
    return hit === el || el.contains(hit) ? 'on top' : `covered by <${hit?.tagName.toLowerCase()} class="${hit?.className}">`
  })
}

async function open(page: Page, path: string) {
  await page.addInitScript(() => {
    sessionStorage.setItem('vtopia_onboarding_shown', '1')
    sessionStorage.setItem('vtopia_gate_dismissed', '1')
  })
  await page.goto(path)
}

test.describe('phone', () => {
  test.use({ viewport: PHONE, geolocation: KC, permissions: ['geolocation'] })

  test('the header stays one line tall, so full-height pages end above the bottom nav', async ({ page }) => {
    await open(page, '/explore')
    const explorer = page.getByTestId('city-explorer')
    await expect(explorer).toBeVisible({ timeout: 15_000 })
    const header = (await page.locator('nav').first().boundingBox())!
    expect(header.height).toBeLessThanOrEqual(72)
    const map = (await explorer.boundingBox())!
    const bottomNav = (await page.getByRole('navigation', { name: 'Mobile navigation' }).boundingBox())!
    expect(map.y + map.height).toBeLessThanOrEqual(bottomNav.y + 1)
  })

  test('3D map: the map credits are not under the carousel or the details sheet', async ({ page }) => {
    await open(page, '/explore')
    const credits = page.locator('.maplibregl-ctrl-attrib')
    expect(await onTop(credits), 'on load').toBe('on top')

    await page.getByRole('option').filter({ hasText: 'Crossroads' }).first().click()
    const panel = page.getByRole('complementary', { name: 'Explorer details' })
    await expect(panel).toBeVisible()
    await expect.poll(() => onTop(credits), { message: 'details sheet open' }).toBe('on top')

    await panel.getByRole('button', { name: 'Hide' }).click()
    await expect.poll(() => onTop(credits), { message: 'details sheet collapsed' }).toBe('on top')
  })

  test('3D map: "you are here" is labelled, not two unlabelled "Map marker" buttons', async ({ page }) => {
    await open(page, '/explore')
    await page.getByRole('button', { name: 'Find my location' }).click()
    await expect(page.getByRole('img', { name: 'Your location' })).toBeAttached({ timeout: 10_000 })
    await expect(page.getByRole('button', { name: 'Map marker' })).toHaveCount(0)
  })

  test('experience page: the concierge Close button is not under its own panel', async ({ page }) => {
    await open(page, '/browse')
    await page.locator('.card h3').first().click()
    await expect(page).toHaveURL(/\/experience\//, { timeout: 10_000 })
    await page.getByRole('button', { name: 'Ask a question about this experience' }).click()
    expect(await onTop(page.getByRole('button', { name: 'Close concierge' }))).toBe('on top')
    expect(await onTop(page.getByRole('button', { name: 'Send' }))).toBe('on top')
    await page.getByRole('button', { name: 'Close concierge' }).click()
    await expect(page.getByRole('button', { name: 'Send' })).toBeHidden()
  })
})

test.describe('desktop', () => {
  test.use({ viewport: DESKTOP })

  test('3D map: zoom and locate buttons are not under the details panel', async ({ page }) => {
    await open(page, '/explore')
    await page.getByRole('option').filter({ hasText: 'Crossroads' }).first().click()
    await expect(page.getByRole('complementary', { name: 'Explorer details' })).toBeVisible()
    for (const name of ['Zoom in', 'Zoom out', 'Find my location']) {
      expect(await onTop(page.getByRole('button', { name })), name).toBe('on top')
    }
  })

  test('experience page: the concierge Close button is not under its own panel', async ({ page }) => {
    await open(page, '/browse')
    await page.locator('.card h3').first().click()
    await expect(page).toHaveURL(/\/experience\//, { timeout: 10_000 })
    await page.getByRole('button', { name: 'Ask a question about this experience' }).click()
    expect(await onTop(page.getByRole('button', { name: 'Close concierge' }))).toBe('on top')
  })
})
