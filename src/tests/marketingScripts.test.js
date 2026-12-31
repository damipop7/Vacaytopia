/** Social video pilots (marketing/video): scripts are well-formed and keep the content rules. */
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'

const { videos } = JSON.parse(readFileSync('marketing/video/scripts.json', 'utf8'))
const durations = JSON.parse(readFileSync('marketing/video/src/durations.json', 'utf8').replace(/^\uFEFF/, ''))
const video = readFileSync('marketing/video/src/Video.tsx', 'utf8')
const capture = readFileSync('marketing/video/capture.mjs', 'utf8')

describe('pilot scripts', () => {
  it('unique VT ids, each opening with a hook and closing with the end card', () => {
    const ids = videos.map(v => v.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const v of videos) {
      expect(v.id).toMatch(/^VT\d{3}$/)
      expect(v.lines[0].scene.type).toBe('hook')
      expect(v.lines.at(-1).scene.type).toBe('end')
      expect(v.caption).toContain('vtopia.world')
    }
  })
  it('every line has voiceover text and a timed clip', () => {
    for (const v of videos) {
      expect(durations[v.id], v.id).toHaveLength(v.lines.length)
      for (const l of v.lines) expect(l.say.trim().length).toBeGreaterThan(3)
    }
  })
  it('ratings are attributed to Google, never bare', () => {
    for (const v of videos) for (const l of v.lines) {
      for (const m of l.scene.meta ?? []) if (m.includes('★')) expect(m).toMatch(/Google reviews/)
    }
  })
  it('screens use our own captures, never Google photo URLs', () => {
    for (const v of videos) for (const l of v.lines) {
      if (l.scene.img) expect(l.scene.img).toMatch(/^vt\d{3}\/[\w-]+\.png$/)
    }
    expect(capture).toMatch(/place-photo/) // capture hides listing photos
    expect(capture).toMatch(/Stay close to the action/) // and the placeholder hotel ad
  })
  it('lines sound upbeat: every video has exclamations', () => {
    for (const v of videos) expect(v.lines.filter(l => l.say.includes('!')).length, v.id).toBeGreaterThanOrEqual(3)
  })
  it('uses the picked voice, af_sarah at 1.2x, by default', () => {
    expect(readFileSync('marketing/video/tts.mjs', 'utf8')).toMatch(/voice = 'af_sarah', speed = '1.2'/)
  })
  it('end cards are city-free brand lines', () => {
    for (const v of videos) expect(v.lines.at(-1).scene.text, v.id).not.toMatch(/kansas city|\bKC\b/i)
    expect(videos[0].lines.at(-1).scene.text).toBe('Explore like a local.')
    expect(video).toMatch(/Now in Kansas City/) // city only as availability
    expect(video).not.toMatch(/Free · Kansas City/)
  })
  it('the AI voice is labeled on screen', () => {
    expect(video).toMatch(/>AI voice</)
  })
})

describe('marketing stays out of the website build', () => {
  it('no src/ file imports from marketing/', () => {
    const walk = d => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? (e.name === 'tests' ? [] : walk(`${d}/${e.name}`)) : [`${d}/${e.name}`])
    const bad = walk('src').filter(f => /\.(jsx?|tsx?)$/.test(f) && /from ['"][./]*marketing\//.test(readFileSync(f, 'utf8')))
    expect(bad).toEqual([])
  })
})

describe('voiceover', () => {
  it('says Vtopia as vee-TOH-pee-uh everywhere, captions keep the spelling', async () => {
    const { forSpeech, SPOKEN_NAME } = await import('../../marketing/video/pronounce.mjs')
    expect(SPOKEN_NAME).toBe('Veetopia')
    expect(forSpeech('Free at vtopia dot world.')).toBe('Free at Veetopia dot world.')
    expect(forSpeech('Go to vtopia.world')).toBe('Go to Veetopia dot world')
    expect(forSpeech('Plan it on Vtopia. VTOPIA!')).toBe('Plan it on Veetopia. Veetopia!')
    for (const v of videos) for (const l of v.lines) expect(forSpeech(l.say)).not.toMatch(/vtopia/i)
  })
  it('uses the free local Kokoro voice through the pronunciation map', () => {
    const tts = readFileSync('marketing/video/tts.mjs', 'utf8')
    expect(tts).toMatch(/kokoro-js/)
    expect(tts).toMatch(/forSpeech\(line\.say\)/)
  })
})

describe('voice audition sets', () => {
  it('has an upbeat set with more voices, a faster pace and the spoken name', async () => {
    const { SETS } = await import('../../marketing/video/samples.mjs')
    expect(SETS.hype.voices.length).toBeGreaterThan(SETS.calm.voices.length)
    expect(SETS.hype.speed).toBeGreaterThan(SETS.calm.speed)
    for (const s of Object.values(SETS)) {
      expect(s.text).toContain('Veetopia')
      expect(s.text).not.toMatch(/vtopia/i)
    }
    expect(SETS.hype.text).toMatch(/!/)
  })
})
