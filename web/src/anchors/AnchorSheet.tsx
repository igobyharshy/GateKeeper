// One anchor, in a sheet: its words (or link, app, minutes), when it may show and for which feelings.
// Every change is saved as it's made (no Save). A new one exists from its first words; one left empty
// is dropped when the sheet closes. Links and apps are checked against this phone's profiles as you
// type or pick: one that's blocked is never saved ("Blocked by Work hours."), so it can't be a way round.
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import {
  BREATHE_MINUTES, feelingLabel, helpedStats, KIND_LABELS, LIMITS, linkInfo, THINK_LABELS, timeOfDay, TIMES, timesLine,
  type Anchor, type AnchorPlan, type JournalEntry, type TimeOfDay,
} from '../../../shared/anchors'
import { AppMark } from '../ui/AppMark'
import { Icon } from '../ui/Icon'
import { Btn, Chip, Dialog, Field, Seg, cx } from '../ui/kit'
import { Breathe } from './Breathe'

export interface PhoneApp { pkg: string; label: string }

/** Small things anyone could do in two minutes (suggestions only; the person's own words win). */
const DO_IDEAS = ['Drink a glass of water', 'Stretch for two minutes', 'Step outside', 'Text a friend', 'Tidy one small thing']

const DAY = 86_400_000

export function AnchorSheet({ anchor, isNew, plan, journal, blockedBy, checking = false, apps, onChange, onDelete, onClose }: {
  anchor: Anchor; isNew: boolean; plan: AnchorPlan; journal: JournalEntry[]
  /** The profile that blocks this link or app on this phone, or null. */
  blockedBy: (a: Anchor) => string | null
  /** The profiles are still loading: a link or app is kept only once they're checked. */
  checking?: boolean
  /** This phone's apps, for "App to open". */
  apps: PhoneApp[]
  onChange: (a: Anchor) => void
  onDelete?: () => void
  onClose: () => void
}) {
  const [a, setA] = useState(anchor)
  const commit = (next: Anchor) => { setA(next); onChange(next) }
  const first = useRef<HTMLElement | null>(null)
  const focusFirst = (el: HTMLElement | null) => { if (!first.current) first.current = el }
  return (
    <Dialog title={a.kind === 'breathe' ? 'Breathe' : KIND_LABELS[a.kind]} onClose={onClose} close full={a.kind === 'app'}
      initialFocus={isNew ? first : undefined} className="an-sheet">
      {a.kind === 'note' && (
        <Area label="Your note" value={a.text ?? ''} max={LIMITS.note} rows={5} inputRef={focusFirst}
          placeholder="Something you'd want to read in that moment" onChange={(text) => commit({ ...a, text })} />
      )}
      {a.kind === 'think' && <ThinkFields a={a} commit={commit} inputRef={focusFirst} />}
      {a.kind === 'do' && <DoFields a={a} commit={commit} inputRef={focusFirst} />}
      {a.kind === 'link' && <LinkFields a={a} commit={commit} blockedBy={blockedBy} checking={checking} inputRef={focusFirst} />}
      {a.kind === 'app' && <AppFields a={a} commit={commit} blockedBy={blockedBy} checking={checking} apps={apps} inputRef={focusFirst} />}
      {a.kind === 'breathe' && <BreatheFields a={a} commit={commit} />}

      <WhenFields a={a} journal={journal} commit={commit} />
      {plan.ask && <ForFields a={a} plan={plan} commit={commit} />}
      {!isNew && <Stats a={a} journal={journal} />}
      {!isNew && onDelete && a.kind !== 'breathe' && (
        <div className="an-del"><Btn kind="error-text" icon="trash" onClick={onDelete}>Delete</Btn></div>
      )}
    </Dialog>
  )
}

type Commit = (a: Anchor) => void
type Ref = (el: HTMLElement | null) => void

/** A multi-line field that grows with its text; the count shows near the limit. */
function Area({ label, value, max, rows = 2, placeholder, onChange, inputRef }: {
  label: string; value: string; max: number; rows?: number; placeholder?: string; onChange: (v: string) => void; inputRef?: Ref
}) {
  return (
    <div className="col gap-4">
      <div className="field an-area">
        <label>{label}</label>
        <textarea ref={inputRef} value={value} rows={rows} maxLength={max} placeholder={placeholder} aria-label={label}
          onChange={(e) => onChange(e.target.value)} />
      </div>
      {value.length >= max * 0.8 && <span className="field-help an-count t-num" aria-live="polite">{value.length} / {max}</span>}
    </div>
  )
}

