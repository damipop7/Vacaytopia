/**
 * Free menu extraction (src/lib/menuParse.ts + menuImport.ts), on layouts seen
 * on real Kansas City restaurant sites during the first dry run.
 */
import { describe, it, expect } from 'vitest'
import {
  absoluteUrl, cleanSiteUrl, findMenuPages, findMenuPdfs, findMenuImages,
  parseJsonLdMenu, parseTextMenu, priceRange, robotsAllows,
} from '../lib/menuParse'
import { validateImportedMenu } from '../lib/menuImport'

const BASE = 'https://joesbbq.test/'
const doc = html => new DOMParser().parseFromString(html, 'text/html')

describe('URLs', () => {
  it('absoluteUrl keeps http(s) only and drops anchors', () => {
    expect(absoluteUrl('/menu#top', BASE)).toBe('https://joesbbq.test/menu')
    expect(absoluteUrl('javascript:void(0)', BASE)).toBeNull()
    expect(absoluteUrl('mailto:a@b.c', BASE)).toBeNull()
    expect(absoluteUrl('#', BASE)).toBeNull()
  })
  it('cleanSiteUrl strips Google/Olo tracking parameters', () => {
    expect(cleanSiteUrl('https://www.joeskc.com/?olonwp=abc&utm_source=Google&x=1')).toBe('https://www.joeskc.com/?x=1')
  })
})

describe('findMenuPages', () => {
  it('finds menu links on the site or a known menu host, best first; skips jobs/gift cards/other sites', () => {
    const pages = findMenuPages(doc(`
      <a href="/about">About</a>
      <a href="/careers">Careers</a>
      <a href="/gift-cards">Gift Cards</a>
      <a href="/drinks">Drinks</a>
      <a href="/menus">Menus</a>
      <a href="https://order.toasttab.com/online/joes">Order</a>
      <a href="https://www.yelp.com/biz/joes/menu">Yelp menu</a>`), BASE)
    expect(pages[0]).toBe('https://joesbbq.test/menus')
    expect(pages).toContain('https://order.toasttab.com/online/joes')
    expect(pages.join()).not.toMatch(/careers|gift|about|yelp/)
  })
})

describe('findMenuPdfs', () => {
  const html = `
    <a href="/files/restaurant_menu.pdf?v=1">Menu</a>
    <a href="/files/Q39_LunchMenu-6-web.pdf">Lunch</a>
    <a href="/files/2026_Shipping_Catalog.pdf">Ship BBQ</a>
    <a href="/files/Shipping_Order_Form.pdf">Order form</a>
    <a href="/files/Restaurant_Reheat_Instructions.pdf">Reheating</a>
    <a href="/files/happy-hour.pdf">Happy hour</a>`
  it('keeps menu PDFs and skips catalogs, order forms and instructions', () => {
    const pdfs = findMenuPdfs(doc(html), BASE)
    expect(pdfs).toEqual(['https://joesbbq.test/files/restaurant_menu.pdf?v=1', 'https://joesbbq.test/files/Q39_LunchMenu-6-web.pdf'])
  })
  it('on a menu page a meal word is enough', () => {
    expect(findMenuPdfs(doc(html), BASE, true)).toContain('https://joesbbq.test/files/happy-hour.pdf')
  })
})

describe('findMenuImages', () => {
  it('keeps pictures of the menu, not dish photos, logos or icons', () => {
    const imgs = findMenuImages(doc(`
      <div class="menu-item"><img src="/images/menu/lunch/onion-rings.jpg" alt="Onion Rings"></div>
      <nav class="menu"><img src="/files/JOES_KC_Star_BLK_large.png"></nav>
      <img src="/uploads/Menu-Images-for-Website-03.jpg">
      <img srcset="/m/small.jpg 400w, /m/big.jpg 1600w" alt="Dinner menu">
      <img src="/uploads/menu-logo.png" alt="menu">
      <img src="/uploads/menu.svg" alt="menu">`), BASE)
    expect(imgs).toEqual(['https://joesbbq.test/uploads/Menu-Images-for-Website-03.jpg', 'https://joesbbq.test/m/big.jpg'])
  })
})

describe('parseJsonLdMenu', () => {
  it('reads schema.org Menu sections, items and prices', () => {
    const ld = {
      '@context': 'https://schema.org', '@type': 'Restaurant', name: 'Joe',
      hasMenu: { '@type': 'Menu', hasMenuSection: [
        { '@type': 'MenuSection', name: 'Starters', hasMenuItem: [
          { '@type': 'MenuItem', name: 'Burnt Ends', description: 'Smoked brisket ends', offers: { '@type': 'Offer', price: '14.50' } },
          { '@type': 'MenuItem', name: 'Picanha' },
        ] },
      ] },
    }
    const items = parseJsonLdMenu(doc(`<script type="application/ld+json">${JSON.stringify(ld)}</script><script type="application/ld+json">{bad json</script>`))
    expect(items).toEqual([
      { section: 'Starters', name: 'Burnt Ends', description: 'Smoked brisket ends', price: 14.5 },
      { section: 'Starters', name: 'Picanha', description: null, price: null },
    ])
  })
})

