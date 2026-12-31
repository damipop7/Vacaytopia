import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'
import { RotateCcw } from 'lucide-react'
import FeedCard from '../components/feed/FeedCard'
import { useFeedPool } from '../hooks/useFeedPool'
import { useUserPrefs } from '../hooks/useRecommendations'
import { useWishlist } from '../hooks/useWishlist'
import { useVisits } from '../hooks/useVisits'
import { useAuthStore } from '../store/authStore'
import {
  nextBatch, applySignal, dwellSignal, emptyProfile, loadSession, saveSession, clearSession,
  historyProfile, combineProfiles,
} from '../lib/feedEngine'
import { buildSpatialIndex, nearby } from '../lib/proximity'

const FIRST_BATCH = 5
const BUFFER = 3 // keep this many unseen cards queued ahead

export default function FeedPage() {
  const { user } = useAuthStore()
  const { data: pool = [], isLoading, error } = useFeedPool()
  const prefs = useUserPrefs()
  const { isSaved, toggleSave } = useWishlist()
  const { canSync, visits, hasBeen, markVisited, unmarkVisited } = useVisits()
  const [visitPrompt, setVisitPrompt] = useState(null) // the place just marked "Been here"

  // "Been here" history (synced, explicit): places you've been leave the feed,
  // places like the ones you loved move up. Rebuilt from the saved choices.
  const byId = useMemo(() => new Map(pool.map(e => [e.id, e])), [pool])
  const history = useMemo(() => historyProfile(visits, byId), [visits, byId])
  const feedPrefs = useMemo(() => ({
    ...prefs,
    visitedIds: new Set(visits.keys()),
    loved: [...visits].filter(([, v]) => v.loved === true).map(([id]) => byId.get(id)).filter(Boolean),
  }), [prefs, visits, byId])

  const session = useMemo(() => loadSession(), [])
  const profileRef = useRef(session.profile)
  const seenRef = useRef(new Set(session.seen))
  const [items, setItems] = useState([])
  const [active, setActive] = useState(0)
  const [sessionLikes, setSessionLikes] = useState(() => new Set())
  const [toast, setToast] = useState(null)
  const scrollerRef = useRef(null)
  const shownAt = useRef({ id: null, t: 0 })
  const frameRef = useRef(null)
  const [height, setHeight] = useState(null)

  // Fill exactly the space between the header and the mobile bottom nav
  useLayoutEffect(() => {
    const fit = () => {
      const top = frameRef.current?.getBoundingClientRect().top ?? 64
      const bottomNav = window.matchMedia('(min-width: 768px)').matches ? 0 : 56
      setHeight(Math.max(320, window.innerHeight - top - bottomNav))
    }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [])

  const index = useMemo(() => buildSpatialIndex(pool), [pool])

  // scroll only the feed (scrollIntoView would also scroll the page around it)
  const scrollTo = i => {
    const box = scrollerRef.current
    if (box) box.scrollTo({ top: i * box.clientHeight, behavior: 'smooth' })
  }

  const persist = () => saveSession({ profile: profileRef.current, seen: seenRef.current })

  const more = useCallback((current, n) => {
    const exclude = new Set([...seenRef.current, ...current.map(e => e.id)])
    return nextBatch(pool, {
      profile: combineProfiles(history, profileRef.current), prefs: feedPrefs, seen: exclude,
      recent: current.slice(-3).map(e => e.category), position: current.length,
    }, n)
  }, [pool, feedPrefs, history])

  // first cards once the pool arrives (and after a reset)
  useEffect(() => {
    if (!pool.length || items.length) return
    // seen everything last time? start over rather than show an empty feed
    if (seenRef.current.size >= pool.length - FIRST_BATCH) seenRef.current = new Set()
    const f = requestAnimationFrame(() => setItems(more([], FIRST_BATCH)))
    return () => cancelAnimationFrame(f)
  }, [pool, items.length, more])

  const signal = useCallback((exp, kind, refresh = false) => {
    profileRef.current = applySignal(profileRef.current, exp, kind)
    persist()
    if (refresh) {
      // re-pick the queued cards right away so the change is felt on the next swipe
      setItems(cur => {
        const keep = cur.slice(0, active + 1)
        return [...keep, ...more(keep, BUFFER + 1)]
      })
      setToast(kind === 'hide' ? 'Got it — less like this' : 'Got it — more like this')
      if (kind === 'hide') requestAnimationFrame(() => scrollTo(active + 1))
    }
  }, [active, more])

  // which card is on screen + how long it stayed (dwell / skip signals)
  useEffect(() => {
    const box = scrollerRef.current
    if (!box) return
    const io = new IntersectionObserver(entries => {
      for (const en of entries) {
        if (!en.isIntersecting || en.intersectionRatio < 0.6) continue
        const id = en.target.dataset.id
        if (id === shownAt.current.id) continue
        const prev = shownAt.current
        if (prev.id) {
          const exp = items.find(e => String(e.id) === prev.id)
          const s = dwellSignal(Date.now() - prev.t)
          if (exp && s) { profileRef.current = applySignal(profileRef.current, exp, s) }
        }
        shownAt.current = { id, t: Date.now() }
        seenRef.current.add(items.find(e => String(e.id) === id)?.id ?? id)
        persist()
        const idx = items.findIndex(e => String(e.id) === id)
        setActive(idx)
        // keep a buffer of unseen cards ahead — picked with the latest taste
        if (idx >= items.length - BUFFER) {
          setItems(cur => { const add = more(cur, BUFFER + 1); return add.length ? [...cur, ...add] : cur })
        }
      }
    }, { root: box, threshold: [0.6] })
    box.querySelectorAll('.feed-card').forEach(el => io.observe(el))
    return () => io.disconnect()
  }, [items]) // eslint-disable-line react-hooks/exhaustive-deps

  // keyboard: ↓/j next, ↑/k previous
  useEffect(() => {
    const onKey = e => {
      if (e.target.closest?.('input, textarea')) return
      if (e.key === 'ArrowDown' || e.key === 'j') { e.preventDefault(); scrollTo(active + 1) }
      if (e.key === 'ArrowUp' || e.key === 'k') { e.preventDefault(); scrollTo(Math.max(0, active - 1)) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 1800)
    return () => clearTimeout(t)
  }, [toast])

  const liked = exp => (user ? isSaved(exp.id) : sessionLikes.has(exp.id))

  function like(exp) {
    const was = liked(exp)
    if (!was) signal(exp, 'like')
    if (user) toggleSave(exp.id) // explicit — saved to your list
    else {
      setSessionLikes(s => { const n = new Set(s); if (was) n.delete(exp.id); else n.add(exp.id); return n })
      if (!was) setToast('Liked for this visit — sign in to keep your likes')
    }
  }

  async function beenHere(exp) {
    if (!canSync) { setToast('Sign in to keep track of places you’ve been'); return }
    try {
      if (hasBeen(exp.id)) {
        await unmarkVisited(exp.id)
        setVisitPrompt(null)
        setToast('Removed from places you’ve been')
      } else {
        await markVisited(exp.id)
        setVisitPrompt(exp)
      }
    } catch {
      setToast('Couldn’t save that. Try again.')
    }
  }

  async function answerVisit(exp, loved) {
    setVisitPrompt(null)
    try {
      await markVisited(exp.id, loved)
      signal(exp, loved ? 'like' : 'hide')
      setToast(loved ? 'Noted — more places like this' : 'Noted — fewer like this')
    } catch {
      setToast('Couldn’t save that. Try again.')
    }
  }

  useEffect(() => {
    if (!visitPrompt) return
    const t = setTimeout(() => setVisitPrompt(null), 8000)
    return () => clearTimeout(t)
  }, [visitPrompt])

  async function share(exp) {
    const url = `${window.location.origin}/experience/${exp.id}`
    try {
      if (navigator.share) await navigator.share({ title: exp.title, url })
      else { await navigator.clipboard.writeText(url); setToast('Link copied') }
    } catch { /* cancelled */ }
  }

  function reset() {
    clearSession()
    profileRef.current = emptyProfile()
    seenRef.current = new Set()
    shownAt.current = { id: null, t: 0 }
    setActive(0)
    setItems([])
    scrollerRef.current?.scrollTo({ top: 0 })
    setToast('Fresh feed')
  }

  return (
    <>
      <Helmet>
        <title>For you — Kansas City feed | Vtopia</title>
        <meta name="description" content="Swipe through Kansas City spots picked for you. The feed learns what you like as you go." />
        <link rel="canonical" href="https://www.vtopia.world/feed" />
      </Helmet>
      <h1 className="sr-only">For you</h1>
      <div ref={frameRef} className="relative bg-navy" style={{ height: height ?? 'calc(100dvh - 120px)' }}>
        {error ? (
          <div className="h-full flex items-center justify-center text-white/70 text-sm px-6 text-center">Couldn’t load the feed. Check your connection and try again.</div>
        ) : isLoading || !items.length ? (
          <div className="h-full flex items-center justify-center text-white/50 text-sm animate-pulse">Finding Kansas City spots for you…</div>
        ) : (
          <div
            ref={scrollerRef}
            className="h-full overflow-y-auto snap-y snap-mandatory scrollbar-none md:max-w-[480px] md:mx-auto md:shadow-2xl"
            data-testid="feed"
          >
            {items.map((exp, i) => (
              <div key={exp.id} className="h-full">
                <FeedCard
                  exp={exp}
                  active={i === active}
                  liked={liked(exp)}
                  closeBy={Math.abs(i - active) <= 1 ? nearby(index, exp, { maxStreetMi: 0.6, k: 1 })[0] : null}
                  onSignal={signal}
                  onLike={like}
                  onShare={share}
                  beenHere={hasBeen(exp.id)}
                  onBeenHere={beenHere}
                />
              </div>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={reset}
          className="absolute top-3 right-3 md:right-[calc(50%-232px)] z-10 flex items-center gap-1 text-[11px] font-semibold text-white/80 bg-black/30 backdrop-blur px-2.5 py-1.5 rounded-pill hover:bg-black/50"
          title="Forget what the feed learned this visit"
        >
          <RotateCcw size={12} aria-hidden="true" /> Reset
        </button>

        {!user && items.length > 0 && active >= 6 && (
          <Link to="/interests" className="absolute top-12 left-1/2 -translate-x-1/2 z-10 text-[11px] font-semibold text-navy bg-gold-brand px-3 py-1.5 rounded-pill shadow">
            Take the interest quiz for a sharper feed
          </Link>
        )}

        {visitPrompt && (
          <div role="group" aria-label="How was it?" className="absolute bottom-24 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 bg-white text-navy px-3 py-2 rounded-pill shadow-lg text-xs font-semibold">
            <span className="pl-1">Been here. How was it?</span>
            <button type="button" onClick={() => answerVisit(visitPrompt, true)} className="px-2.5 py-1 rounded-pill bg-blue-brand text-white">Loved it</button>
            <button type="button" onClick={() => answerVisit(visitPrompt, false)} className="px-2.5 py-1 rounded-pill bg-blue-tint text-blue-brand">Not for me</button>
          </div>
        )}

        {toast && !visitPrompt && (
          <div role="status" className="absolute bottom-24 left-1/2 -translate-x-1/2 z-20 text-xs font-semibold bg-white text-navy px-4 py-2 rounded-pill shadow-lg">
            {toast}
          </div>
        )}
      </div>
    </>
  )
}
