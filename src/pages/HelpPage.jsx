import { Link } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'

// Visitor help / FAQ. Keep answers true to how the site works today — the
// facts behind them are in docs/ (data-inventory.md, adr/). Each answer is
// plain text plus an optional link so the page stays easy to update.
const HELP_SECTIONS = [
  {
    heading: 'Getting started',
    items: [
      {
        q: 'What is Vtopia?',
        a: 'Vtopia is a free guide to local places — food, drinks, nightlife, culture and the outdoors — with AI that helps you plan your day. Now in Kansas City.',
      },
      {
        q: 'Is Vtopia free?',
        a: 'Yes. Browsing, saving, the AI search and the AI itinerary are free. If you book a paid experience through Vtopia, the service fee is already included in the price you see.',
      },
      {
        q: 'Do I need an account?',
        a: 'No — you can browse, search and use the map without one. An account lets you save places, get recommendations from your interests, generate itineraries, plan trips with friends and book.',
        link: { to: '/auth', label: 'Create an account' },
      },
    ],
  },
  {
    heading: 'Finding places',
    items: [
      {
        q: 'Where do listings, prices and ratings come from?',
        a: "From public sources: Google Places, each business's own website and local press. Ratings are public Google ratings. If we don't know a price, we leave it blank instead of guessing — so \"Free\" always means free. Prices are per person unless noted.",
      },
      {
        q: 'How do sorting and filters work?',
        a: 'On Browse you can filter by price level, rating, neighborhood, vibe and "open now", and sort by recommended, top rated, most reviewed, price, distance or name. Places with an unknown price or rating always sort last. Your filters are part of the page address, so you can share or bookmark a search; the words you type are not. The 3D map has the same price, rating and open-now filters.',
        link: { to: '/browse', label: 'Go to Browse' },
      },
      {
        q: 'How does AI search work?',
        a: 'Type what you want in your own words — "cheap date night with live music" — and AI turns it into filters. Your search text is not stored.',
      },
      {
        q: 'How are recommendations made?',
        a: 'From your interest answers and the places you save (saved places sync across your devices when you’re signed in). What you scroll past or tap in For You stays in your browser for that visit — it is never sent to us.',
        link: { to: '/interests', label: 'Set your interests' },
      },
      {
        q: 'What does “Been here” do?',
        a: 'In For You, tap “Been here” on a place you’ve visited and say whether you loved it. The feed stops showing it and looks for more like the places you loved. It’s saved to your account so it works on every device, it only ever comes from your tap (never your location), and you can see or delete it under Profile → Account.',
        link: { to: '/feed', label: 'Open For You' },
      },
    ],
  },
  {
    heading: 'Planning',
    items: [
      {
        q: 'How do AI itineraries work?',
        a: 'Answer a few questions and AI plans your days stop by stop, with travel times and what to do next at each place. Sign in to use it (up to 8 plans an hour). AI can be wrong — check hours and prices with the business before you go.',
        link: { to: '/itinerary', label: 'Plan a trip' },
      },
      {
        q: 'Can I plan with friends?',
        a: 'Yes. Create a trip, share the invite link, and everyone can add places, vote and see the plan as a list, calendar or map.',
        link: { to: '/trips', label: 'My trips' },
      },
    ],
  },
  {
    heading: 'Bookings',
    items: [
      {
        q: 'How do bookings and refunds work?',
        a: 'Payments are handled by Stripe — we never see your card number. Each experience shows its cancellation policy; generally, cancelling more than 24 hours ahead gets a full refund. Email support@vtopia.world with your booking reference.',
        link: { to: '/terms', label: 'Read the Terms' },
      },
      {
        q: 'Something on a listing is wrong.',
        a: "Places change hours and prices without telling us. Email support@vtopia.world with the listing's link and we'll fix it.",
      },
    ],
  },
  {
    heading: 'Your data',
    items: [
      {
        q: 'What do you store about me?',
        a: 'Only what you give us: your account, interest answers, saved places, reviews, trips and bookings. We never sell your data and use no tracking or advertising cookies.',
        link: { to: '/privacy', label: 'Privacy Policy' },
      },
      {
        q: 'How do I download or delete my data?',
        a: 'Go to Profile → Account and choose "Download my data" or "Delete account". If you have bookings, deletion is done by email (privacy@vtopia.world), because payment records must be kept.',
        link: { to: '/profile', label: 'Open your profile' },
      },
    ],
  },
  {
    heading: 'Businesses and guides',
    items: [
      {
        q: 'I own a business. How do I get listed or fix my listing?',
        a: 'Listing is free. Open your place and choose "Own this business? Claim listing", or submit a new experience.',
        link: { to: '/list-your-experience', label: 'List your experience' },
      },
      {
        q: 'Can I become a guide?',
        a: 'Yes — apply with your experience, languages and rates.',
        link: { to: '/become-a-guide', label: 'Become a guide' },
      },
    ],
  },
]

export default function HelpPage() {
  return (
    <div style={{ background: 'var(--bg)' }} className="min-h-screen">
      <Helmet>
        <title>Help & FAQ — Vtopia</title>
        <meta name="description" content="Answers about Vtopia: listings, prices, AI search, itineraries, trips, bookings and your data." />
      </Helmet>
      <div className="max-w-3xl mx-auto px-6 py-12">
        <div className="mb-10">
          <div className="text-xs font-bold tracking-widest uppercase text-gold-brand mb-2">Help</div>
          <h1 className="font-display font-black text-4xl text-navy mb-3">Help &amp; FAQ</h1>
          <p className="text-gray-500 text-sm">Can't find your answer? Email <a className="text-blue-brand underline" href="mailto:support@vtopia.world">support@vtopia.world</a>.</p>
        </div>

        {HELP_SECTIONS.map(section => (
          <section key={section.heading} className="mb-8" aria-labelledby={`help-${section.heading}`}>
            <h2 id={`help-${section.heading}`} className="font-display font-bold text-xl text-navy mb-3">{section.heading}</h2>
            <div className="bg-white border border-blue-brand/10 rounded-card divide-y divide-blue-brand/10">
              {section.items.map(item => (
                <details key={item.q} className="group p-5">
                  <summary className="cursor-pointer list-none flex items-center justify-between gap-4 font-semibold text-navy">
                    {item.q}
                    <span aria-hidden="true" className="text-blue-brand transition-transform group-open:rotate-45 text-xl leading-none">+</span>
                  </summary>
                  <p className="mt-3 text-sm text-gray-600 leading-relaxed">{item.a}</p>
                  {item.link && (
                    <Link to={item.link.to} className="mt-3 inline-block text-sm font-semibold text-blue-brand hover:underline">
                      {item.link.label} →
                    </Link>
                  )}
                </details>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  )
}
