// Blocking → When you're blocked (/blocking/anchors): what the block screen shows the person instead.
// Opens ready to use: Breathe (one switch), "What's going on?" (one switch) and an add chip for each
// kind; a new one exists from its first words. Every change is saved at once, on this phone only.
// Nothing here loosens a block, so it stays open to change when Strict Mode is locked.
import { useMemo, useState } from 'react'
import {
  allFeelings, anchorLine, anchorTitle, blockedBy as blockedByProfiles, KIND_LABELS, LIMITS, usable,
  type Anchor, type AnchorPlan, type Feeling, type JournalEntry,
} from '../../../shared/anchors'
import { useStore } from '../store'
import { usePhoneInfo } from '../phone'
import { Icon } from '../ui/Icon'
import { Chip, ListGroup, ListRow, SectionHeader, Switch, TopBar, cx, useBack } from '../ui/kit'
import { haptic } from '../ui/haptic'
import { AnchorSheet, type PhoneApp } from './AnchorSheet'
import { kindIcon, newId, STARTERS } from './kinds'
import { usePlan, useJournal } from './source'
import { JOURNAL_PATH } from './paths'
import { NotHere } from './NotHere'
import '../styles/anchors.css'

const DAY = 86_400_000

type Toast = (msg: string, opts?: { action?: { label: string; run: () => void } }) => void

export function AnchorsPageView({ plan, here, saved, change, journal, blockedBy, checking, apps, toast, onBack, journalHref, initialOpen }: {
  plan: AnchorPlan; here: boolean; saved: boolean; change: (fn: (p: AnchorPlan) => AnchorPlan) => void
  journal: JournalEntry[]
  blockedBy: (a: Anchor) => string | null
  /** This phone's profiles are still loading: links and apps wait for them. */
  checking: boolean
  apps: PhoneApp[]; toast: Toast; onBack: () => void; journalHref: string
  /** Dev pages: a sheet already open. */
  initialOpen?: { a: Anchor; isNew: boolean }
}) {
  const [open, setOpen] = useState<{ a: Anchor; isNew: boolean } | null>(initialOpen ?? null)
  const upsert = (a: Anchor) => change((p) => {
    if (p.anchors.some((x) => x.id === a.id)) return { ...p, anchors: p.anchors.map((x) => (x.id === a.id ? a : x)) }
    return usable(a) && p.anchors.length < LIMITS.anchors ? { ...p, anchors: [...p.anchors, { ...a, createdAt: Date.now() }] } : p
  })
  const close = () => {
    const id = open?.a.id
    setOpen(null)
    // One left with nothing in it goes (Breathe is always there).
    change((p) => (p.anchors.some((x) => x.id === id && x.kind !== 'breathe' && !usable(x)) ? { ...p, anchors: p.anchors.filter((x) => x.id !== id) } : p))
  }
  const remove = (id: string) => {
    const at = plan.anchors.findIndex((x) => x.id === id)
    const a = plan.anchors[at]
    setOpen(null)
    if (!a) return
    change((p) => ({ ...p, anchors: p.anchors.filter((x) => x.id !== id) }))
    toast(`${KIND_LABELS[a.kind]} deleted`, {
      action: { label: 'Undo', run: () => change((p) => (p.anchors.some((x) => x.id === id) ? p : { ...p, anchors: [...p.anchors.slice(0, at), a, ...p.anchors.slice(at)] })) },
    })
  }
  const setOn = (id: string, on: boolean) => { haptic('tick'); change((p) => ({ ...p, anchors: p.anchors.map((x) => (x.id === id ? { ...x, on } : x)) })) }
  const setAsk = (ask: boolean) => { haptic('tick'); change((p) => ({ ...p, ask })) }
  const weekBlocks = useMemo(() => journal.filter((e) => e.at >= Date.now() - 7 * DAY).length, [journal])
  const full = plan.anchors.length >= LIMITS.anchors
  if (!here) return <NotHere title="When you're blocked" onBack={onBack} />
  return (
    <>
      <TopBar title="When you're blocked" back={onBack} />
      <div className="set-page an-page">
        <p className="an-intro">Shown on the block screen, one at a time. Only on this phone.</p>
        {!saved && <p className="an-intro err" role="alert">Couldn’t save on this phone. Try again.</p>}

        <SectionHeader title="On the block screen" />
        <ListGroup className="an-list">
          {plan.anchors.map((a) => {
            const by = a.kind === 'link' || a.kind === 'app' ? blockedBy(a) : null
            const title = anchorTitle(a)
            return (
              <ListRow key={a.id} className={cx('an-row', a.on && !by && 'on')} box lead={<Icon name={kindIcon(a)} />}
                title={title}
                sub={by ? `Blocked by ${by}, so it won’t show` : usable(a) ? anchorLine(a, plan) : 'Nothing to show yet'}
                onClick={() => setOpen({ a, isNew: false })}
                trail={<Switch on={a.on} label={title.length > 60 ? `${title.slice(0, 57)}…` : title} onChange={(on) => setOn(a.id, on)} />} />
            )
          })}
        </ListGroup>
        <div className="an-chips an-add" role="group" aria-label="Add to the block screen">
          {STARTERS.map((s) => (
            <Chip key={s.kind} kind="assist" icon="add" label={`Add ${s.label.toLowerCase()}`}
              onClick={() => (full ? toast(`You have ${LIMITS.anchors}. Delete one to add another.`) : setOpen({ a: { id: newId(), kind: s.kind, on: true }, isNew: true }))}>
              {s.label}
            </Chip>
          ))}
        </div>

        <SectionHeader title="What's going on?" />
        <ListGroup>
          <ListRow className="an-ask" box lead={<Icon name="mood" />} title="Ask on the block screen" sub="One tap. Kept in your journal on this phone."
            onClick={() => setAsk(!plan.ask)} trail={<Switch on={plan.ask} label="Ask what's going on" onChange={setAsk} />} />
        </ListGroup>
        {plan.ask && <Feelings plan={plan} change={change} toast={toast} />}

        <ListGroup className="an-journal">
          <ListRow box lead={<Icon name="book" />} title="Journal" sub={weekBlocks ? `${weekBlocks} ${weekBlocks === 1 ? 'block' : 'blocks'} in the last 7 days` : 'Each block screen, and how you felt'}
            href={journalHref} trail="chev" />
        </ListGroup>
      </div>
      {open && (
        <AnchorSheet key={open.a.id} anchor={open.a} isNew={open.isNew} plan={plan} journal={journal} blockedBy={blockedBy} checking={checking} apps={apps}
          onChange={upsert} onDelete={() => remove(open.a.id)} onClose={close} />
      )}
    </>
  )
}

