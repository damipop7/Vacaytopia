import { test, expect } from '@playwright/test'

// Signed out, the heart on a card used to do nothing visible (it only logged
// "Sign in to save experiences" to the console). It must take you to sign in.
test('signed-out heart tap goes to sign in, with the reason shown', async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem('vtopia_onboarding_shown', '1')
    sessionStorage.setItem('vtopia_gate_dismissed', '1')
  })
  const errors: string[] = []
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })

  await page.goto('/browse')
  const heart = page.locator('.card').first().getByRole('button', { name: 'Save experience' })
  await expect(heart).toBeVisible({ timeout: 15_000 })
  await heart.click()

  await expect(page).toHaveURL(/\/auth$/, { timeout: 8_000 })
  await expect(page.getByText('Sign in to save experiences to your list')).toBeVisible()
  // opens on the sign-in form, not create-account
  await expect(page.getByRole('button', { name: 'Sign in →' })).toBeVisible()
  expect(errors.filter(e => /wishlist/i.test(e))).toEqual([])
})
