// The 10-second pause before loosening a profile (docs/work/blocking/plan.md (c)). A calm page over
// everything: the profile's name, one kind line, and a Continue button that is its own progress bar
// ("Continue in 7", a fill moving through it, like Close on the native block screen). The close
// button (✕, top right, like any full-screen page) always leaves at once without changing anything;
// "Continue" works only at zero, and needs a tap. With reduced motion the fill stays still and the
// label is a plain countdown. Back and Esc close it too. Quick Strict sits above Continue (QuickStrict.tsx):
// this phone in the phone app, every computer and browser elsewhere; locking closes the pause the same way.
// On a computer it's a dialog (or, in the profile editor, a card in the pane it holds back), as the Windows app's own.
import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { PAUSE_SECONDS } from '../../../shared/profiles'
import { Icon } from '../ui/Icon'
import { IBtn, cx, useBackCloses, useEsc, useNarrow } from '../ui/kit'
import { QuickStrictSlot } from './QuickStrict'

const PHONE = '(max-width: 860px)'
const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

export function PauseScreen({ title, line, seconds = PAUSE_SECONDS, reducedMotion = reduced(), quick = true, inline = false, onCancel, onContinue }: {
  title: string; line: string; seconds?: number; reducedMotion?: boolean; quick?: boolean
  /** Computers: part of the pane it holds back, not a page over everything. The list beside it still works. */
  inline?: boolean; onCancel: () => void; onContinue: () => void
}) {
  const [left, setLeft] = useState(seconds)
  const started = useRef(Date.now())
  const top = useRef<HTMLDivElement>(null)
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
  // Focus starts on Close: the safe way out (Continue is disabled at first).
  useEffect(() => { top.current?.querySelector<HTMLButtonElement>('.pause-x')?.focus({ preventScroll: true }) }, [])
  const ready = left === 0
  // A computer: a dialog, its buttons in a row along the bottom and Never mind among them.
  const desk = !useNarrow()
  // On a phone the pause has its own Back entry: leave through it, so Back and the button agree.
  const cancel = () => (window.matchMedia(PHONE).matches && history.state?.gkSheet ? history.back() : onCancel())
  const box = (
    <div ref={top} className={cx('pause', inline && 'inline')} role={inline ? 'group' : 'dialog'} aria-modal={inline ? undefined : true} aria-labelledby={titleId} aria-describedby={lineId}>
      <div className="pause-box">
      {!desk && <div className="pause-top">
        <IBtn className="pause-x" icon="close" label="Close without changing anything" onClick={cancel} />
      </div>}
      <div className="pause-body">
        <span className="pause-icon"><Icon name="hourglass" /></span>
        <h2 id={titleId} className="pause-title">{title}</h2>
        <p id={lineId} className="pause-line">{line}</p>
        <span className="sr-only" aria-live="polite">{ready ? 'Ready. You can continue.' : ''}</span>
      </div>
      <div className="pause-actions">
        {/* Locking is the opposite of going ahead: the pause closes as ✕ does, and nothing changes. */}
        {quick && <QuickStrictSlot onLocked={cancel} />}
        <button type="button" className={cx('pause-go state', ready && 'ready')} disabled={!ready} onClick={onContinue}
          aria-label={ready ? 'Continue' : `Continue, in ${left} seconds`}>
          {!ready && !reducedMotion && <i className="pause-fill" style={{ animationDuration: `${seconds}s` }} aria-hidden />}
          <span className="pause-go-label t-num" aria-hidden>{ready ? 'Continue' : `Continue in ${left}`}</span>
        </button>
        {desk && <button type="button" className="btn outlined state pause-x" onClick={cancel}>Never mind</button>}
      </div>
      </div>
    </div>
  )
  return inline ? box : createPortal(box, document.body)
}
