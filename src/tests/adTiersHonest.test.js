// Ad plans may only promise what Vtopia delivers. Today that is the
// "Sponsored" badge on the listing card for the campaign length: Browse and
// Home never read is_sponsored / is_featured for placement, there is no
// newsletter sender and no impression or click counts. When one of those
// ships, update the tiers AND this test together.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

const contractFn = readFileSync('supabase/functions/generate-ad-contract/index.ts', 'utf8')
const admin = readFileSync('src/pages/AdminPage.jsx', 'utf8')

const tiersBlock = contractFn.slice(contractFn.indexOf('const TIERS = {'), contractFn.indexOf('} as const;'))
const deliverables = [...tiersBlock.matchAll(/deliverables:\s*`([^`]*)`/g)].map(m => m[1])
const adminSummary = admin.slice(admin.indexOf('{/* Tier summary */}'), admin.indexOf('{/* Tier summary */}') + 900)

// Phrases that would promise something unbuilt (as an included item)
const UNBUILT = [/priority (sort|placement|listing)/i, /pinned #?1/i, /category #1/i, /homepage (hero|spotlight)/i,
  /impressions to/i, /\d[\d,]* (targeted )?impressions/i, /performance report \(/i, /newsletter blast/i, /dedicated social/i]

describe('ad tiers promise only what is built', () => {
  it('every tier lists only the Sponsored badge and says what is not included', () => {
    expect(deliverables).toHaveLength(3)
    for (const d of deliverables) {
      expect(d).toMatch(/"Sponsored" label on your listing card for \d+ days/)
      expect(d).toContain('${NOT_INCLUDED}')
      for (const re of UNBUILT) expect(d).not.toMatch(re)
    }
  })

  it('no tier field promises unbuilt placements or numbers', () => {
    for (const re of UNBUILT) expect(tiersBlock).not.toMatch(re)
  })

  it('the contract prompt forbids adding deliverables and reports', () => {
    expect(contractFn).toContain('List ONLY the deliverables given below')
    expect(contractFn).toContain('- Performance reports: none included')
  })

  it('the Admin tier summary matches', () => {
    expect(adminSummary).toContain('badge on the listing card')
    for (const re of UNBUILT) expect(adminSummary).not.toMatch(re)
  })
})
