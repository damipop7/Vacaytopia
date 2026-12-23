import { test, expect } from '@playwright/test'

// Keyboard and screen-reader access to controls the site crawler flagged as mouse-only
// or unlabeled. Each test drives the control the way a keyboard user would.

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem('vtopia_onboarding_shown', '1')
    sessionStorage.setItem('vtopia_gate_dismissed', '1')
  })
})

test('experience cards are links a keyboard can open', async ({ page }) => {
  await page.goto('/browse')
  const card = page.locator('.card').first()
  await expect(card).toBeVisible({ timeout: 15_000 })

  const link = card.locator('a[href^="/experience/"]').first()
  const href = await link.getAttribute('href')
  expect(href, 'card has a real link to its listing').toMatch(/^\/experience\/.+/)

  await link.focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(new RegExp(`${href}$`), { timeout: 10_000 })
})

test('clicking anywhere on a card still opens the listing', async ({ page }) => {
  await page.goto('/browse')
  const card = page.locator('.card').first()
  await expect(card).toBeVisible({ timeout: 15_000 })
  const href = await card.locator('a[href^="/experience/"]').first().getAttribute('href')

  const box = (await card.boundingBox())!
  // the photo area, well away from the title link itself
  await page.mouse.click(box.x + box.width / 2, box.y + 40)
  await expect(page).toHaveURL(new RegExp(`${href}$`), { timeout: 10_000 })
})

test('the heart on a card does not open the listing', async ({ page }) => {
  await page.goto('/browse')
  const card = page.locator('.card').first()
  await expect(card).toBeVisible({ timeout: 15_000 })
  await card.getByRole('button', { name: /save experience|remove from saved/i }).click()
  await expect(page).not.toHaveURL(/\/experience\//)
})

test.describe('phone menu', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('close button has a name and closes the menu', async ({ page }) => {
    await page.goto('/browse')
    await page.getByRole('button', { name: 'Open navigation' }).click()
    const close = page.getByRole('button', { name: 'Close navigation' })
    await expect(close).toBeVisible()
    await close.click()
    await expect(close).toBeHidden()
  })
})

test('auth page: the sign in / sign up switch works from the keyboard', async ({ page }) => {
  await page.goto('/auth')
  const toSignIn = page.getByText('Already have an account?').getByRole('button', { name: 'Sign in' })
  await toSignIn.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByText('New to vtopia?').getByRole('button', { name: 'Create account' })).toBeVisible()
})

test('become a guide: the round photo picker is a labelled button', async ({ page }) => {
  await page.goto('/become-a-guide')
  await expect(page.getByRole('button', { name: 'Choose a profile photo' })).toBeVisible({ timeout: 10_000 })
})

test('every spot on a card is either the listing link, the heart or the booking link', async ({ page }) => {
  await page.goto('/browse')
  const card = page.locator('.card:has(h3)').first()
  await expect(card).toBeVisible({ timeout: 15_000 })
  const dead = await card.evaluate(el => {
    el.scrollIntoView({ block: 'center' })
    const r = el.getBoundingClientRect()
    const misses: string[] = []
    for (let i = 1; i < 6; i++) for (let j = 1; j < 6; j++) {
      const x = r.x + (r.width * i) / 6, y = r.y + (r.height * j) / 6
      const hit = document.elementFromPoint(x, y)
      if (!hit?.closest('a, button')) misses.push(`${Math.round(x)},${Math.round(y)} <${hit?.tagName.toLowerCase()}>`)
    }
    return misses
  })
  expect(dead).toEqual([])
})

test('a keyboard-focused card shows a focus ring inside its edges', async ({ page }) => {
  await page.goto('/browse')
  const link = page.locator('.card a[href^="/experience/"]').first()
  await expect(link).toBeVisible({ timeout: 15_000 })
  await link.focus()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Tab') // focus-visible needs keyboard focus
  const ring = await link.evaluate(el => getComputedStyle(el, '::after').boxShadow)
  expect(ring).toContain('inset')
})

test.describe('phone filters', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('the filter sheet close button has a name and closes the sheet', async ({ page }) => {
    await page.goto('/browse')
    await page.getByRole('button', { name: 'Filters' }).click()
    const close = page.getByRole('button', { name: 'Close filters' })
    await expect(close).toBeVisible()
    await close.click()
    await expect(close).toBeHidden()
  })
})
