// The phone's block screen (block/BlockScreen.kt + block/anchors/AnchorPanel.kt), redrawn in the web
// for review at 412 px: the shield, the headline, where, Why, the Quick Strict place, Close in N, and in
// the middle "What's going on?" and the Instead card. The real one is native (Roborazzi images in CI);
// this copy follows it, same order, same words, same sizes.
import { useEffect, useMemo, useRef, useState } from 'react'
import { allFeelings, pickOrder, type Anchor, type AnchorPlan, type Feeling, type JournalEntry } from '../../../../shared/anchors'
import { InsteadCard } from '../../anchors/InsteadCard'
import { Icon } from '../../ui/Icon'
import { Btn, ListGroup, ListRow, cx } from '../../ui/kit'
import './dev-anchors.css'

export function BlockReplica({ plan, journal, seconds = 7, quick = false, why = false, feeling: startFeeling = null, words = null, reducedMotion, blocked, onSay }: {
  /** Null: not set up, the block screen as it was. */
  plan: AnchorPlan | null
  journal: JournalEntry[]
  seconds?: number; quick?: boolean; why?: boolean; feeling?: string | null
  /** Open the words field with this text. */
  words?: string | null
  reducedMotion?: boolean
  blocked?: (a: Anchor) => boolean
  onSay: (msg: string) => void
}) {
  const [whyOpen, setWhyOpen] = useState(why)
  const [left, setLeft] = useState(seconds)
  const [feeling, setFeeling] = useState<string | null>(startFeeling)
  const now = useMemo(() => new Date(), [])
  const order = useMemo(() => (plan ? pickOrder(plan, { now, feeling: feeling ?? undefined, journal, blocked }) : []), [plan, now, feeling, journal, blocked])
  // As on the phone: the bottom edge fades while there is more below (a long note, big text).
  const panel = useRef<HTMLDivElement>(null)
  const [more, setMore] = useState(false)
  const check = () => { const el = panel.current; setMore(!!el && el.scrollTop + el.clientHeight < el.scrollHeight - 1) }
  useEffect(() => {
    const el = panel.current
    if (!el) return
    check()
    const ro = new ResizeObserver(check)
    ro.observe(el)
    if (el.firstElementChild) ro.observe(el.firstElementChild)
    return () => ro.disconnect()
  })
  useEffect(() => {
    if (left <= 0) return
    const t = window.setTimeout(() => setLeft(left - 1), 1000)
    return () => window.clearTimeout(t)
  }, [left])
  const anchors = !!plan
  const feelings = plan?.ask ? plan.shown.map((id) => allFeelings(plan).find((f) => f.id === id)).filter((f): f is Feeling => !!f) : []
  return (
    <div className="bsr">
      <div className="bsr-mid">
        <span className={cx('bsr-icon', anchors && 'small')} aria-hidden><Icon name="shield" /></span>
        <h1 className="bsr-head">Gatekeeper kept this closed</h1>
        <p className="bsr-where">YouTube</p>
        {whyOpen && (
          <div className="bsr-why">
            <ListGroup>
              <ListRow title="Evenings" sub="Profile" />
              <ListRow title="Short videos" sub="App section" />
              <ListRow title="YouTube" sub="Where" />
            </ListGroup>
          </div>
        )}
        {anchors && (
          <div className="bsr-panel" ref={panel} data-more={more || undefined} onScroll={check}>
            {feelings.length > 0 && <Feelings feelings={feelings} picked={feeling} onPick={setFeeling} words={words} />}
            {order.length > 0 && (
              <InsteadCard order={order} reducedMotion={reducedMotion}
                onDid={(a) => onSay(`Logged: “${a.text}”. Close stays as it is.`)}
                onOpen={(a) => { onSay(`Opens ${a.kind === 'app' ? 'the app' : a.url}, and the block screen closes.`); return true }} />
            )}
          </div>
        )}
      </div>
      <div className="bsr-bottom">
        <Btn kind="text" icon="info" onClick={() => setWhyOpen(!whyOpen)}>{whyOpen ? 'Hide details' : 'Why was this blocked?'}</Btn>
        {/* Quick Strict's place (its own feature, unchanged): right above Close. */}
        {quick && (
          <button type="button" className="bsr-quick" onClick={() => onSay('Quick Strict is its own feature; this is only its place.')}>
            <span>Lock for 15 min</span><Icon name="chevDown" />
          </button>
        )}
        <button type="button" className={cx('pause-go state', left === 0 && 'ready', quick && 'tonal')} disabled={left > 0} onClick={() => onSay('Closes the block screen.')}
          aria-label={left > 0 ? `Close, in ${left} seconds` : 'Close'}>
          {left > 0 && <i className="pause-fill" style={{ animationDuration: `${seconds}s` }} aria-hidden />}
          <span className="pause-go-label t-num" aria-hidden>{left > 0 ? `Close in ${left}` : 'Close'}</span>
        </button>
      </div>
    </div>
  )
}

/** "What's going on?": one tap, no check mark (so a chip never changes width), and a few words if you like. */
function Feelings({ feelings, picked, onPick, words }: { feelings: Feeling[]; picked: string | null; onPick: (id: string | null) => void; words: string | null }) {
  const [editing, setEditing] = useState(words !== null)
  const [text, setText] = useState(words ?? '')
  return (
    <div className="bsr-feel">
      <h2 className="bsr-feel-h">What's going on?</h2>
      <div className="bsr-chips">
        {feelings.map((f) => (
          <button key={f.id} type="button" className={cx('chip state chip-filter', picked === f.id && 'sel')} aria-pressed={picked === f.id}
            onClick={() => onPick(picked === f.id ? null : f.id)}>{f.label}</button>
        ))}
      </div>
      {editing || text ? (
        <div className="col gap-4 bsr-words">
          <div className="field an-area">
            <label>A few words</label>
            <textarea value={text} rows={1} maxLength={280} autoFocus={words === ''} aria-label="A few words" onChange={(e) => setText(e.target.value)}
              onBlur={() => setEditing(false)} />
          </div>
          <span className="field-help">Only on this phone.</span>
        </div>
      ) : (
        <div className="bsr-only">
          <Btn kind="text" onClick={() => setEditing(true)}>Add a few words</Btn>
        </div>
      )}
    </div>
  )
}
