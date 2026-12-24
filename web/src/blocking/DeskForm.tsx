// The parts of a form on a computer: a label column and a control column, days as one control, a 24-hour
// bar you can drag, radio and tick rows. Used by a profile's schedule and Strict Mode (Settings, too).
// Phones have their own sheets and pages; nothing here shows on them.
import { useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent, type ReactNode } from 'react'
import { Icon, type IconName } from '../ui/Icon'
import { Seg, Switch, cx } from '../ui/kit'
import { TimeField, clockOf } from '../ui/TimeField'

/** One question of a form: what it is on the left, the control on the right. */
export function FormRow({ label, hint, children, className }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cx('fm-row', className)}>
      <div className="fm-lab"><h3>{label}</h3>{hint && <p>{hint}</p>}</div>
      <div className="fm-ctl">{children}</div>
    </div>
  )
}

const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const DAY_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

/** The days of the week as one control. [keepOn]: Strict Mode is locked, so a day can be added but not taken out. */
export function DayPick({ days, onChange, keepOn, disabled }: { days: boolean[]; onChange: (d: boolean[]) => void; keepOn?: boolean; disabled?: boolean }) {
  return (
    <div className="daypick" role="group" aria-label="Days">
      {DAY_SHORT.map((d, i) => (
        <button key={d} type="button" className={cx('state', days[i] && 'on')} aria-pressed={days[i]} aria-label={DAY_LONG[i]} disabled={disabled || (keepOn && days[i])}
          onClick={() => onChange(days.map((x, j) => (j === i ? !x : x)))}>{d}</button>
      ))}
    </div>
  )
}

const DAY = 1440
const STEP = 15
const snap = (m: number) => Math.round(m / STEP) * STEP
const wrap = (m: number) => ((m % DAY) + DAY) % DAY

/**
 * The day from midnight to midnight with the chosen hours filled. Drag an end to change it, drag the
 * middle to move the whole span; it can run past midnight. The two time boxes above it do the same from
 * the keyboard, so the bar itself is left out of the tab order.
 */
export function HoursBar({ from, to, onChange, disabled }: { from: number; to: number; onChange: (from: number, to: number) => void; disabled?: boolean }) {
  const track = useRef<HTMLDivElement>(null)
  // What's shown while dragging; saved once, when you let go.
  const [live, setLive] = useState<{ from: number; to: number } | null>(null)
  const drag = useRef<{ kind: 'from' | 'to' | 'move'; at: number; from: number; to: number } | null>(null)
  const a = live?.from ?? from
  const b = live?.to ?? to
  const all = a === b
  const spans = all ? [[0, DAY]] : a < b ? [[a, b]] : [[a, DAY], [0, b]]
  const minuteAt = (x: number) => { const r = track.current!.getBoundingClientRect(); return ((x - r.left) / r.width) * DAY }
  const down = (kind: 'from' | 'to' | 'move') => (e: RPointerEvent<HTMLElement>) => {
    if (disabled || e.button !== 0) return
    e.preventDefault(); e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { kind, at: minuteAt(e.clientX), from, to }
  }
  const move = (e: RPointerEvent<HTMLElement>) => {
    const d = drag.current
    if (!d) return
    const by = snap(minuteAt(e.clientX) - d.at)
    if (!by && !live) return
    if (d.kind === 'move') { if (d.from !== d.to) setLive({ from: wrap(d.from + by), to: wrap(d.to + by) }); return }
    // An end can't pass the other one: the shortest span is one step, the longest is all day.
    const len = d.from === d.to ? DAY : wrap(d.to - d.from)
    const next = Math.min(DAY, Math.max(STEP, d.kind === 'from' ? len - by : len + by))
    setLive(next === DAY ? { from: 0, to: 0 } : d.kind === 'from' ? { from: wrap(d.to - next), to: wrap(d.to) } : { from: d.from, to: wrap(d.from + next) })
  }
  const up = () => {
    if (drag.current && live && (live.from !== from || live.to !== to)) onChange(live.from, live.to)
    drag.current = null
    setLive(null)
  }
  const pct = (m: number) => `${(m / DAY) * 100}%`
  const grab = (kind: 'from' | 'to', at: number) => (
    <i className={cx('hb-end', kind)} style={{ left: pct(at) }} onPointerDown={down(kind)} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      {live && drag.current?.kind !== 'move' && drag.current?.kind === kind && <span className="hb-tip">{clockOf(kind === 'from' ? a : b)}</span>}
    </i>
  )
  return (
    <div className={cx('hoursbar', disabled && 'off', live && 'live')} aria-hidden>
      <div className="hb-track" ref={track}>
        {[6, 12, 18].map((h) => <s key={h} style={{ left: pct(h * 60) }} />)}
        {spans.map(([x, y], i) => (
          <b key={i} className={cx(all && 'all', x === 0 && 'l', y === DAY && 'r')} style={{ left: pct(x), width: pct(y - x) }} onPointerDown={down('move')} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
        ))}
        {!disabled && <>{grab('from', all ? 0 : a)}{grab('to', all ? DAY : b || DAY)}</>}
        {live && drag.current?.kind === 'move' && <span className="hb-tip" style={{ left: pct((a + (wrap(b - a) || DAY) / 2) % DAY) }}>{clockOf(a)} – {clockOf(b)}</span>}
      </div>
      <div className="hb-axis">{[0, 6, 12, 18, 24].map((h) => <span key={h} style={{ left: pct(h * 60) }}>{clockOf((h % 24) * 60).replace(':00', '')}</span>)}</div>
    </div>
  )
}

