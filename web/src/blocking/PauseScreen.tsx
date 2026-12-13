// The 10-second pause before loosening a profile (docs/work/blocking/plan.md (c)). A calm page over
// everything: the profile's name, one kind line, and a Continue button that is its own progress bar
// ("Continue in 7", a fill moving through it, like Close on the native block screen). "Never mind"
// always leaves at once; "Continue" works only at zero, and needs a tap. With reduced motion the fill
// stays still and the label is a plain countdown. Back and Esc mean "Never mind". In the phone app,
// Quick Strict sits above Continue (QuickStrict.tsx); locking closes the pause, like Never mind.
import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { PAUSE_SECONDS } from '../../../shared/profiles'
import { Icon } from '../ui/Icon'
import { Btn, cx, useBackCloses, useEsc } from '../ui/kit'
import { canQuickLock, QuickStrictSlot } from './QuickStrict'
import { PauseAnchor } from '../anchors/PauseAnchor'

const PHONE = '(max-width: 860px)'
const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

export function PauseScreen({ title, line, seconds = PAUSE_SECONDS, reducedMotion = reduced(), quick = canQuickLock(), onCancel, onContinue }: {
  title: string; line: string; seconds?: number; reducedMotion?: boolean; quick?: boolean; onCancel: () => void; onContinue: () => void
}) {
  const [left, setLeft] = useState(seconds)
  const started = useRef(Date.now())
  const actions = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const lineId = useId()
  useEsc(onCancel)
  useBackCloses(onCancel)
  // Real time, so switching apps neither resets nor skips it.
  useEffect(() => {
    const t = window.setInterval(() => {
      const l = Math.max(0, seconds - Math.floor((Date.now() - started.current) / 1000))
      setLeft(l)
      if (l === 0) window.clearInterval(t)
    }, 200)
    return () => window.clearInterval(t)
  }, [seconds])
  // Focus starts on Never mind: the safe way out (Continue is disabled at first).
  useEffect(() => { actions.current?.querySelector<HTMLButtonElement>('.pause-never')?.focus({ preventScroll: true }) }, [])
  const ready = left === 0
  // On a phone the pause has its own Back entry: leave through it, so Back and the button agree.
  const cancel = () => (window.matchMedia(PHONE).matches && history.state?.gkSheet ? history.back() : onCancel())
  return createPortal(
    <div className="pause" role="dialog" aria-modal aria-labelledby={titleId} aria-describedby={lineId}>
      <div className="pause-body">
        <span className="pause-icon"><Icon name="hourglass" /></span>
        <h2 id={titleId} className="pause-title">{title}</h2>
        <p id={lineId} className="pause-line">{line}</p>
        <PauseAnchor />
        <span className="sr-only" aria-live="polite">{ready ? 'Ready. You can continue.' : ''}</span>
      </div>
      <div className="pause-actions" ref={actions}>
        {/* Locking is the opposite of going ahead: the pause closes as Never mind, and nothing changes. */}
        {quick && <QuickStrictSlot onLocked={cancel} />}
        <button type="button" className={cx('pause-go state', ready && 'ready')} disabled={!ready} onClick={onContinue}
          aria-label={ready ? 'Continue' : `Continue, in ${left} seconds`}>
          {!ready && !reducedMotion && <i className="pause-fill" style={{ animationDuration: `${seconds}s` }} aria-hidden />}
          <span className="pause-go-label t-num" aria-hidden>{ready ? 'Continue' : `Continue in ${left}`}</span>
        </button>
        <Btn kind="text" className="pause-never" onClick={cancel}>Never mind</Btn>
      </div>
    </div>,
    document.body,
  )
}
