/**
 * Inline logo that scales with the surrounding text size (className like "text-2xl"):
 * route mark + "vtopia" wordmark. Use variant="light" on dark backgrounds.
 * Accessible name: "Vtopia".
 */
import { RouteMark } from './LogoMark'
import Wordmark from './Wordmark'

export default function BrandMark({ className = '', variant = 'default' }) {
  const light = variant === 'light'
  return (
    <span role="img" aria-label="Vtopia" className={`inline-flex items-center gap-[0.3em] ${className}`}>
      <RouteMark tone={light ? 'onDark' : 'onLight'} size={32} style={{ width: '1.15em', height: 'auto' }} />
      <Wordmark light={light} />
    </span>
  )
}