/** "9 h": how much of the day a span covers, "overnight" when it runs past midnight. */
export function spanWords(from: number, to: number) {
  const len = from === to ? DAY : wrap(to - from)
  const h = Math.floor(len / 60), m = len % 60
  const l = len === DAY ? 'All day' : [h && `${h} h`, m && `${m} min`].filter(Boolean).join(' ')
  return from > to && to > 0 ? `${l}, overnight` : l
}

/** All day or certain hours, the two times, and the bar. The times stay in sight for all day too, so nothing
 *  moves and typing one is enough. [locked] (Strict Mode): certain hours can become all day, nothing else. */
export function HoursPick({ from, to, onChange, locked }: { from: number; to: number; onChange: (from: number, to: number) => void; locked?: boolean }) {
  const all = from === to
  return (
    <div className="hourspick">
      <div className="fm-line">
        {locked && all ? <span>All day</span> : (
          <Seg label="Hours" value={all ? 'all' : 'some'} items={[{ value: 'all', label: 'All day' }, { value: 'some', label: 'Certain hours' }]}
            onChange={(v) => (v === 'all' ? onChange(0, 0) : all && onChange(9 * 60, 18 * 60))} />
        )}
        <span className="fm-times">
          <TimeField label="From" disabled={locked} value={from} onChange={(f) => onChange(f, to)} />
          <span className="c-muted">to</span>
          <TimeField label="To" disabled={locked} value={to} onChange={(t) => onChange(from, t)} />
        </span>
      </div>
      <HoursBar from={from} to={to} disabled={locked} onChange={onChange} />
    </div>
  )
}

/** A switch and what it does, side by side. */
export function SwitchLine({ on, label, line, disabled, why, tip, onChange }: { on: boolean; label: string; line?: string; disabled?: boolean; why?: string; tip?: string; onChange: (v: boolean) => void }) {
  return (
    <div className={cx('fm-switch', disabled && 'off')}>
      <Switch on={on} label={label} disabled={disabled} why={why} onChange={onChange} />
      <span data-tip={tip}>{label}{line && <span className="c-muted">{line}</span>}</span>
    </div>
  )
}

/** A list of radio rows; the arrow keys move between them. */
export function RadioRows({ label, children }: { label: string; children: ReactNode }) {
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowDown', 'ArrowUp'].includes(e.key) || !(e.target as HTMLElement).matches('[role=radio]')) return
    const all = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('[role=radio]:not(:disabled)')]
    const next = all[all.indexOf(e.target as HTMLButtonElement) + (e.key === 'ArrowDown' ? 1 : -1)]
    if (!next) return
    e.preventDefault()
    next.focus(); next.click()
  }
  return <div className="radios" role="radiogroup" aria-label={label} onKeyDown={key}>{children}</div>
}

/** One choice: what it is and what it means on one line, and its own setting at the end while it's picked. */
export function RadioRow({ on, title, line, icon, disabled, onPick, children, tab }: {
  on: boolean; title: string; line?: string; icon?: IconName; disabled?: boolean; onPick: () => void; children?: ReactNode
  /** Nothing is picked yet: the first row takes the tab stop. */
  tab?: boolean
}) {
  return (
    <div className={cx('radio-row', on && 'on', disabled && 'off')}>
      <button type="button" role="radio" aria-checked={on} disabled={disabled} tabIndex={on || tab ? 0 : -1} className="state" onClick={onPick}>
        <Icon name={on ? 'radioOn' : 'radioOff'} className="dot" />
        {icon && <Icon name={icon} className="c-muted" />}
        <span className="t-bl">{title}</span>
        {line && <span className="c-muted ellipsis">{line}</span>}
      </button>
      {on && children && <div className="radio-end">{children}</div>}
    </div>
  )
}

/** A tick box and its words, for lists of small choices. [why]: it can't change, and the tooltip says so. */
export function TickRow({ on, label, tip, end, sub, disabled, dim, why, onChange }: {
  on: boolean; label: ReactNode; tip?: string; end?: ReactNode; sub?: boolean; disabled?: boolean
  /** Another choice already does this one; it can still be changed. */
  dim?: boolean; why?: string; onChange: (v: boolean) => void
}) {
  return (
    <button type="button" role="checkbox" aria-checked={on} aria-disabled={disabled || undefined} className={cx('tick-row state', on && 'on', sub && 'sub', (disabled || dim) && 'off')}
      data-tip={why ?? tip} onClick={() => !disabled && onChange(!on)}>
      <Icon name={on ? 'checkBox' : 'checkBoxOff'} className="box" />
      <span className="tick-text">{label}</span>
      {end}
    </button>
  )
}
