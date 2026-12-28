/**
 * "Vtopia" in DM Sans 700 — always a capital V: utopia with a V for vacation.
 * V in blue (white on dark), "topia" in gold. Decorative; callers name it. */
export default function Wordmark({ light = false, className = '' }) {
  return (
    <span aria-hidden="true" className={`font-sans font-bold leading-none ${className}`} style={{ letterSpacing: '-0.04em' }}>
      <span className={light ? 'text-white' : 'text-blue-brand'}>V</span>
      <span className="text-gold-brand">topia</span>
    </span>
  )
}
