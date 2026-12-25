import { Link } from 'react-router-dom'
import {
  Sparkles, Search, Receipt, Clock, Layers, MessageCircle, Users, CreditCard,
  Compass, Store, Megaphone, ArrowRight,
} from 'lucide-react'
import { HOME_CITY } from '../../lib/cityConfig'
import { TRAVELER_FEATURES, PARTNER_FEATURES } from './features'

const ICONS = { Sparkles, Search, Receipt, Clock, Layers, MessageCircle, Users, CreditCard, Compass, Store, Megaphone }

/** Small, static "screenshot" for each tile — shows the feature instead of describing it. */
function Preview({ kind }) {
  switch (kind) {
    case 'itinerary':
      return (
        <div className="mt-5 space-y-2" aria-hidden="true">
          {[['10:00', 'Coffee in the Crossroads', '12 min walk'], ['12:30', 'BBQ lunch, $12–28', '8 min drive'], ['15:00', 'Nelson-Atkins Museum · Free', '']].map(([t, s, d]) => (
            <div key={t} className="flex items-center gap-3 bg-white/10 rounded-xl px-3 py-2">
              <span className="font-mono text-[11px] text-gold-brand w-10">{t}</span>
              <span className="text-sm text-white/90 flex-1 truncate">{s}</span>
              {d && <span className="text-[10px] text-white/50 whitespace-nowrap">{d}</span>}
            </div>
          ))}
        </div>
      )
    case 'search':
      return (
        <div className="mt-4 flex items-center gap-2 bg-blue-tint rounded-pill px-3 py-2 text-xs text-gray-500" aria-hidden="true">
          <Search size={13} className="text-blue-brand" /> “cheap date night with live music”
        </div>
      )
    case 'menu':
      return (
        <div className="mt-4 flex flex-wrap gap-1.5" aria-hidden="true">
          {['Most items $8–40', 'Burnt ends $16', '$$'].map(t => (
            <span key={t} className="text-[11px] font-semibold bg-gold-tint text-[#0D1B3E] rounded-pill px-2.5 py-1">{t}</span>
          ))}
        </div>
      )
    case 'open':
      return (
        <div className="mt-4 flex gap-1.5" aria-hidden="true">
          <span className="text-[11px] font-semibold bg-green-50 text-green-700 rounded-pill px-2.5 py-1">● Open now</span>
          <span className="text-[11px] font-semibold bg-blue-tint text-blue-brand rounded-pill px-2.5 py-1">Closes 11 pm</span>
        </div>
      )
    case 'chat':
      return (
        <div className="mt-4 space-y-1.5 text-[11px]" aria-hidden="true">
          <div className="ml-auto w-fit bg-blue-brand text-white rounded-2xl rounded-br-sm px-3 py-1.5">Is it kid-friendly?</div>
          <div className="w-fit bg-blue-tint text-[#0D1B3E] rounded-2xl rounded-bl-sm px-3 py-1.5">Yes, there’s a kids’ menu and…</div>
        </div>
      )
    case 'group':
      return (
        <div className="mt-4 flex -space-x-2" aria-hidden="true">
          {['A', 'J', 'M', '+3'].map((n, i) => (
            <span key={n} className={`w-8 h-8 rounded-full border-2 border-white flex items-center justify-center text-[11px] font-bold ${i === 3 ? 'bg-gold-brand text-[#0D1B3E]' : 'bg-blue-brand text-white'}`}>{n}</span>
          ))}
        </div>
      )
    default:
      return null
  }
}

