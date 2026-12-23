import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

// Password reset end to end, with Supabase's auth server faked: no real emails.

const SUPABASE_URL = process.env.VITE_SUPABASE_URL
  ?? readFileSync('.env', 'utf8').match(/^VITE_SUPABASE_URL=(.+)$/m)?.[1]?.trim() ?? ''
const STORAGE_KEY = `sb-${new URL(SUPABASE_URL).hostname.split('.')[0]}-auth-token`
const USER = { id: '00000000-0000-4000-8000-00000000abcd', email: 'reset-test@example.com', aud: 'authenticated', role: 'authenticated' }

/** What the emailed link leaves behind: a signed-in recovery session. */
async function signedInFromResetLink(page: Page) {
  const session = {
    access_token: 'fake-access', refresh_token: 'fake-refresh', token_type: 'bearer',
    expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: USER,
  }
  await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [STORAGE_KEY, JSON.stringify(session)])
  await page.route('**/rest/v1/profiles**', r => r.fulfill({ json: [] }))
}

test('sign-in page: "Forgot password?" needs an email, then sends the link', async ({ page }) => {
  let sent: any = null
  await page.route('**/auth/v1/recover**', async r => { sent = { url: r.request().url(), body: r.request().postDataJSON() }; await r.fulfill({ json: {} }) })

  await page.goto('/auth')
  await page.getByRole('button', { name: 'Sign in', exact: true }).first().click()
  const forgot = page.getByRole('button', { name: 'Forgot password?' })

  await forgot.click()
  await expect(page.getByRole('alert')).toContainText(/enter your email/i)
  expect(sent).toBeNull()

  await page.fill('input[type="email"]', 'reset-test@example.com')
  await forgot.click()
  await expect(page.getByRole('status')).toContainText(/If an account exists for that email/)
  expect(sent.body.email).toBe('reset-test@example.com')
  // the site's own origin (VITE_APP_URL, else the page's), same as the Google callback
  expect(decodeURIComponent(sent.url)).toMatch(/redirect_to=https?:\/\/[^&]+\/reset-password$/)
})

test('an expired link explains itself and offers a new one', async ({ page }) => {
  await page.goto('/reset-password#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired')
  await expect(page.getByRole('heading', { name: 'Reset link not valid' })).toBeVisible()
  await expect(page.getByText(/expired or was already used/)).toBeVisible()
  await page.getByRole('link', { name: 'Send a new link' }).click()
  await expect(page).toHaveURL(/\/auth$/)
  await expect(page.getByRole('button', { name: 'Forgot password?' })).toBeVisible() // opens on the sign-in tab
})

test('opening /reset-password without a link says so', async ({ page }) => {
  await page.goto('/reset-password')
  await expect(page.getByRole('heading', { name: 'Reset link not valid' })).toBeVisible()
})

test('from the link: set a new password, then land on Browse signed in', async ({ page }) => {
  await signedInFromResetLink(page)
  let saved: any = null
  await page.route('**/auth/v1/user**', async r => {
    if (r.request().method() === 'PUT') saved = r.request().postDataJSON()
    await r.fulfill({ json: USER })
  })

  await page.goto('/reset-password')
  await expect(page.getByRole('heading', { name: 'Set a new password' })).toBeVisible()
  await expect(page.getByText(`for ${USER.email}`)).toBeVisible()

  await page.getByLabel('New password', { exact: true }).fill('short')
  await page.getByLabel('Confirm new password').fill('short')
  await page.getByRole('button', { name: 'Save new password' }).click()
  await expect(page.getByRole('alert')).toContainText(/at least 8/)

  await page.getByLabel('New password', { exact: true }).fill('a-good-new-password')
  await page.getByLabel('Confirm new password').fill('a-good-new-passwork')
  await page.getByRole('button', { name: 'Save new password' }).click()
  await expect(page.getByRole('alert')).toContainText(/don.t match/)
  expect(saved).toBeNull()

  await page.getByLabel('Confirm new password').fill('a-good-new-password')
  await page.getByRole('button', { name: 'Save new password' }).click()
  await expect(page.getByRole('heading', { name: 'Password updated' })).toBeVisible()
  expect(saved).toMatchObject({ password: 'a-good-new-password' })
  await expect(page).toHaveURL(/\/browse$/, { timeout: 5_000 })
})

test('a refused password change is shown, not swallowed', async ({ page }) => {
  await signedInFromResetLink(page)
  await page.route('**/auth/v1/user**', r => r.request().method() === 'PUT'
    ? r.fulfill({ status: 422, json: { code: 'same_password', message: 'New password should be different from the old password.' } })
    : r.fulfill({ json: USER }))
  await page.goto('/reset-password')
  await page.getByLabel('New password', { exact: true }).fill('a-good-new-password')
  await page.getByLabel('Confirm new password').fill('a-good-new-password')
  await page.getByRole('button', { name: 'Save new password' }).click()
  await expect(page.getByRole('alert')).toContainText(/different from the old password/)
})
