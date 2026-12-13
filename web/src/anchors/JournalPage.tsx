// When you're blocked → Journal (/blocking/anchors/journal): each block screen this phone logged,
// newest first, and what they add up to: how often you chose something else (a plain count, never a
// streak), how you felt, and when blocks happen. Tap one to fix the feeling, add a few words or
// delete it. Only on this phone; Delete all is in the menu.
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  anchorTitle, busiestHours, chose, feelingLabel, LIMITS, summarize, weekStart,
  type AnchorPlan, type JournalEntry, type JournalSummary,
} from '../../../shared/anchors'
import { Icon } from '../ui/Icon'
import { Btn, Chip, Confirm, Dialog, ListGroup, ListRow, SectionHeader, Seg, TopBar, cx, useBack } from '../ui/kit'
import { MoreMenu } from '../ui/Menu'
import { useStore } from '../store'
import { usePlan, useJournal, type EntryChange } from './source'
import { NotHere } from './NotHere'
import '../styles/anchors.css'

const DAY = 86_400_000
const PAGE = 100
type Span = 'week' | 'month'
type Toast = (msg: string, opts?: { action?: { label: string; run: () => void } }) => void

const time = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
function dayLabel(ms: number, now: number): string {
  const d = new Date(ms); d.setHours(0, 0, 0, 0)
  const t = new Date(now); t.setHours(0, 0, 0, 0)
  const days = Math.round((t.getTime() - d.getTime()) / DAY)
  if (days === 0) return 'Today'
  if (days === 1) return 'Yesterday'
  return d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'short' })
}
const hourLabel = (h: number) => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`

export function JournalPageView({ plan, here = true, entries, edit, toast, onBack, now = Date.now(), initialOpen }: {
  plan: AnchorPlan
  /** False outside the Android app: the journal lives on the phone. */
  here?: boolean
  /** Newest first, the last 30 days at least. */
  entries: JournalEntry[]
  edit: (c: EntryChange) => boolean
  toast: Toast; onBack: () => void; now?: number
  /** Dev pages: this entry's sheet already open. */
  initialOpen?: string
}) {
  const [span, setSpan] = useState<Span>('week')
  const [limit, setLimit] = useState(PAGE)
  const [openId, setOpenId] = useState<string | null>(initialOpen ?? null)
  const [askAll, setAskAll] = useState(false)
  const from = span === 'week' ? weekStart(new Date(now)) : now - 30 * DAY
  const list = useMemo(() => entries.filter((e) => e.at >= from && e.at <= now), [entries, from, now])
  const sum = useMemo(() => summarize(list, from, now + 1), [list, from, now])
  const open = entries.find((e) => e.id === openId) ?? null
  useEffect(() => setLimit(PAGE), [span])
  const remove = (e: JournalEntry) => {
    setOpenId(null)
    if (!edit({ id: e.id, delete: true })) { toast('Couldn’t change the journal on this phone.'); return }
    toast('Deleted', { action: { label: 'Undo', run: () => void edit({ restore: e }) } })
  }
  const groups = useMemo(() => {
    const out: { label: string; items: JournalEntry[] }[] = []
    for (const e of list.slice(0, limit)) {
      const label = dayLabel(e.at, now)
      if (out[out.length - 1]?.label !== label) out.push({ label, items: [] })
      out[out.length - 1].items.push(e)
    }
    return out
  }, [list, limit, now])
  const spanWords = span === 'week' ? 'this week' : 'in the last 30 days'
  if (!here) return <NotHere title="Journal" onBack={onBack} />
  return (
    <>
      <TopBar title="Journal" back={onBack} actions={entries.length > 0 && (
        <MoreMenu>
          <button type="button" className="menu-item danger" onClick={() => setAskAll(true)}><Icon name="trash" />Delete all</button>
        </MoreMenu>
      )} />
      <div className="set-page an-page jr-page">
        <div className="jr-span"><Seg full value={span} onChange={setSpan} items={[{ value: 'week', label: 'This week' }, { value: 'month', label: '30 days' }]} /></div>
        {list.length === 0 ? (
          <p className="jr-sum">{entries.length ? `No blocks ${spanWords}.` : 'Each block screen shows up here, with how you felt and what you chose. Only on this phone.'}</p>
        ) : (
          <>
            <p className="jr-sum">
              <b>{list.length} {list.length === 1 ? 'block' : 'blocks'}</b> {spanWords}.
              {sum.chose > 0 && ` You chose something else ${sum.chose === 1 ? 'once' : `${sum.chose} times`}.`}
              <span className="jr-only"> Only on this phone.</span>
            </p>
            <FeelingBars plan={plan} sum={sum} />
            <HourColumns hours={sum.hours} />
            {sum.chosen.length > 0 && (
              <>
                <SectionHeader title="What you chose" />
                <ListGroup>
                  {sum.chosen.slice(0, 5).map((c) => {
                    const a = plan.anchors.find((x) => x.id === c.id)
                    return <ListRow key={c.id} title={a ? anchorTitle(a) : 'Something you removed'} meta={<span className="t-num">{c.count === 1 ? 'Once' : `${c.count} times`}</span>} />
                  })}
                </ListGroup>
              </>
            )}

            <SectionHeader title="Blocks" />
            {groups.map((g) => (
              <section key={g.label} className="jr-day" aria-label={g.label}>
                <h3 className="jr-day-h">{g.label}</h3>
                <ListGroup>
                  {g.items.map((e) => <EntryRow key={e.id} e={e} plan={plan} onOpen={() => setOpenId(e.id)} />)}
                </ListGroup>
              </section>
            ))}
            {list.length > limit && <div className="jr-more"><Btn kind="text" onClick={() => setLimit(limit + PAGE)}>Show more</Btn></div>}
          </>
        )}
      </div>
      {open && <EntrySheet key={open.id} e={open} plan={plan} edit={edit} onDelete={remove} onClose={() => setOpenId(null)} />}
      {askAll && (
        <Confirm title="Delete the whole journal?" body="Every block screen it holds, with feelings and words, goes from this phone. Your plan stays." confirm="Delete all" danger
          onConfirm={() => { if (edit({ deleteAll: true })) toast('Journal deleted'); else toast('Couldn’t change the journal on this phone.') }} onClose={() => setAskAll(false)} />
      )}
    </>
  )
}

function EntryRow({ e, plan, onOpen }: { e: JournalEntry; plan: AnchorPlan; onOpen: () => void }) {
  const a = e.anchor ? plan.anchors.find((x) => x.id === e.anchor) : undefined
  const did = chose(e)
  const line = [time(e.at), e.feeling ? feelingLabel(plan, e.feeling) : null, did ? `Chose ${a ? anchorTitle(a) : 'something else'}` : null].filter(Boolean).join(' · ')
  return (
    <ListRow className="jr-row" title={e.where && e.where !== e.what ? `${e.what} · ${e.where}` : e.what}
      sub={<>{line}{e.note && <span className="jr-note">{e.note}</span>}</>}
      onClick={onOpen} trail="chev" />
  )
}

/** How you felt: one bar per feeling, most first, with its count at the tip; blocks with no feeling last, in grey. */
function FeelingBars({ plan, sum }: { plan: AnchorPlan; sum: JournalSummary }) {
  const rows = [...sum.feelings.map((f) => ({ id: f.id, label: feelingLabel(plan, f.id), count: f.count, none: false }))]
  if (!rows.length && !plan.ask) {
    return <><SectionHeader title="How you felt" /><p className="an-help jr-pad">Turn on “What’s going on?” to see this.</p></>
  }
  if (sum.none) rows.push({ id: 'none', label: 'Not named', count: sum.none, none: true })
  const max = Math.max(1, ...rows.map((r) => r.count))
  return (
    <>
      <SectionHeader title="How you felt" />
      <ul className="jr-bars" aria-label="How you felt">
        {rows.map((r) => (
          <li key={r.id} className={cx('jr-bar', r.none && 'none')}>
            <span className="jr-bar-name">{r.label}</span>
            <span className="jr-bar-track" aria-hidden><i style={{ width: `${(r.count / max) * 100}%` }} /></span>
            <span className="jr-bar-n t-num">{r.count}</span>
          </li>
        ))}
      </ul>
    </>
  )
}

/**
 * When blocks happen: 24 columns, midnight to midnight. A column's count shows above the chart when
 * it's tapped (or focused); the table under it, for screen readers, has them all.
 */
function HourColumns({ hours }: { hours: number[] }) {
  const [pick, setPick] = useState<number | null>(null)
  const max = Math.max(1, ...hours)
  const total = hours.reduce((s, n) => s + n, 0)
  const busy = busiestHours(hours)
  const readout = pick != null
    ? `${hourLabel(pick)} – ${hourLabel((pick + 1) % 24)}: ${hours[pick]} ${hours[pick] === 1 ? 'block' : 'blocks'}`
    : busy ? `Most blocks: ${busy}` : `${total} ${total === 1 ? 'block' : 'blocks'}`
  const plot = useRef<HTMLDivElement>(null)
  const at = (clientX: number) => {
    const r = plot.current?.getBoundingClientRect()
    if (!r) return null
    return Math.min(23, Math.max(0, Math.floor(((clientX - r.left) / r.width) * 24)))
  }
  return (
    <>
      <SectionHeader title="When blocks happen" />
      <div className="jr-hours">
        <p className="jr-readout t-num" aria-live="polite">{readout}</p>
        <div ref={plot} className="jr-plot" role="group" tabIndex={0} aria-label="Blocks by hour of the day. Arrow keys go through the hours."
          onKeyDown={(e) => {
            const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
            if (!d) return
            e.preventDefault()
            setPick((p) => (p == null ? (d > 0 ? 0 : 23) : (p + d + 24) % 24))
          }}
          onBlur={() => setPick(null)}
          onPointerDown={(e) => setPick(at(e.clientX))} onPointerMove={(e) => { if (e.pointerType === 'mouse') setPick(at(e.clientX)) }}
          onPointerLeave={(e) => { if (e.pointerType === 'mouse') setPick(null) }}>
          {hours.map((n, h) => (
            <span key={h} className={cx('jr-col', pick === h && 'on')}>
              {n > 0 && <i style={{ height: `${Math.max(4, (n / max) * 100)}%` }} />}
            </span>
          ))}
        </div>
        <div className="jr-axis" aria-hidden><span>12 AM</span><span>6 AM</span><span>12 PM</span><span>6 PM</span></div>
        {/* A table ignores the 1 px box of .sr-only, so a wrapper hides it. */}
        <div className="sr-only">
          <table>
            <caption>Blocks by hour</caption>
            <tbody>{hours.map((n, h) => <tr key={h}><th scope="row">{hourLabel(h)}</th><td>{n}</td></tr>)}</tbody>
          </table>
        </div>
      </div>
    </>
  )
}

/** One block: fix the feeling, add or change a few words, or delete it. Changes save as you go. */
function EntrySheet({ e, plan, edit, onDelete, onClose }: {
  e: JournalEntry; plan: AnchorPlan; edit: (c: EntryChange) => boolean
  /** Deletes it; [latest] is the entry as it stands now, for Undo. */
  onDelete: (latest: JournalEntry) => void
  onClose: () => void
}) {
  const [feeling, setFeeling] = useState(e.feeling ?? null)
  const [note, setNote] = useState(e.note ?? '')
  const saved = useRef(e.note ?? '')
  const latest = useRef(note)
  latest.current = note
  const flush = () => { if (latest.current !== saved.current) { saved.current = latest.current; edit({ id: e.id, note: latest.current.trim() || null }) } }
  useEffect(() => { const t = window.setTimeout(flush, 600); return () => window.clearTimeout(t) }, [note]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => flush(), []) // eslint-disable-line react-hooks/exhaustive-deps
  const ids = [...plan.shown, ...plan.own.map((f) => f.id).filter((id) => !plan.shown.includes(id))]
  if (e.feeling && !ids.includes(e.feeling)) ids.push(e.feeling)
  const a = e.anchor ? plan.anchors.find((x) => x.id === e.anchor) : undefined
  const when = `${dayLabel(e.at, Date.now())}, ${time(e.at)}`
  return (
    <Dialog title={e.what} onClose={onClose} close>
      <p className="an-help">{[when, e.where && e.where !== e.what ? e.where : null, e.profile ? `Profile: ${e.profile}` : null].filter(Boolean).join(' · ')}</p>
      {chose(e) && <p className="jr-chose"><Icon name="check" />Chose {a ? anchorTitle(a) : 'something else'}</p>}
      <div className="col gap-8">
        <span className="an-label" id="jr-feel">What was going on?</span>
        <div className="an-chips" role="group" aria-labelledby="jr-feel">
          {ids.map((id) => (
            <Chip key={id} kind="filter" sel={feeling === id} onClick={() => {
              const next = feeling === id ? null : id
              setFeeling(next)
              edit({ id: e.id, feeling: next })
            }}>{feelingLabel(plan, id)}</Chip>
          ))}
        </div>
      </div>
      <div className="col gap-4">
        <div className="field an-area">
          <label>A few words</label>
          <textarea value={note} rows={3} maxLength={LIMITS.entryNote} aria-label="A few words" onChange={(ev) => setNote(ev.target.value)} onBlur={flush} />
        </div>
        {note.length >= LIMITS.entryNote * 0.8 && <span className="field-help t-num">{note.length} / {LIMITS.entryNote}</span>}
      </div>
      <div className="an-del"><Btn kind="error-text" icon="trash" onClick={() => {
        saved.current = latest.current
        onDelete({ ...e, feeling: feeling ?? undefined, note: latest.current.trim() || undefined })
      }}>Delete</Btn></div>
    </Dialog>
  )
}

/** The route: this phone's journal (30 days) and plan. */
export default function JournalRoute() {
  const { toast } = useStore()
  const { plan, here } = usePlan()
  const since = useMemo(() => Date.now() - 31 * DAY, [])
  const { entries, edit } = useJournal(since)
  const onBack = useBack('/blocking/anchors')
  return <JournalPageView plan={plan} here={here} entries={entries} edit={edit} toast={toast} onBack={onBack} />
}
