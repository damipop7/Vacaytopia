import { describe, it, expect } from 'vitest'
import {
  decodeEntities, stripHtml, stripBoilerplate, parseFeed, mentionPattern,
  findKnownMentions, extractCandidateNames, findCandidates, toDiscoveryList,
} from '../lib/buzz'

const RSS = `<?xml version="1.0"?><rss><channel>
<item>
  <title>Anjin chef opens a second spot &amp; more</title>
  <link>https://example.com/a</link>
  <pubDate>Mon, 21 Dec 2026 10:00:00 GMT</pubDate>
  <description><![CDATA[<p>The team behind <b>Anjin</b> is opening Tsubaki, a tiny bar in the Crossroads.</p>]]></description>
  <content:encoded><![CDATA[<p>Photo by Jane Doe</p><p>Diners at Tsubaki can expect sake.</p><p>Categories: Food</p>]]></content:encoded>
</item>
<item>
  <title>Holiday dinners</title>
  <link>https://example.com/b</link>
  <description>Book a table at Jack Stack Barbecue or try Tsubaki, the new bar from the Anjin crew.</description>
</item>
</channel></rss>`

const ATOM = `<feed><entry><title>Atom post</title><link href="https://example.com/atom"/><updated>2026-12-20</updated><summary>Hello &#8217;world&#x2019;</summary></entry></feed>`

describe('decodeEntities / stripHtml / stripBoilerplate', () => {
  it('decodes named and numeric entities', () => {
    expect(decodeEntities('A &amp; B &#8217;s &#x2019; &nbsp;x')).toBe('A & B ’s ’  x')
  })
  it('removes tags, CDATA and scripts', () => {
    expect(stripHtml('<![CDATA[<p>Hi <b>there</b></p><script>bad()</script>]]>')).toBe('Hi there .')
  })
  it('drops photo credits and category furniture', () => {
    // Real feeds end a credit with </p>, which stripHtml turns into ". "
    const out = stripBoilerplate('Photo by Jane Doe. Great tacos. Categories: Food, Drink. Tags: tacos')
    expect(out).toContain('Great tacos.')
    expect(out).not.toMatch(/Jane|Categories|Tags/)
    expect(stripBoilerplate('Photo by J. R. Smith. Open late.')).toContain('Open late.')
  })
})

describe('parseFeed', () => {
  it('parses RSS items with title, link, date, and a body without the headline', () => {
    const items = parseFeed(RSS, 'Test')
    expect(items).toHaveLength(2)
    expect(items[0]).toMatchObject({ feed: 'Test', title: 'Anjin chef opens a second spot & more', link: 'https://example.com/a' })
    expect(items[0].published).toMatch(/21 Dec 2026/)
    expect(items[0].body).toContain('opening Tsubaki')
    expect(items[0].body).not.toContain('Jane Doe')
    expect(items[0].body).not.toContain('second spot')
    expect(items[0].text.startsWith(items[0].title)).toBe(true)
  })
  it('parses Atom entries', () => {
    const [e] = parseFeed(ATOM, 'Atom')
    expect(e).toMatchObject({ title: 'Atom post', link: 'https://example.com/atom', published: '2026-12-20' })
    expect(e.body).toBe('Hello ’world’')
  })
  it('returns [] for non-feed input', () => {
    expect(parseFeed('<html>nope</html>', 'x')).toEqual([])
  })
})

describe('mentionPattern', () => {
  it('matches multi-word titles case-insensitively, ignoring branch suffixes', () => {
    const re = mentionPattern('Jack Stack Barbecue - Freight House')
    expect(re.test('we love jack stack barbecue!')).toBe(true)
    expect(re.test('Jack Stack Barbecues')).toBe(false)
  })
  it('requires single-word titles to appear capitalized', () => {
    const re = mentionPattern('Anjin')
    expect(re.test('dinner at Anjin tonight')).toBe(true)
    expect(re.test('anjin')).toBe(false)
  })
  it('refuses risky titles', () => {
    expect(mentionPattern('Bar')).toBeNull()       // one short word
    expect(mentionPattern('Social')).toBeNull()    // common word
    expect(mentionPattern('Visit KC')).toBeNull()  // a publication
  })
  it('treats apostrophe styles as equal', () => {
    expect(mentionPattern("Joe's KC BBQ").test('Joe’s KC BBQ')).toBe(true)
  })
})

