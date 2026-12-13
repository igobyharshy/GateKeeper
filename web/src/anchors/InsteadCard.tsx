// The Instead card: one of the person's own anchors, chosen by their plan, with "Another" to see the
// next. The web's copy of the phone's card (block/anchors/AnchorPanel.kt), used on the profile pause
// (kinds that keep you on the screen) and on the dev pages' block screen. "Another" keeps its place
// whatever the card holds; nothing here holds anything back.
import { useEffect, useId, useRef, useState } from 'react'
import { anchorTitle, linkInfo, THINK_LABELS, type Anchor } from '../../../shared/anchors'
import { AppMark } from '../ui/AppMark'
import { Icon } from '../ui/Icon'
import { Btn, cx } from '../ui/kit'
import { Breathe } from './Breathe'
import { kindIcon } from './kinds'
import '../styles/anchors.css'

export function InsteadCard({ order, reducedMotion, onDid, onOpen, onBreathEnd, className }: {
  /** Best first (pickOrder). */
  order: Anchor[]
  reducedMotion?: boolean
  onDid?: (a: Anchor) => void
  /** Opens a link or app; true when it opened. */
  onOpen?: (a: Anchor) => boolean
  onBreathEnd?: (seconds: number) => void
  className?: string
}) {
  const [shownId, setShownId] = useState<string | null>(null)
  const [chosenId, setChosenId] = useState<string | null>(null)
  const [said, setSaid] = useState('')
  const [breathing, setBreathing] = useState(false)
  const labelId = useId()
  // A new order (a feeling was tapped) brings its best one to the front, unless you're already doing one.
  const engaged = useRef(false)
  engaged.current = breathing || chosenId !== null
  const first = useRef(order)
  useEffect(() => {
    if (first.current === order) return
    first.current = order
    if (!engaged.current) setShownId(null)
  }, [order])
  const current = order.find((a) => a.id === shownId) ?? order[0]
  if (!current) return null
  const another = () => {
    const next = order[(order.indexOf(current) + 1) % order.length]
    setShownId(next.id)
    setSaid(anchorTitle(next))
  }
  return (
    <section className={cx('inst', className)} aria-labelledby={labelId}>
      <div className="inst-head">
        <h2 id={labelId} className="inst-label">Instead</h2>
        {order.length > 1 && <Btn kind="text" onClick={another}>Another</Btn>}
      </div>
      <div key={current.id} className="inst-body">
        {current.kind === 'note' && <p className="inst-note">{current.text?.trim()}</p>}
        {current.kind === 'think' && (
          <dl className="inst-think">
            {(current.lines ?? []).map((line, i) => (line.trim() ? <div key={i}><dt>{THINK_LABELS[i]}</dt><dd>{line.trim()}</dd></div> : null))}
          </dl>
        )}
        {current.kind === 'do' && (
          <>
            <p className="inst-do">{current.text?.trim()}</p>
            {/* The button and "Chosen" share one height, so nothing under them moves. */}
            <div className="inst-act">
              {chosenId === current.id
                ? <span className="inst-chosen" role="status"><Icon name="check" />Chosen</span>
                : <Btn kind="tonal" onClick={() => { setChosenId(current.id); onDid?.(current) }}>I'll do this</Btn>}
            </div>
          </>
        )}
        {(current.kind === 'link' || current.kind === 'app') && <OpenContent a={current} onOpen={onOpen} />}
        {current.kind === 'breathe' && <Breathe minutes={current.minutes ?? 3} reducedMotion={reducedMotion} onEnd={onBreathEnd} onRunning={setBreathing} />}
      </div>
      <span className="sr-only" aria-live="polite">{said}</span>
    </section>
  )
}

function OpenContent({ a, onOpen }: { a: Anchor; onOpen?: (a: Anchor) => boolean }) {
  const info = a.kind === 'link' ? linkInfo(a.url ?? '') : null
  const title = anchorTitle(a)
  return (
    <>
      <div className="inst-open">
        {a.kind === 'app'
          ? <AppMark label={title} app={a.pkg} size={40} />
          : <span className="inst-mark"><Icon name={kindIcon(a)} /></span>}
        <span className="inst-open-text">
          <span className="inst-open-title">{title}</span>
          <span className="inst-open-kind">{a.kind === 'app' ? 'App' : info?.kindLabel ?? 'Link'}</span>
        </span>
      </div>
      <div className="inst-act"><Btn kind="tonal" onClick={() => onOpen?.(a)} aria-label={`Open ${title}`}>Open</Btn></div>
    </>
  )
}
