/**
 * VtopiaLogo — route mark + wordmark (logo D4a; UI sizes use the plain route).
 *   variant — "dark" (default: blue on light backgrounds) | "light" (white on dark)
 *   size    — "sm" (24 px mark), "md" (32 px, default), "lg" (40 px)
 * Accessible name: "Vtopia".
 */
import { RouteMark } from './LogoMark'
import Wordmark from './Wordmark'

const SIZES = { sm: [24, 'text-lg'], md: [32, 'text-xl'], lg: [40, 'text-2xl'] }

export default function VtopiaLogo({ variant = 'dark', size = 'md', className = '' }) {
  const [mark, text] = SIZES[size] ?? SIZES.md
  const light = variant === 'light'
  return (
    <span role="img" aria-label="Vtopia" className={`inline-flex items-center gap-2 select-none ${className}`}>
      <RouteMark tone={light ? 'onDark' : 'onLight'} size={mark} />
      <Wordmark light={light} className={text} />
    </span>
  )
}
