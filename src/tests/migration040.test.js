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
