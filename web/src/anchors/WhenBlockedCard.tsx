// "When you're blocked" on the phone's Blocking page, right under Strict Mode and in its style: what
// the block screen shows, and a plain count of the times the person chose something else this week
// (no streaks, nothing to break). Only in the Android app: the plan lives on the phone.
import { useMemo } from 'react'
import { isSetUp, KIND_LABELS, summarize, usable, weekStart, type AnchorPlan } from '../../../shared/anchors'
import { Icon } from '../ui/Icon'
import { useAnchorSource, useHere, useJournal } from './source'
import '../styles/anchors.css'

/** "Breathe, note to self and something to do. Asks what's going on." (what's on, in the page's own names). */
export function planLine(plan: AnchorPlan): string {
  const kinds = [...new Set(plan.anchors.filter((a) => a.on && usable(a)).map((a) => a.kind))]
  const names = kinds.map((k, i) => (i === 0 ? KIND_LABELS[k] : KIND_LABELS[k].toLowerCase()))
  // At most three named; the rest counted, so the card stays two lines.
  const list = names.length > 3 ? `${names.slice(0, 3).join(', ')} and ${names.length - 3} more`
    : names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0] ?? ''
  return [list && `${list}.`, plan.ask && 'Asks what’s going on.'].filter(Boolean).join(' ')
}

export const choseLine = (n: number, span = 'this week') => `You chose something else ${n === 1 ? 'once' : `${n} times`} ${span}.`

/** The card itself; [plan] and [chose] are given, so the dev pages can show every state. */
export function WhenBlockedCardView({ plan, chose, onOpen }: { plan: AnchorPlan; chose: number; onOpen: () => void }) {
  const on = isSetUp(plan)
  return (
    <section className="strict-card3 wb-card" aria-label="When you're blocked">
      <button type="button" className="sc3" onClick={onOpen}>
        <span className="sc3-head">
          <span className="sc3-icon"><Icon name="idea" /></span>
          <span className="sc3-title">When you're blocked</span>
          <Icon name="chevRight" className="sc3-chev" />
        </span>
        <span className="sc3-line">{on ? planLine(plan) : 'A note from you, a breather or something to do, on the block screen.'}</span>
        {on && chose > 0 && <span className="wb-count">{choseLine(chose)}</span>}
      </button>
    </section>
  )
}

/** The card on Blocking: nothing outside the Android app (or in an app too old to keep a plan). */
export function WhenBlockedCard({ onOpen }: { onOpen: () => void }) {
  return useHere() ? <Live onOpen={onOpen} /> : null
}

function Live({ onOpen }: { onOpen: () => void }) {
  const src = useAnchorSource()
  const since = useMemo(() => weekStart(new Date()), [])
  const { entries } = useJournal(since)
  // Read again with the journal (it re-reads when the app comes back to the front).
  const plan = useMemo(() => src.plan(), [src, entries]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!plan) return null
  return <WhenBlockedCardView plan={plan} chose={summarize(entries, since, Date.now() + 1).chose} onOpen={onOpen} />
}
