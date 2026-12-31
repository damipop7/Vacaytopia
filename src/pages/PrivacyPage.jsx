import { useNavigate } from 'react-router-dom'

// Keep in step with docs/legal/data-inventory.md (the fact sheet behind this page).
const SECTIONS = [
  {
    title: 'What we collect',
    body: `Only what you give us. Your account: email, a securely hashed password (or your Google sign-in), and your name and photo if you add them. Your interest answers, saved places, places you mark “Been here” in the For You feed (and whether you loved them), saved itineraries, group trips, reviews and bookings. For bookings we store your contact name, email and phone, any special requests, the amount and a Stripe payment reference — never your card number. If you send a partner form (list an experience, claim a listing, become a guide) we keep what you write in it. "List an experience" forms aren't linked to an account, so they're not in your download: email us for a copy.`,
  },
  {
    title: 'What stays on your device',
    body: `What you browse, skip or swipe, your Browse filters and scroll position, and your location for "Near Me" stay in your browser and are never stored by us. (Our error monitor, Sentry, does receive the address of the page when something breaks, and page-load timings for about 1 in 5 visits; see below.) Settings like dark map and language are saved on your device only. AI searches are turned into filters and are not stored.`,
  },
  {
    title: 'How we use it',
    body: `To show recommendations, run your itineraries and trips, process bookings and send booking emails, answer your messages, and keep Vtopia secure (for example limiting how often AI features can be used). We don't sell your data, we don't build advertising profiles, and we don't use advertising or tracking cookies.`,
  },
  {
    title: 'Who processes it for us',
    body: `Supabase (database and sign-in, US), Vercel (hosting), Stripe (payments — they handle card details), Anthropic (Claude, which powers AI search, chat and itineraries — receives the text you type into those features and listing details), Google (sign-in with Google, listing photos, and web fonts your browser loads), Resend (emails), Sentry (error reports, plus page-load and navigation timings with the page address for about 1 in 5 visits, to find slow pages), Formspree (newsletter sign-ups) and OpenFreeMap (map tiles, which see your IP address). Each gets only what it needs for that job.`,
  },
  {
    title: 'How long we keep it',
    body: `Account data stays until you delete your account. Booking records are kept for 7 years for tax and legal reasons. Abuse-protection counters use a scrambled (hashed) identifier and are deleted after 2 days. Partner forms are kept until handled and deleted on request.`,
  },
  {
    title: 'Your rights and choices',
    body: `Download everything we hold about you any time: Profile → Account → Download my data. Delete your account: Profile → Account → Delete account (if you have bookings, email us and we'll delete everything except the payment records we must keep). You can correct your details in your profile, change your email, or ask us anything at privacy@vtopia.world. We answer within 30 days. Depending on where you live (for example the EU, UK or California) you may also have the right to object, restrict processing or complain to a data protection authority.`,
  },
  {
    title: 'Security',
    body: `Everything is sent over HTTPS. Database rules (row-level security) let you read only your own private data. Passwords are hashed by Supabase Auth. Payment and AI keys stay on our servers, never in your browser. Found a problem? See our security policy on GitHub or email support@vtopia.world with "SECURITY" in the subject.`,
  },
  {
    title: 'Children',
    body: `Vtopia is for adults. Accounts and bookings require you to be 18 or older, and we don't knowingly collect data from children under 13.`,
  },
  {
    title: 'Changes and contact',
    body: `If we change what we collect we'll update this page and its date, and tell account holders about important changes by email. Questions or requests: privacy@vtopia.world.`,
  },
]

export default function PrivacyPage() {
  const navigate = useNavigate()

  return (
    <div style={{ background: 'var(--bg)' }} className="min-h-screen">
      <div className="max-w-3xl mx-auto px-6 py-12">
        <button
          onClick={() => navigate(-1)}
          className="text-sm text-gray-400 hover:text-blue-brand mb-8 flex items-center gap-1.5 transition-colors"
        >
          ← Back
        </button>

        <div className="mb-10">
          <div className="text-xs font-bold tracking-widest uppercase text-gold-brand mb-2">Legal</div>
          <h1 className="font-display font-black text-4xl text-navy mb-3">Privacy Policy</h1>
          <p className="text-gray-400 text-sm">Last updated: December 2026</p>
        </div>

        {/* Data promise banner */}
        <div className="bg-blue-brand text-white rounded-card p-6 mb-8 flex items-center gap-4">
          <div className="text-3xl flex-shrink-0">🔒</div>
          <div>
            <div className="font-bold text-base mb-1">Our data promise</div>
            <div className="text-white/80 text-sm leading-relaxed">
              Vtopia will never sell your data to anyone. We collect only what is necessary
              to give you great travel recommendations. Your data belongs to you.
            </div>
          </div>
        </div>

        {/* Sections */}
        <div className="flex flex-col gap-0">
          {SECTIONS.map((section, i) => (
            <div
              key={section.title}
              className="bg-white border border-blue-brand/10 p-6"
              style={{
                borderRadius: i === 0 ? '14px 14px 0 0' : i === SECTIONS.length - 1 ? '0 0 14px 14px' : '0',
                borderTopWidth: i === 0 ? '1.5px' : '0',
                borderBottomWidth: '1.5px',
              }}
            >
              <h2 className="font-display font-bold text-lg text-navy mb-3">
                {i + 1}. {section.title}
              </h2>
              <p className="text-sm text-gray-500 leading-relaxed">{section.body}</p>
            </div>
          ))}
        </div>

        <div className="mt-8 p-5 bg-blue-tint rounded-card border border-blue-brand/15 text-center">
          <div className="text-sm text-gray-500 mb-3">
            Questions about this policy? We're here to help.
          </div>
          <a
            href="mailto:privacy@vtopia.world"
            className="btn-primary text-sm inline-block"
          >
            Contact Privacy Team
          </a>
        </div>
      </div>
    </div>
  )
}
