import { test, expect } from '@playwright/test'

// Pages opened from a link with an id that doesn't exist (old, mistyped, revoked)
// must say "not found" promptly, without Supabase errors: a .single() lookup
// made Supabase answer 406 and React Query retry 3 times first.
const NOPE = '00000000-0000-4000-8000-000000000000'
const PAGES: [string, RegExp][] = [
  [`/experience/${NOPE}`, /Experience not found/],
  [`/guide/${NOPE}`, /Guide not found/],
  [`/itinerary/${NOPE}`, /Itinerary not found/],
  [`/claim/${NOPE}`, /Experience not found/],
  ['/trips/join/not-a-real-invite', /Trip not found/],
]

for (const [path, notFound] of PAGES) {
  test(`${path} says not found, without a Supabase error`, async ({ page }) => {
    const errors: string[] = []
    page.on('response', r => {
      if (r.url().includes('.supabase.co/rest/') && r.status() >= 400) errors.push(`${r.status()} ${new URL(r.url()).pathname}`)
    })
    await page.goto(path)
    await expect(page.getByText(notFound)).toBeVisible({ timeout: 5_000 })
    expect(errors).toEqual([])
  })
}