/**
 * The feelings on the block screen: tap to show or hide one (up to 8). Your own are added here;
 * turning one of your own off removes it (Undo puts it back).
 */
function Feelings({ plan, change, toast }: { plan: AnchorPlan; change: (fn: (p: AnchorPlan) => AnchorPlan) => void; toast: Toast }) {
  const [adding, setAdding] = useState(false)
  const [text, setText] = useState('')
  const full = plan.shown.length >= LIMITS.shown
  const toggle = (f: Feeling) => {
    haptic('tick')
    const on = plan.shown.includes(f.id)
    const own = plan.own.some((x) => x.id === f.id)
    if (on && own) {
      const at = plan.own.findIndex((x) => x.id === f.id)
      const pos = plan.shown.indexOf(f.id)
      change((p) => ({ ...p, own: p.own.filter((x) => x.id !== f.id), shown: p.shown.filter((x) => x !== f.id) }))
      toast(`${f.label} removed`, {
        action: {
          label: 'Undo', run: () => change((p) => (p.own.some((x) => x.id === f.id) ? p : {
            ...p, own: [...p.own.slice(0, at), f, ...p.own.slice(at)], shown: [...p.shown.slice(0, pos), f.id, ...p.shown.slice(pos)].slice(0, LIMITS.shown),
          })),
        },
      })
      return
    }
    change((p) => ({ ...p, shown: on ? p.shown.filter((x) => x !== f.id) : p.shown.length < LIMITS.shown ? [...p.shown, f.id] : p.shown }))
  }
  const add = () => {
    const label = text.trim().slice(0, LIMITS.ownLabel)
    setText('')
    setAdding(false)
    if (!label) return
    const same = allFeelings(plan).find((f) => f.label.toLowerCase() === label.toLowerCase())
    if (same) { if (!plan.shown.includes(same.id)) toggle(same); return }
    const f = { id: `own-${newId().slice(0, 8)}`, label }
    change((p) => ({ ...p, own: [...p.own, f], shown: p.shown.length < LIMITS.shown ? [...p.shown, f.id] : p.shown }))
  }
  return (
    <div className="an-feel">
      <div className="an-chips" role="group" aria-label="Feelings on the block screen">
        {allFeelings(plan).map((f) => {
          const on = plan.shown.includes(f.id)
          return (
            <button key={f.id} type="button" className={cx('chip state chip-filter', on && 'sel')} aria-pressed={on} disabled={!on && full} onClick={() => toggle(f)}>
              {on && <Icon name="check" />}{f.label}
            </button>
          )
        })}
        {!adding && plan.own.length < LIMITS.own && <Chip kind="assist" icon="add" onClick={() => setAdding(true)}>Add your own</Chip>}
      </div>
      {adding && (
        <div className="field">
          <label>Your own</label>
          <input autoFocus value={text} maxLength={LIMITS.ownLabel} enterKeyHint="done" aria-label="Your own feeling"
            onChange={(e) => setText(e.target.value)} onBlur={add} onKeyDown={(e) => { if (e.key === 'Enter') add(); if (e.key === 'Escape') { setText(''); setAdding(false) } }} />
        </div>
      )}
      <span className="an-help">{full ? `Up to ${LIMITS.shown} on the block screen. Turn one off to show another.` : 'Tap to show or hide.'}</span>
    </div>
  )
}

/** The route: this phone's plan, its journal, profiles and apps. */
export default function AnchorsRoute() {
  const { blockSets, devices, toast, loaded } = useStore()
  const { plan, here, saved, change } = usePlan()
  const since = useMemo(() => Date.now() - 90 * DAY, [])
  const { entries } = useJournal(since)
  const info = usePhoneInfo()
  const onBack = useBack('/blocking')
  const apps = useMemo(() => devices.find((d) => d.id === info?.deviceId)?.meta?.apps ?? [], [devices, info?.deviceId])
  const guard = (a: Anchor) => blockedByProfiles(a, blockSets, [info?.deviceId])
  return (
    <AnchorsPageView plan={plan} here={here} saved={saved} change={change} journal={entries} blockedBy={guard} checking={!loaded} apps={apps}
      toast={toast} onBack={onBack} journalHref={JOURNAL_PATH} />
  )
}