function FeatureTile({ f }) {
  const Icon = ICONS[f.icon]
  const hero = f.size === 'hero'
  return (
    <Link
      to={f.to}
      data-testid="feature-tile"
      className={`group relative rounded-card p-6 border transition-all hover:-translate-y-1 hover:shadow-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold-brand ${
        hero
          ? 'sm:col-span-2 md:row-span-2 bg-gradient-to-br from-blue-brand to-[#0D1B3E] text-white border-transparent'
          : `bg-white border-blue-brand/10 hover:border-blue-brand/30 ${f.size === 'wide' ? 'sm:col-span-2' : ''}`
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <span className={`w-11 h-11 rounded-2xl flex items-center justify-center ${hero ? 'bg-gold-brand text-[#0D1B3E]' : 'bg-blue-tint text-blue-brand'}`}>
          <Icon size={22} strokeWidth={1.8} aria-hidden="true" />
        </span>
        {f.tag && (
          <span className={`text-[10px] font-bold uppercase tracking-wider rounded-pill px-2 py-1 ${hero ? 'bg-white/15 text-gold-brand' : 'bg-gold-tint text-[#0D1B3E]'}`}>{f.tag}</span>
        )}
      </div>
      <h3 className={`font-display font-bold mt-4 ${hero ? 'text-2xl md:text-3xl' : 'text-lg text-[#0D1B3E]'}`}>{f.title}</h3>
      <p className={`mt-1.5 text-sm leading-relaxed ${hero ? 'text-white/70 max-w-md' : 'text-gray-500'}`}>{f.body}</p>
      <Preview kind={f.preview} />
      <span className={`mt-5 inline-flex items-center gap-1 text-sm font-semibold ${hero ? 'text-gold-brand' : 'text-blue-brand'}`}>
        {f.cta} <ArrowRight size={15} className="transition-transform group-hover:translate-x-1" aria-hidden="true" />
      </span>
    </Link>
  )
}

/**
 * Homepage section: everything Vtopia does, in one glance — a bento grid of
 * traveler features (each tile links to the feature) and a band for locals and
 * businesses. Content lives in ./features.js so tests can check every link.
 */
export default function WhatVtopiaDoes() {
  return (
    <section className="py-20 px-6 bg-[var(--bg)]" aria-labelledby="what-vtopia-does">
      <div className="max-w-6xl mx-auto">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <div className="text-xs font-bold tracking-widest uppercase text-gold-brand mb-2">Everything in one place</div>
          <h2 id="what-vtopia-does" className="font-display font-bold text-3xl md:text-4xl text-[#0D1B3E]">
            Your travel agent, guide and booking desk for {HOME_CITY}.
          </h2>
          <p className="mt-3 text-gray-500">Plan it, find it, check the prices, bring your friends and book it, without ten open tabs.</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
          {TRAVELER_FEATURES.map(f => <FeatureTile key={f.id} f={f} />)}
        </div>

        <div className="mt-14 rounded-card bg-[#0D1B3E] p-8 md:p-10">
          <div className="md:flex md:items-end md:justify-between gap-6 mb-6">
            <div>
              <div className="text-xs font-bold tracking-widest uppercase text-gold-brand mb-2">For locals &amp; businesses</div>
              <h3 className="font-display font-bold text-2xl text-white">Grow with Vtopia.</h3>
            </div>
            <p className="text-white/60 text-sm max-w-md mt-2 md:mt-0">Share your city as a guide, or put your place in front of people deciding what to do tonight.</p>
          </div>
          <div className="grid md:grid-cols-3 gap-4">
            {PARTNER_FEATURES.map(f => {
              const Icon = ICONS[f.icon]
              return (
                <Link key={f.id} to={f.to} data-testid="partner-tile" className="group rounded-2xl bg-white/5 border border-white/10 p-5 hover:bg-white/10 transition-colors">
                  <Icon size={22} className="text-gold-brand" aria-hidden="true" />
                  <div className="font-semibold text-white mt-3">{f.title}</div>
                  <p className="text-white/60 text-sm mt-1">{f.body}</p>
                  <span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-gold-brand">
                    {f.cta} <ArrowRight size={14} className="transition-transform group-hover:translate-x-1" aria-hidden="true" />
                  </span>
                </Link>
              )
            })}
          </div>
        </div>
      </div>
    </section>
  )
}
