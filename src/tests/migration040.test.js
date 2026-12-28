import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

const sql = readFileSync('supabase/migrations/040_fix_wrong_free_tags.sql', 'utf8')

describe('migration 040: paid places no longer tagged free', () => {
  it('moves known paid places to the paid types and drops the free tag', () => {
    expect(sql).toMatch(/SET experience_type = 'cultural_paid',\s+tags = array_remove\(tags, 'free'\)/)
    expect(sql).toMatch(/SET experience_type = 'outdoor_paid',\s+tags = array_remove\(tags, 'free'\)/)
    for (const t of ['National WWI Museum and Memorial', 'Wonderscope Children Museum', 'Overland Park Arboretum & Botanical Gardens', "Powell Gardens, Kansas City''s Botanical Garden"]) {
      expect(sql).toContain(`'${t}'`)
    }
  })
  it('only touches rows still tagged free, by exact title', () => {
    expect(sql).toMatch(/WHERE experience_type = 'cultural_free'\s+AND title IN/)
    expect(sql).toMatch(/WHERE experience_type = 'outdoor_free'\s+AND title IN/)
    expect(sql).not.toMatch(/DELETE|DROP|ilike/i)
  })
  it('keeps the genuinely free places used in video VT002', () => {
    for (const t of ['Loose Park', 'Penguin Park', 'Berkley Riverfront', 'Burr Oak Woods']) expect(sql).not.toContain(t)
  })
})

describe('migration 042: two more paid places', () => {
  const sql042 = readFileSync('supabase/migrations/042_fix_more_free_tags.sql', 'utf8')
  it('moves the Johnson County Museum and Benton Home to paid, by exact title', () => {
    expect(sql042).toMatch(/WHERE experience_type = 'cultural_free'\s+AND title IN/)
    expect(sql042).toContain("'Johnson County Historical Museum'")
    expect(sql042).toContain("'Thomas Hart Benton Home and Studio State Historic Site'")
    expect(sql042).not.toMatch(/DELETE|DROP|ilike/i)
  })
  it('leaves the places that are genuinely free', () => {
    const update = sql042.slice(sql042.indexOf('UPDATE'))
    for (const t of ['Truman', 'Shawnee Indian Mission', 'Grinter', 'Clay County']) expect(update).not.toContain(t)
  })
})
