// A day sealed: the first time you see a finished good day, its stars fill one by
// one while the well-spent time counts up, then one soft haptic pulse. Rare and earned (DESIGN.md,
// Motion & Haptics): only a day that is over, only 3 stars or more, only once per day. Bad days get
// their stars and nothing else. Transform and opacity only; with reduced motion, the end state at once
// (and the haptic, which isn't motion).
import { useEffect, useRef, useState } from 'react'
import { fmtDuration } from '../../../shared/stats'
import { haptic } from '../ui/haptic'
import { Icon } from '../ui/Icon'

/** Earned: a day that is over, with 3 stars or more. Today "so far" never plays (that would reward opening the app). */
export function sealEarned(key: string, today: string, stars: number | null): boolean {
  return key < today && (stars ?? 0) >= 3
}

const SEEN = 'gk-sealed:'
/**
 * True the first time a day is seen sealed on this device (then never again, even after a reload).
 */
export function firstSeal(owner: string, key: string): boolean {
  const k = SEEN + owner + ':' + key
  const known = decided.get(k)
  if (known !== undefined) return known // the same page asking twice (React dev renders twice) gets the same answer
  let first = false
  try {
    first = !localStorage.getItem(k)
    if (first) localStorage.setItem(k, '1')
  } catch {
    // storage blocked: no moment rather than one every time
  }
  decided.set(k, first)
  return first
}
const decided = new Map<string, boolean>()

/** Timing (ms): each star lands in STAR, the next starts STAGGER later, then the row settles. */
const STAR = 280
const STAGGER = 140
const SETTLE = 240
export const sealLength = (stars: number) => (Math.max(1, stars) - 1) * STAGGER + STAR + SETTLE

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * The stars of a sealed day, and two short lines under them: "A 4-star day" / "2h 55m well spent" (the hero already names the day).
 * [play] plays the moment (pass false for a day already seen: the same layout, still).
 */
export function SealedStars({ stars, wellS, when, play, size = 22, reduced }: {
  stars: number; wellS: number; when: string; play: boolean; size?: number; reduced?: boolean
}) {
  const still = !play || reduced || reducedMotion()
  const [shown, setShown] = useState(still ? wellS : 0)
  const raf = useRef(0)
  useEffect(() => {
    if (!play) { setShown(wellS); return }
    // The pulse lands with the last star (immediately when nothing moves).
    const t = window.setTimeout(() => haptic('milestone'), still ? 0 : sealLength(stars) - SETTLE)
    if (still) { setShown(wellS); return () => window.clearTimeout(t) }
    const t0 = performance.now(), len = sealLength(stars) - SETTLE
    const step = (now: number) => {
      const x = Math.min(1, (now - t0) / len)
      setShown(wellS * (1 - Math.pow(1 - x, 3)))
      if (x < 1) raf.current = requestAnimationFrame(step)
    }
    raf.current = requestAnimationFrame(step)
    return () => { window.clearTimeout(t); cancelAnimationFrame(raf.current) }
  }, [play, still, stars, wellS])
  return (
    <span className={`seal${still ? '' : ' play'}`} style={{ ['--seal-n' as string]: stars, ['--seal-star' as string]: `${STAR}ms`, ['--seal-stagger' as string]: `${STAGGER}ms`, ['--seal-settle' as string]: `${SETTLE}ms` }}>
      <span className="seal-stars" aria-hidden>
        {[1, 2, 3, 4, 5].map((i) => (
          <span key={i} className="seal-star" style={{ ['--i' as string]: i - 1, width: size, height: size }}>
            <Icon name="starO" size={size} className="seal-o" />
            {i <= stars && <Icon name="star" size={size} className="seal-on" />}
          </span>
        ))}
      </span>
      {/* The count-up is for the eyes; a screen reader hears the line once, as it ends. */}
      <span className="seal-line" aria-hidden>
        <span>A {stars}-star day</span>
        <span><span className="t-num">{fmtDuration(Math.round(shown / 60) * 60)}</span> well spent</span>
      </span>
      <span className="sr-only">{when}: a {stars}-star day, {fmtDuration(wellS)} well spent</span>
    </span>
  )
}