describe('findKnownMentions', () => {
  const items = parseFeed(RSS, 'Test')
  const places = [
    { id: '1', title: 'Anjin' },
    { id: '2', title: 'Jack Stack Barbecue - Freight House' },
    { id: '3', title: 'Jack Stack Barbecue - Martin City' },
    { id: '4', title: 'Social' },
  ]
  it('counts each article once per place and merges branches', () => {
    const m = findKnownMentions(items, places)
    expect(m.map(x => [x.title, x.count])).toEqual([['Anjin', 2], ['Jack Stack Barbecue', 1]])
    expect(m[0].articles.map(a => a.link)).toEqual(['https://example.com/a', 'https://example.com/b'])
  })
})

describe('extractCandidateNames', () => {
  it('finds names in sentences with a venue cue, in venue position', () => {
    const names = extractCandidateNames('The team is opening Tsubaki, a tiny bar. Diners at Point & Flat BBQ love it.')
    expect(names).toEqual(expect.arrayContaining(['Tsubaki', 'Point & Flat BBQ']))
  })
  it('ignores sentences with no venue cue', () => {
    expect(extractCandidateNames('Greta Gunderson grew up in Iowa.')).toEqual([])
  })
  it('ignores places-that-are-neighbourhoods, holidays and column names', () => {
    const names = extractCandidateNames('New restaurant in Westport for Christmas. KC Sipps visits the bar at Kansas City.')
    expect(names).not.toEqual(expect.arrayContaining(['Westport']))
    expect(names).not.toContain('Christmas')
    expect(names).not.toContain('KC Sipps')
    expect(names).not.toContain('Kansas City')
  })
  it('drops a lone capitalized common word at the start of a sentence', () => {
    expect(extractCandidateNames('Opening soon: a bar.')).toEqual([])
  })
})

describe('findCandidates', () => {
  const items = parseFeed(RSS, 'Test')
  it('returns recurring unknown names and skips existing listings', () => {
    const c = findCandidates(items, [{ id: '1', title: 'Anjin' }, { id: '2', title: 'Jack Stack Barbecue' }])
    expect(c.map(x => [x.name, x.count])).toEqual([['Tsubaki', 2]])
  })
  it('respects the minimum count, but keeps names that made a headline', () => {
    expect(findCandidates(items, [{ id: '1', title: 'Anjin' }], 3)).toEqual([]) // Tsubaki: 2 articles, no headline
    expect(findCandidates(items, [], 3).map(c => c.name)).toEqual(['Anjin'])  // in a headline
  })
  it('collapses a longer name that extends a shorter candidate', () => {
    const its = [1, 2].map(i => ({
      feed: 'F', title: `t${i}`, link: `l${i}`, published: null, text: '',
      body: 'Try a flight at Coffee and Hangout. The bar at Coffee and Hangout Coffee Flights is fun.',
    }))
    expect(findCandidates(its, []).map(c => c.name)).toEqual(['Coffee and Hangout'])
  })
})

describe('toDiscoveryList', () => {
  it('produces entries discoverExperiences.ts --list accepts, flagged for review', () => {
    const [e] = toDiscoveryList([{ name: 'Tsubaki', count: 2, articles: [{ title: 't', link: 'l', feed: 'The Pitch' }] }])
    expect(e).toMatchObject({ name: 'Tsubaki', category: 'Food & Drink', experience_type: 'food_walkup' })
    expect(e.why).toMatch(/2 mention\(s\): The Pitch/)
    expect(e.why).toMatch(/review/)
  })
})