function ThinkFields({ a, commit, inputRef }: { a: Anchor; commit: Commit; inputRef: Ref }) {
  const lines = [0, 1, 2].map((i) => a.lines?.[i] ?? '')
  return (
    <div className="col gap-16">
      <p className="an-lede">How would it go if you opened it?</p>
      {THINK_LABELS.map((label, i) => (
        <Area key={label} label={label} value={lines[i]} max={LIMITS.line} inputRef={i === 0 ? inputRef : undefined}
          onChange={(v) => commit({ ...a, lines: lines.map((l, k) => (k === i ? v : l)) })} />
      ))}
    </div>
  )
}

function DoFields({ a, commit, inputRef }: { a: Anchor; commit: Commit; inputRef: Ref }) {
  const text = a.text ?? ''
  return (
    <div className="col gap-12">
      <div className="field">
        <label>Something small to do</label>
        <input ref={inputRef} value={text} maxLength={LIMITS.do} onChange={(e) => commit({ ...a, text: e.target.value })}
          onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
      </div>
      {!text.trim() && (
        <div className="an-chips" role="group" aria-label="Ideas">
          {DO_IDEAS.map((idea) => <Chip key={idea} kind="assist" onClick={() => commit({ ...a, text: idea })}>{idea}</Chip>)}
        </div>
      )}
    </div>
  )
}

function LinkFields({ a, commit, blockedBy, checking, inputRef }: { a: Anchor; commit: Commit; blockedBy: (a: Anchor) => string | null; checking: boolean; inputRef: Ref }) {
  const [url, setUrl] = useState(a.url ?? '')
  const [touched, setTouched] = useState(false)
  const helpId = useId()
  const info = linkInfo(url)
  const blocked = info && !checking ? blockedBy({ ...a, url: info.url }) : null
  const bad = url.trim() !== '' && !info
  // Only a real address that isn't blocked on this phone is kept.
  const keep = (v: string) => {
    const i = linkInfo(v)
    if (i && !checking && !blockedBy({ ...a, url: i.url })) { if (i.url !== a.url) commit({ ...a, url: i.url }) }
    else if (!v.trim() && a.url) commit({ ...a, url: undefined })
  }
  // Typed while the profiles were loading: kept once they're checked.
  useEffect(() => { if (!checking) keep(url) }, [checking]) // eslint-disable-line react-hooks/exhaustive-deps
  const change = (v: string) => { setUrl(v); keep(v) }
  const help = checking && info ? 'Checking your profiles…'
    : blocked ? `Blocked by ${blocked}. Choose something your profiles allow.`
      : bad && touched ? 'That isn’t a web address.'
        : info ? [info.kindLabel, info.handle ?? info.domain].join(' · ') : 'A website, a YouTube video or channel.'
  return (
    <div className="col gap-16">
      <div className="col gap-4">
        <div className={cx('field', (blocked || (bad && touched)) && 'err')}>
          <label>Address</label>
          <input ref={inputRef} value={url} inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={LIMITS.url}
            aria-invalid={!!blocked || (bad && touched)} aria-describedby={helpId}
            onChange={(e) => change(e.target.value)} onBlur={() => setTouched(true)} />
        </div>
        <span id={helpId} className={cx('field-help', (blocked || (bad && touched)) && 'err')} role={blocked ? 'alert' : undefined}>{help}</span>
      </div>
      <Field label="Name (optional)" value={a.text ?? ''} placeholder={info?.label} onChange={(text) => commit({ ...a, text: text.slice(0, LIMITS.title) })} />
    </div>
  )
}

function AppFields({ a, commit, blockedBy, checking, apps, inputRef }: { a: Anchor; commit: Commit; blockedBy: (a: Anchor) => string | null; checking: boolean; apps: PhoneApp[]; inputRef: Ref }) {
  const [q, setQ] = useState('')
  const needle = q.trim().toLowerCase()
  const list = useMemo(() => [...apps].sort((x, y) => x.label.localeCompare(y.label)), [apps])
  const shown = list.filter((x) => !needle || x.label.toLowerCase().includes(needle) || x.pkg.toLowerCase().includes(needle))
  if (!apps.length) return <p className="an-lede">This phone hasn’t listed its apps yet. Open Gatekeeper again in a minute.</p>
  return (
    <div className="col gap-8">
      <div className="field">
        <Icon name="search" />
        <input ref={inputRef} value={q} placeholder="Search apps" aria-label="Search apps" onChange={(e) => setQ(e.target.value)} />
      </div>
      {checking && <span className="an-help">Checking your profiles…</span>}
      <div className="an-apps" role="radiogroup" aria-label="App to open">
        {shown.map((x) => {
          const by = checking ? null : blockedBy({ ...a, pkg: x.pkg, text: x.label })
          const on = a.pkg === x.pkg
          return (
            <button key={x.pkg} type="button" role="radio" aria-checked={on} disabled={!!by || checking} className={cx('an-app state', on && 'on')}
              onClick={() => commit({ ...a, pkg: x.pkg, text: x.label })}>
              <AppMark label={x.label} app={x.pkg} size={32} />
              <span className="an-app-text">
                <span className="an-app-name">{x.label}</span>
                {by && <span className="an-app-sub">Blocked by {by}</span>}
              </span>
              {on && <Icon name="check" className="an-app-check" />}
            </button>
          )
        })}
        {!shown.length && <p className="an-lede">No app matches.</p>}
      </div>
    </div>
  )
}

