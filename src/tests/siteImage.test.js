import { describe, it, expect } from 'vitest'
import { extractShareImage, isPlatformSite } from '../lib/siteImage.js'

const PAGE = 'https://www.joeskc.com/menu/'

describe('extractShareImage', () => {
  it('reads og:image', () => {
    const html = '<head><meta property="og:image" content="https://joeskc.com/img/ribs.jpg"></head>'
    expect(extractShareImage(html, PAGE)).toBe('https://joeskc.com/img/ribs.jpg')
  })

  it('handles attribute order, single quotes and entities', () => {
    const html = `<meta content='https://cdn.x.com/a.jpg?w=1200&amp;h=630' property='og:image' />`
    expect(extractShareImage(html, PAGE)).toBe('https://cdn.x.com/a.jpg?w=1200&h=630')
  })

  it('prefers og:image:secure_url, then og:image, then twitter:image', () => {
    const html = `
      <meta name="twitter:image" content="https://x.com/t.jpg">
      <meta property="og:image" content="https://x.com/og.jpg">
      <meta property="og:image:secure_url" content="https://x.com/secure.jpg">`
    expect(extractShareImage(html, PAGE)).toBe('https://x.com/secure.jpg')
    expect(extractShareImage(html.replace(/<meta property="og:image:secure_url"[^>]*>/, ''), PAGE))
      .toBe('https://x.com/og.jpg')
    expect(extractShareImage('<meta name="twitter:image" content="https://x.com/t.jpg">', PAGE))
      .toBe('https://x.com/t.jpg')
  })

  it('resolves relative URLs against the page and upgrades http to https', () => {
    expect(extractShareImage('<meta property="og:image" content="/share.jpg">', PAGE))
      .toBe('https://www.joeskc.com/share.jpg')
    expect(extractShareImage('<meta property="og:image" content="//cdn.joeskc.com/s.png">', PAGE))
      .toBe('https://cdn.joeskc.com/s.png')
    expect(extractShareImage('<meta property="og:image" content="http://joeskc.com/s.jpg">', PAGE))
      .toBe('https://joeskc.com/s.jpg')
  })

  it('skips icons and vector logos, falling through to the next tag', () => {
    const html = `
      <meta property="og:image" content="https://x.com/logo.svg">
      <meta name="twitter:image" content="https://x.com/patio.jpg">`
    expect(extractShareImage(html, PAGE)).toBe('https://x.com/patio.jpg')
    expect(extractShareImage('<meta property="og:image" content="/favicon.png">', PAGE)).toBeNull()
    expect(extractShareImage('<meta property="og:image" content="/img/logo-dark.png">', PAGE)).toBeNull()
  })

  it('returns null with no usable tag', () => {
    expect(extractShareImage('<meta property="og:title" content="Joe’s">', PAGE)).toBeNull()
    expect(extractShareImage('<meta property="og:image" content="">', PAGE)).toBeNull()
    expect(extractShareImage('<meta property="og:image" content="data:image/png;base64,AA">', PAGE)).toBeNull()
    expect(extractShareImage('', PAGE)).toBeNull()
    expect(extractShareImage('<meta property="og:image" content="/a.jpg">', null)).toBeNull()
  })
})

describe('isPlatformSite', () => {
  it('flags social, booking and delivery pages', () => {
    for (const url of [
      'https://www.instagram.com/joeskc', 'https://m.facebook.com/joes',
      'https://www.yelp.com/biz/joes', 'https://order.toasttab.com/online/joes',
      'https://linktr.ee/joes', 'https://www.eventbrite.com/e/123',
    ]) expect(isPlatformSite(url)).toBe(true)
  })

  it('allows the venue’s own domain', () => {
    expect(isPlatformSite('https://www.joeskc.com')).toBe(false)
    expect(isPlatformSite('https://notyelp.com')).toBe(false)
  })

  it('treats malformed URLs as unusable', () => {
    expect(isPlatformSite('not a url')).toBe(true)
  })
})
