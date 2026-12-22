import { test, expect } from '@playwright/test'

test.use({ viewport: { width: 390, height: 844 } })

test('For-you feed: swipe, like, and the feed keeps its taste only in this tab', async ({ page }) => {
  await page.goto('/feed')
  await page.getByText('Browse without an account').click({ timeout: 5_000 }).catch(() => {})
  const feed = page.getByTestId('feed')
  await expect(feed).toBeVisible({ timeout: 30_000 })
  const cards = feed.locator('.feed-card')
  await expect(cards.first()).toBeVisible()
  const firstTitle = await cards.first().getAttribute('aria-label')

  // next card with the keyboard; the page itself must not scroll
  await page.keyboard.press('ArrowDown')
  await expect.poll(() => feed.evaluate(el => Math.round(el.scrollTop / el.clientHeight))).toBe(1)
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
  expect(await cards.nth(1).getAttribute('aria-label')).not.toBe(firstTitle)

  // like (signed out: kept for this visit only)
  await cards.nth(1).getByRole('button', { name: 'Like', exact: true }).click()
  await expect(page.getByRole('status')).toContainText(/sign in to keep/i)
  await expect(cards.nth(1).getByRole('button', { name: 'Liked', exact: true })).toHaveAttribute('aria-pressed', 'true')

  // "not for me" moves on
  await cards.nth(1).getByRole('button', { name: 'Not for me' }).click()
  await expect.poll(() => feed.evaluate(el => Math.round(el.scrollTop / el.clientHeight))).toBe(2)

  // taste lives in sessionStorage only — never localStorage
  const session = await page.evaluate(() => sessionStorage.getItem('vtopia_feed_session'))
  expect(session).toContain('"signals"')
  expect(await page.evaluate(() => Object.keys(localStorage).some(k => k.includes('feed')))).toBe(false)
})