function BreatheFields({ a, commit }: { a: Anchor; commit: Commit }) {
  const [trying, setTrying] = useState(false)
  const minutes = a.minutes ?? 3
  return (
    <div className="col gap-16">
      <div className="col gap-8">
        <span className="an-label" id="an-min">How long</span>
        <div aria-labelledby="an-min" role="group">
          <Seg full value={String(minutes)} onChange={(v) => commit({ ...a, minutes: Number(v) })}
            items={BREATHE_MINUTES.map((m) => ({ value: String(m), label: `${m} min` }))} />
        </div>
      </div>
      {trying ? <div className="an-try"><Breathe key={minutes} minutes={minutes} autoStart /></div>
        : <div><Btn kind="tonal" icon="play" onClick={() => setTrying(true)}>Try it now</Btn></div>}
    </div>
  )
}

function WhenFields({ a, journal, commit }: { a: Anchor; journal: JournalEntry[]; commit: Commit }) {
  const times = a.times ?? []
  const toggle = (t: TimeOfDay) => {
    const next = times.includes(t) ? times.filter((x) => x !== t) : TIMES.map((x) => x.id).filter((x) => x === t || times.includes(x))
    // All four is the same as any time.
    commit({ ...a, times: next.length === TIMES.length ? undefined : next.length ? next : undefined })
  }
  const busiest = useMemo(() => {
    const since = Date.now() - 30 * DAY
    const n = new Map<TimeOfDay, number>()
    let total = 0
    for (const e of journal) if (e.at >= since) { const t = timeOfDay(new Date(e.at)); n.set(t, (n.get(t) ?? 0) + 1); total++ }
    if (total < 5) return null
    const top = [...n].sort((x, y) => y[1] - x[1])[0]
    return TIMES.find((t) => t.id === top[0])?.label ?? null
  }, [journal])
  return (
    <div className="col gap-8">
      <span className="an-label" id="an-when">When</span>
      <div className="an-chips" role="group" aria-labelledby="an-when">
        {TIMES.map((t) => <Chip key={t.id} kind="filter" sel={times.includes(t.id)} onClick={() => toggle(t.id)}>{t.label}</Chip>)}
      </div>
      <span className="an-help">{times.length ? timesLine(times) : 'Any time.'}{busiest ? ` Most of your blocks: ${busiest}.` : ''}</span>
    </div>
  )
}

function ForFields({ a, plan, commit }: { a: Anchor; plan: AnchorPlan; commit: Commit }) {
  const picked = a.feelings ?? []
  // The feelings on the block screen, and any this one is already for.
  const ids = [...plan.shown, ...picked.filter((f) => !plan.shown.includes(f))]
  const toggle = (id: string) => {
    const next = picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]
    commit({ ...a, feelings: next.length ? next : undefined })
  }
  return (
    <div className="col gap-8">
      <span className="an-label" id="an-for">For</span>
      <div className="an-chips" role="group" aria-labelledby="an-for">
        {ids.map((id) => <Chip key={id} kind="filter" sel={picked.includes(id)} onClick={() => toggle(id)}>{feelingLabel(plan, id)}</Chip>)}
      </div>
      <span className="an-help">{picked.length ? 'Comes first when you tap one of these. Left out for other feelings.' : 'Any feeling.'}</span>
    </div>
  )
}

function Stats({ a, journal }: { a: Anchor; journal: JournalEntry[] }) {
  const s = useMemo(() => helpedStats(journal, Date.now()).get(a.id), [journal, a.id])
  if (!s?.shown) return null
  return <p className="an-help">{helpedLine(s.shown, s.helped)}</p>
}

/** How it went after you chose it: a block within 10 minutes, or not. Plain counts, no score. */
export function helpedLine(shown: number, helped: number): string {
  if (shown === 1) return helped ? 'Chosen once. No block in the 10 minutes after.' : 'Chosen once. Another block came within 10 minutes.'
  if (helped === shown) return `Chosen ${shown} times. No block in the 10 minutes after, each time.`
  if (helped === 0) return `Chosen ${shown} times. Another block came within 10 minutes each time.`
  return `Chosen ${shown} times. No block in the 10 minutes after ${helped} of them.`
}
