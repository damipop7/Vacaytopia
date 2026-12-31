/**
 * The one heading style for page sections: an optional short label above a
 * Playfair title. The label is plain sentence case, not a spaced-out all-caps
 * "eyebrow", so sections don't all shout the same way. On white it is brand
 * blue: the old gold-on-white labels were too faint to read (contrast < 3:1).
 *
 *   <SectionHeading label="Browse by interest" title="What lights you up?" />
 *
 * tone="dark" is for navy or blue bands (white title).
 */
export default function SectionHeading({
  label,
  title,
  id,
  as = 'h2',
  align = 'center',
  tone = 'light',
  className = '',
  children,
}) {
  const Heading = as
  const alignCls = align === 'center' ? 'text-center mx-auto' : 'text-left'
  const titleCls = tone === 'dark' ? 'text-white' : 'text-navy'
  const labelCls = tone === 'dark' ? 'text-gold-brand' : 'text-blue-brand'
  return (
    <div className={`max-w-2xl ${alignCls} ${className}`} data-section-heading>
      {label && <p className={`text-sm font-semibold mb-1 ${labelCls}`}>{label}</p>}
      <Heading id={id} className={`font-display font-bold text-2xl md:text-3xl leading-tight ${titleCls}`}>
        {title}
      </Heading>
      {children}
    </div>
  )
}
