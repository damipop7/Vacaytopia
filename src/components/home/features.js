/**
 * What Vtopia does — the homepage "Everything in one place" section.
 * Every `to` must be a real route (src/tests/homeFeatures.test.jsx checks it).
 * Keep claims true to what ships today.
 */
const FOOD = encodeURIComponent('Food & Drink')

export const TRAVELER_FEATURES = [
  {
    id: 'itinerary', size: 'hero', icon: 'Sparkles', tag: 'AI travel agent', preview: 'itinerary',
    title: 'Your whole trip, planned in seconds',
    body: 'Answer a few questions and get a day-by-day plan with real places, the time between stops and what to book.',
    cta: 'Plan my trip', to: '/itinerary',
  },
  {
    id: 'search', icon: 'Search', tag: 'AI', preview: 'search',
    title: 'Search like you talk',
    body: 'Type what you’re in the mood for. Vtopia works out the rest.',
    cta: 'Try it', to: '/browse',
  },
  {
    id: 'menus', icon: 'Receipt', preview: 'menu',
    title: 'Real menus, honest prices',
    body: 'Menus from restaurants’ own websites, so you know the cost before you go.',
    cta: 'See restaurants', to: `/browse?category=${FOOD}`,
  },
  {
    id: 'open', icon: 'Clock', preview: 'open',
    title: 'Open right now, on the map',
    body: 'Live hours and a map of every place, so “where can we go now?” takes a second.',
    cta: 'What’s open', to: '/browse',
  },
  {
    id: 'concierge', icon: 'MessageCircle', tag: 'AI', preview: 'chat',
    title: 'Ask any place anything',
    body: 'Parking, kids, dress code, reservations. Ask the concierge on any listing.',
    cta: 'Explore places', to: '/browse',
  },
  {
    id: 'groups', icon: 'Users', preview: 'group',
    title: 'Plan it with your crew',
    body: 'Start a trip, share one link, and plan together on a shared map.',
    cta: 'Start a group trip', to: '/trips/new',
  },
  {
    id: 'feed', icon: 'Layers',
    title: 'A feed that gets you',
    body: 'Swipe through spots picked for your taste. Take the interests quiz to sharpen it.',
    cta: 'Open my feed', to: '/feed',
  },
  {
    id: 'book', size: 'wide', icon: 'CreditCard',
    title: 'Book and pay securely',
    body: 'Reserve experiences in a few taps with secure Stripe checkout.',
    cta: 'Find experiences', to: '/browse',
  },
]

export const PARTNER_FEATURES = [
  { id: 'guide', icon: 'Compass', title: 'Become a local guide', body: 'Show visitors your city and earn per booking.', cta: 'Apply', to: '/become-a-guide' },
  { id: 'list', icon: 'Store', title: 'List or claim your business', body: 'Your page may already be on Vtopia. Make it yours for free.', cta: 'Get listed', to: '/list-your-experience' },
  { id: 'advertise', icon: 'Megaphone', title: 'Advertise to people ready to go', body: 'Sponsored spots reach people who are choosing what to do.', cta: 'Learn more', to: '/list-your-experience' },
]

/** Hero stats: real, conservative numbers (update when the catalogue grows). */
export const HERO_STATS = [
  ['1,200+', 'KC places'],
  ['260+', 'Restaurant menus'],
  ['AI', 'Trip planner'],
  ['Free', 'To use'],
]
