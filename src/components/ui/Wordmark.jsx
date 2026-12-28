/** "vtopia" in DM Sans 700: v in blue (white on dark), "topia" in gold. Decorative; callers name it. */
export default function Wordmark({ light = false, className = '' }) {
  return (
    <span aria-hidden="true" className={`font-sans font-bold leading-none ${className}`} style={{ letterSpacing: '-0.04em' }}>
      <span className={light ? 'text-white' : 'text-blue-brand'}>v</span>
      <span className="text-gold-brand">topia</span>
    </span>
  )
}
