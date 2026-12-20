import { test, expect } from '@playwright/test'

// Vtopia plans Kansas City trips only: the city is preset, so the quiz opens on
// the dates step. It advances via a "Continue →" button.

// Dates relative to today: the date inputs have min={today}, so fixed dates go stale.
function daysFromNow(n) {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return d.toISOString().slice(0, 10)
}

async function fillDates(page, start = daysFromNow(30), end = daysFromNow(33)) {
  await page.waitForSelector('input[type="date"]', { timeout: 8_000 })
  const dateInputs = page.locator('input[type="date"]')
  await dateInputs.nth(0).fill(start)
  await dateInputs.nth(1).fill(end)
}

test.describe('Itinerary Quiz', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/itinerary')
    await page.waitForLoadState('domcontentloaded')
  })

  test('opens on the dates step — no city picker', async ({ page }) => {
    await expect(page.getByText(/when.s the trip/i)).toBeVisible({ timeout: 8_000 })
    await expect(page.locator('input[type="date"]').first()).toBeVisible()
    await expect(page.getByText(/where are you headed/i)).toHaveCount(0)
  })

  test('progress counter shows "1 / 7"', async ({ page }) => {
    await expect(page.getByText('1 / 7')).toBeVisible({ timeout: 8_000 })
  })

  test('can walk through dates → budget steps', async ({ page }) => {
    await fillDates(page)
    await page.getByRole('button', { name: /continue/i }).click()

    await expect(page.getByText(/what.s your budget/i)).toBeVisible({ timeout: 5_000 })
    await expect(page.getByText(/budget|mid-range|premium/i).first()).toBeVisible()
  })

  test('can select budget and advance to vibe/interests step', async ({ page }) => {
    await fillDates(page)
    await page.getByRole('button', { name: /continue/i }).click()

    await page.waitForTimeout(300)
    await page.getByText('Mid-Range').click()
    await page.getByRole('button', { name: /continue/i }).click()

    await expect(page.getByText(/what.s your vibe/i)).toBeVisible({ timeout: 5_000 })
    await expect(page.getByText(/food|outdoors|nightlife/i).first()).toBeVisible()
  })

  test('dates are validated — end before start shows error', async ({ page }) => {
    await fillDates(page, daysFromNow(35), daysFromNow(30))
    await page.getByRole('button', { name: /continue/i }).click()

    await expect(page.getByText(/end date must be after/i)).toBeVisible({ timeout: 3_000 })
  })
})

test.describe('Itinerary results — legacy non-KC plans', () => {
  test('a pre-KC-only Miami plan restored from history redirects to the quiz', async ({ page }) => {
    await page.goto('/')
    // React Router keeps navigation state in history.state.usr; simulate a
    // restored entry whose answers are for a city Vtopia no longer serves.
    await page.evaluate(() => {
      window.history.replaceState(
        { usr: { answers: { city: 'miami', startDate: '2026-07-01', endDate: '2026-07-04', budget: 'mid' } }, key: 'legacy', idx: 0 },
        '',
        '/itinerary/results',
      )
    })
    await page.reload()
    await expect(page).toHaveURL(/\/itinerary$/, { timeout: 8_000 })
    await expect(page.getByText(/when.s the trip/i)).toBeVisible()
  })
})
