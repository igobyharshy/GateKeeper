// The 10-second pause before loosening a profile (docs/work/blocking/plan.md (c)). A calm page over
// everything: the profile's name, one kind line, a bar that fills in 10 s. "Never mind" always
// leaves at once; "Continue" works only once the bar is full, and needs a tap. With reduced motion
// the bar stands still and a plain countdown shows instead. Back and Esc mean "Never mind".
import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { PAUSE_SECONDS } from '../../../shared/profiles'
import { Icon } from '../ui/Icon'
import { Btn, useBackCloses, useEsc } from '../ui/kit'

const PHONE = '(max-width: 860px)'
const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

export function PauseScreen({ title, line, seconds = PAUSE_SECONDS, reducedMotion = reduced(), onCancel, onContinue }: {
  title: string; line: string; seconds?: number; reducedMotion?: boolean; onCancel: () => void; onContinue: () => void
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
  useEffect(() => { actions.current?.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true }) }, [])
  const ready = left === 0
  // On a phone the pause has its own Back entry: leave through it, so Back and the button agree.
  const cancel = () => (window.matchMedia(PHONE).matches && history.state?.gkSheet ? history.back() : onCancel())
  return createPortal(
    <div className="pause" role="dialog" aria-modal aria-labelledby={titleId} aria-describedby={lineId}>
      <div className="pause-body">
        <span className="pause-icon"><Icon name="hourglass" /></span>
        <h2 id={titleId} className="pause-title">{title}</h2>
        <p id={lineId} className="pause-line">{line}</p>
        {reducedMotion
          ? <span className="pause-count t-num" aria-hidden>{left}</span>
          : <span className="pause-track" aria-hidden><i style={{ animationDuration: `${seconds}s` }} /></span>}
        <span className="sr-only" aria-live="polite">{ready ? 'Ready. You can continue.' : ''}</span>
      </div>
      <div className="pause-actions" ref={actions}>
        <Btn kind="text" onClick={cancel}>Never mind</Btn>
        <Btn disabled={!ready} onClick={onContinue} aria-label={ready ? 'Continue' : `Continue, in ${left} seconds`}>Continue</Btn>
      </div>
    </div>,
    document.body,
  )
}
