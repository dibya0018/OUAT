import { useEffect, useMemo, useState } from 'react'
import { productDisplayImages } from '../../../lib/productImages'
import { productTitleParts } from '../../../lib/productTitle'
import { cx } from '../../../lib/format'

const ROTATE_MS = 4500

/**
 * The jewellery hero photograph: opens on `opening` (shown at once, before the products load),
 * then crossfades through each piece's main photo.
 * Pauses while hovered or focused, and only moves on its own when motion is welcome.
 * `className` sizes the frame; the photos fill it.
 */
export default function JewelleryHeroSlides({ products, opening, className }) {
  const slides = useMemo(() => {
    const pieces = (products ?? [])
      .map((p) => ({ p, img: productDisplayImages(p.images).primary }))
      .filter(({ img }) => img?.src)
      // Sorted by name so changing the grid's sort order doesn't reshuffle the slideshow.
      .sort((a, b) => a.p.name.localeCompare(b.p.name))
      .map(({ p, img }) => ({
        key: p.id,
        src: img.src,
        alt: img.alt || p.name,
        name: productTitleParts(p.name).title,
      }))
    return [{ key: 'opening', ...opening }, ...pieces]
  }, [products, opening])

  const count = slides.length
  const [active, setActive] = useState(0)
  const [paused, setPaused] = useState(false)
  const [reduceMotion, setReduceMotion] = useState(false)

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => setReduceMotion(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])

  useEffect(() => {
    if (reduceMotion || paused || count < 2) return undefined
    const id = window.setInterval(() => setActive((i) => (i + 1) % count), ROTATE_MS)
    return () => window.clearInterval(id)
  }, [reduceMotion, paused, count])

  return (
    <div
      className={cx('relative overflow-hidden bg-sand', className)}
      role="region"
      aria-roledescription="carousel"
      aria-label="Photos of the jewellery"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setPaused(false)
      }}
    >
      {slides.map((s, i) => (
        <img
          key={s.key}
          src={s.src}
          alt={i === active % count ? s.alt : ''}
          aria-hidden={i !== active % count || undefined}
          className={cx(
            'absolute inset-0 h-full w-full object-cover transition-opacity duration-1000 ease-[var(--ease-out-soft)]',
            s.position ?? 'object-center',
            i === active % count ? 'opacity-100' : 'opacity-0',
          )}
          fetchPriority={i === 0 ? 'high' : undefined}
          decoding="async"
        />
      ))}

      {count > 1 && (
        <div className="absolute right-4 bottom-4 flex items-center gap-2 rounded-full bg-white/70 px-3 py-2 backdrop-blur-sm sm:right-6 sm:bottom-6">
          {slides.map((s, i) => (
            <button
              key={s.key}
              type="button"
              onClick={() => setActive(i)}
              aria-label={s.name ? `Show ${s.name}` : 'Show the opening photo'}
              aria-current={i === active % count || undefined}
              className={cx(
                'h-2 rounded-full transition-all duration-200',
                i === active % count ? 'w-6 bg-primary' : 'w-2 bg-ink/30 hover:bg-ink/50',
              )}
            />
          ))}
        </div>
      )}
    </div>
  )
}