describe('parseTextMenu', () => {
  it('reads name / description / price cards and size lists (Jack Stack layout)', () => {
    const text = [
      '## Starters + Shareables', 'Fan Favorite', 'Smoked Jalapeño Cornbread', 'honey butter',
      'Skillet-baked, smoky-sweet and served hot.', '$11.75',
      'Burnt End Brussels Sprouts', 'chopped beef burnt ends, honey-chipotle barbecue sauce', '$13.50',
      'Onion Rings', 'hand-breaded, sweet colossal onions', 'Signature', 'Three', '$9.00', 'Six', '$14.00',
      'Jumbo Fried Mushrooms', 'horseradish sauce', 'Three', '$9.00', 'Six', '$14.50',
      'Smoked Salmon Dip', 'remoulade, fried capers', '$16.50',
      '## Sandwiches', 'Brisket Sandwich ........ $15.25', 'Pulled Pork Sandwich $13',
    ].join('\n')
    const items = parseTextMenu(text)
    expect(items.map(i => [i.section, i.name, i.price])).toEqual([
      ['Starters + Shareables', 'Smoked Jalapeño Cornbread', 11.75],
      ['Starters + Shareables', 'Burnt End Brussels Sprouts', 13.5],
      ['Starters + Shareables', 'Onion Rings (Three)', 9],
      ['Starters + Shareables', 'Onion Rings (Six)', 14],
      ['Starters + Shareables', 'Jumbo Fried Mushrooms (Three)', 9],
      ['Starters + Shareables', 'Jumbo Fried Mushrooms (Six)', 14.5],
      ['Starters + Shareables', 'Smoked Salmon Dip', 16.5],
      ['Sandwiches', 'Brisket Sandwich', 15.25],
      ['Sandwiches', 'Pulled Pork Sandwich', 13],
    ])
    expect(items[1].description).toBe('chopped beef burnt ends, honey-chipotle barbecue sauce')
  })

  it('names variants after their heading (Arthur Bryant’s layout)', () => {
    const text = ['## Burnt Ends', 'Open face', '$20.50', 'Sandwich', '$19.50', '## Brisket', '1 Pound', '$28.25',
      '## Sides', 'Fries $5.50', 'Baked Beans $5.50', 'Coleslaw $4.50', 'Pickles $2.00', 'Onion Rings $6.25'].join('\n')
    const names = parseTextMenu(text).map(i => i.name)
    expect(names).toContain('Burnt Ends (Open face)')
    expect(names).toContain('Brisket (1 Pound)')
  })

  it('rejects stray page text with a few prices', () => {
    expect(parseTextMenu('Gift cards from $25\nParking is $5 after 6pm\nkeep the fries, add applesauce $1')).toEqual([])
    const addOns = Array.from({ length: 10 }, (_, i) => `add topping ${i} $1`).join('\n')
    expect(parseTextMenu(addOns)).toEqual([])
  })
})

describe('priceRange', () => {
  it('uses the 10th–90th percentile so add-ons and platters do not skew it', () => {
    const items = [1, 9, 10, 11, 12, 13, 14, 15, 16, 120].map((price, i) => ({ section: null, name: `x${i}`, description: null, price }))
    expect(priceRange(items)).toEqual({ min: 9, max: 16 })
    expect(priceRange(items.slice(0, 2))).toBeNull()
  })
})

describe('robotsAllows', () => {
  const robots = 'User-agent: *\nDisallow: /admin\nDisallow: /menu/private\nAllow: /menu/private/public\n\nUser-agent: BadBot\nDisallow: /'
  it('follows Disallow/Allow for * (longest rule wins)', () => {
    expect(robotsAllows(robots, '/menu')).toBe(true)
    expect(robotsAllows(robots, '/admin/x')).toBe(false)
    expect(robotsAllows(robots, '/menu/private/x')).toBe(false)
    expect(robotsAllows(robots, '/menu/private/public')).toBe(true)
  })
  it('uses a group naming our bot over *', () => {
    expect(robotsAllows('User-agent: *\nAllow: /\nUser-agent: VtopiaMenuBot\nDisallow: /', '/menu')).toBe(false)
  })
  it('no robots.txt or an empty Disallow allows everything', () => {
    expect(robotsAllows(null, '/menu')).toBe(true)
    expect(robotsAllows('User-agent: *\nDisallow:', '/menu')).toBe(true)
  })
})

describe('validateImportedMenu (results read in a Claude Code session)', () => {
  it('keeps good rows, cleans prices, and reports bad ones', () => {
    const { rows, rejected } = validateImportedMenu([
      { experience_id: '0a0dbd3a-92ad-4f62-8aff-6c01e2d6e3ef', items: [
        { section: 'BBQ', name: ' Brisket ', price: '14.5' }, { name: 'Free water', price: 0 }, { name: 'Huge', price: 9999 }, { price: 3 },
      ] },
      { experience_id: 'nope', items: [{ name: 'x' }] },
      { experience_id: '0a0dbd3a-92ad-4f62-8aff-6c01e2d6e3ee', items: 'oops' },
    ])
    expect(rows).toHaveLength(1)
    expect(rows[0].items).toEqual([
      { section: 'BBQ', name: 'Brisket', description: null, price: 14.5 },
      { section: null, name: 'Free water', description: null, price: null },
      { section: null, name: 'Huge', description: null, price: null },
    ])
    expect(rejected).toHaveLength(2)
    expect(validateImportedMenu({}).rejected).toEqual(['file is not a JSON array'])
  })
})
