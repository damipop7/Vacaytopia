import { Link } from 'react-router-dom'
import {
  Route, Search, Receipt, Clock, Layers, MessageCircle, Users, CreditCard,
  Compass, Store, Megaphone, ArrowRight,
} from 'lucide-react'
import { HOME_CITY } from '../../lib/cityConfig'
import SectionHeading from '../ui/SectionHeading'
import { TRAVELER_FEATURES, PARTNER_FEATURES } from './features'

const ICONS = { Route, Search, Receipt, Clock, Layers, MessageCircle, Users, CreditCard, Compass, Store, Megaphone }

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
            <span key={t} className="text-[11px] font-semibold bg-gold-tint text-navy rounded-pill px-2.5 py-1">{t}</span>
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
          <div className="w-fit bg-blue-tint text-navy rounded-2xl rounded-bl-sm px-3 py-1.5">Yes, there’s a kids’ menu and…</div>
        </div>
      )
    case 'group':
      return (
        <div className="mt-4 flex -space-x-2" aria-hidden="true">
          {['A', 'J', 'M', '+3'].map((n, i) => (
            <span key={n} className={`w-8 h-8 rounded-full border-2 border-white flex items-center justify-center text-[11px] font-bold ${i === 3 ? 'bg-gold-brand text-navy' : 'bg-blue-brand text-white'}`}>{n}</span>
          ))}
        </div>
      )
    default:
      return null
  }
}

// On phones every tile is one compact row (icon, title, one line, arrow): the
// full tiles with previews made this section several screens long. From the
// sm breakpoint up it is the grid with previews.
function FeatureTile({ f }) {
  const Icon = ICONS[f.icon]
  const hero = f.size === 'hero'
  return (
    <Link
      to={f.to}
      data-testid="feature-tile"
      className={`group relative flex items-center gap-3 sm:block rounded-card p-3 sm:p-6 border transition-all sm:hover:-translate-y-1 hover:shadow-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold-brand ${
        hero
          ? 'sm:col-span-2 md:row-span-2 bg-blue-brand text-white border-transparent'
          : `bg-white border-blue-brand/10 hover:border-blue-brand/30 ${f.size === 'wide' ? 'sm:col-span-2' : ''}`
      }`}
    >
      <div className="flex items-start justify-between gap-3 flex-shrink-0">
        <span className={`w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl flex items-center justify-center ${hero ? 'bg-gold-brand text-navy' : 'bg-blue-tint text-blue-brand'}`}>
          <Icon size={20} strokeWidth={1.8} aria-hidden="true" />
        </span>
        {f.tag && (
          <span className={`hidden sm:inline text-[11px] font-semibold rounded-pill px-2 py-1 ${hero ? 'bg-white/15 text-gold-brand' : 'bg-gold-tint text-navy'}`}>{f.tag}</span>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <h3 className={`font-display font-bold text-base sm:mt-4 ${hero ? 'sm:text-2xl md:text-3xl' : 'sm:text-lg text-navy'}`}>{f.title}</h3>
        <p className={`mt-0.5 sm:mt-1.5 text-xs sm:text-sm leading-relaxed line-clamp-1 sm:line-clamp-none ${hero ? 'text-white/70 max-w-md' : 'text-gray-500'}`}>{f.body}</p>
        <div className="hidden sm:block"><Preview kind={f.preview} /></div>
        <span className={`hidden sm:inline-flex mt-5 items-center gap-1 text-sm font-semibold ${hero ? 'text-gold-brand' : 'text-blue-brand'}`}>
          {f.cta} <ArrowRight size={15} className="transition-transform group-hover:translate-x-1" aria-hidden="true" />
        </span>
      </div>
      <ArrowRight size={16} className={`sm:hidden flex-shrink-0 ${hero ? 'text-gold-brand' : 'text-blue-brand'}`} aria-hidden="true" />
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
    <section className="py-12 sm:py-20 px-4 sm:px-6 bg-[var(--bg)]" aria-labelledby="what-vtopia-does">
      <div className="max-w-6xl mx-auto">
        <SectionHeading
          id="what-vtopia-does"
          label="Everything in one place"
          title={`Your travel agent, guide and booking desk for ${HOME_CITY}.`}
          className="mb-6 sm:mb-12"
        >
          <p className="mt-3 text-gray-500 text-sm sm:text-base">Plan it, find it, check the prices, bring your friends and book it, without ten open tabs.</p>
        </SectionHeading>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2 sm:gap-4">
          {TRAVELER_FEATURES.map(f => <FeatureTile key={f.id} f={f} />)}
        </div>

        <div className="mt-8 sm:mt-14 rounded-card bg-navy p-5 sm:p-8 md:p-10">
          <div className="md:flex md:items-end md:justify-between gap-6 mb-4 sm:mb-6">
            <SectionHeading as="h3" tone="dark" align="left" label="For locals & businesses" title="Grow with Vtopia." />
            <p className="hidden sm:block text-white/60 text-sm max-w-md mt-2 md:mt-0">Share your city as a guide, or put your place in front of people deciding what to do tonight.</p>
          </div>
          <div className="grid md:grid-cols-3 gap-2 sm:gap-4">
            {PARTNER_FEATURES.map(f => {
              const Icon = ICONS[f.icon]
              return (
                <Link key={f.id} to={f.to} data-testid="partner-tile" className="group flex items-center gap-3 sm:block rounded-card bg-white/5 border border-white/10 p-3 sm:p-5 hover:bg-white/10 transition-colors">
                  <Icon size={20} className="text-gold-brand flex-shrink-0" aria-hidden="true" />
                  <div className="font-semibold text-white sm:mt-3 flex-1 min-w-0">{f.title}</div>
                  <p className="hidden sm:block text-white/60 text-sm mt-1">{f.body}</p>
                  <span className="sm:mt-3 inline-flex items-center gap-1 text-sm font-semibold text-gold-brand">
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
