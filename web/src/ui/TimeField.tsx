// Picking a time (and a day). On a computer: the browser's own time box, typed or clicked inline.
// On a phone: a field that opens a bottom sheet of hours and minutes to tap, never the system's
// clock pop-up in the middle of the screen. Every tap applies at once; the sheet just closes.
import { useContext, useState } from 'react'
import { Icon } from './Icon'
import { Btn, Dialog, InSheet, Select, cx, useNarrow } from './kit'

const pad = (n: number) => String(n).padStart(2, '0')
const hhmm = (m: number) => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`
const fromHhmm = (v: string) => { const [h, m] = v.split(':').map(Number); return (h || 0) * 60 + (m || 0) }
/** The phone's clock is 12-hour (9:30 PM) or 24-hour (21:30). */
const twelve = () => /am|pm/i.test(new Date(2000, 0, 1, 13).toLocaleTimeString([], { hour: 'numeric' }))
export const clockOf = (m: number) => new Date(2000, 0, 1, Math.floor(m / 60) % 24, m % 60).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5)

/** Hours and minutes to tap (minutes in 5s; an odd saved minute stays until you change it). */
function TimeGrid({ value, onChange }: { value: number; onChange: (m: number) => void }) {
  const h = Math.floor(value / 60) % 24
  const m = value % 60
  const set = (nh: number, nm: number) => onChange(nh * 60 + nm)
  const is12 = twelve()
  const pm = h >= 12
  const hours = is12 ? Array.from({ length: 12 }, (_, i) => (i === 0 ? 12 : i)) : Array.from({ length: 24 }, (_, i) => i)
  const to24 = (x: number) => (is12 ? (x % 12) + (pm ? 12 : 0) : x)
  return (
    <div className="tf-grid">
      {is12 && (
        <div className="tf-seg" role="radiogroup" aria-label="AM or PM">
          {(['AM', 'PM'] as const).map((x, i) => (
            <button key={x} type="button" role="radio" aria-checked={pm === (i === 1)} className={cx('tf-cell', pm === (i === 1) && 'on')}
              onClick={() => set((h % 12) + (i === 1 ? 12 : 0), m)}>{x}</button>
          ))}
        </div>
      )}
      <span className="tf-label" id="tf-h">Hour</span>
      <div className="tf-cells" role="radiogroup" aria-labelledby="tf-h">
        {hours.map((x) => {
          const on = to24(x) === h
          return <button key={x} type="button" role="radio" aria-checked={on} className={cx('tf-cell', on && 'on')} onClick={() => set(to24(x), m)}>{is12 ? x : pad(x)}</button>
        })}
      </div>
      <span className="tf-label" id="tf-m">Minute</span>
      <div className="tf-cells" role="radiogroup" aria-labelledby="tf-m">
        {MINUTES.map((x) => {
          const on = x === m
          return <button key={x} type="button" role="radio" aria-checked={on} className={cx('tf-cell', on && 'on')} onClick={() => set(h, x)}>:{pad(x)}</button>
        })}
      </div>
    </div>
  )
}

/** A time of day in minutes since midnight. */
export function TimeField({ value, onChange, label, disabled, className }: {
  value: number; onChange: (m: number) => void; label: string; disabled?: boolean; className?: string
}) {
  const narrow = useNarrow()
  const inSheet = useContext(InSheet)
  const [open, setOpen] = useState(false)
  // In a sheet already: a dropdown of times (every 15 minutes, plus the saved one).
  if (narrow && inSheet) {
    const steps = Array.from({ length: 96 }, (_, i) => i * 15)
    if (!steps.includes(value)) steps.push(value)
    steps.sort((a, b) => a - b)
    return <Select<string> ariaLabel={label} disabled={disabled} value={String(value)} onChange={(v) => onChange(Number(v))} options={steps.map((m) => ({ value: String(m), label: clockOf(m) }))} />
  }
  if (!narrow) return <input className={cx('time-input', className)} type="time" aria-label={label} disabled={disabled} value={hhmm(value)} onChange={(e) => e.target.value && onChange(fromHhmm(e.target.value))} />
  return (
    <>
      <button type="button" className={cx('tf-field', className)} disabled={disabled} aria-label={`${label}, ${clockOf(value)}`} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <span>{clockOf(value)}</span><Icon name="schedule" />
      </button>
      {open && <TimeSheet label={label} value={value} onChange={onChange} onClose={() => setOpen(false)} />}
    </>
  )
}

/** The phone's time sheet on its own, for a row that opens it (Settings → Your day). */
export function TimeSheet({ label, value, onChange, onClose }: { label: string; value: number; onChange: (m: number) => void; onClose: () => void }) {
  return (
    <Dialog title={label} onClose={onClose} actions={<Btn kind="text" onClick={onClose}>Done</Btn>}>
      <span className="tf-now" aria-live="polite">{clockOf(value)}</span>
      <TimeGrid value={value} onChange={onChange} />
    </Dialog>
  )
}

const DAY_MS = 86_400_000
const startOfDay = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime() }
const dayName = (t: number, today: number) => {
  const n = Math.round((startOfDay(t) - today) / DAY_MS)
  return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : new Date(t).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })
}
/** "Tomorrow, 9:00 AM", "Fri 12 Dec, 6:30 PM". */
export const whenOf = (t: number) => `${dayName(t, startOfDay(Date.now()))}, ${clockOf(new Date(t).getHours() * 60 + new Date(t).getMinutes())}`
function toLocalInput(ms: number) { return new Date(ms - new Date(ms).getTimezoneOffset() * 60_000).toISOString().slice(0, 16) }

/** A moment in the next few weeks (a timer's end): a day, then a time. */
export function DateTimeField({ value, onChange, label, disabled, days = 28 }: {
  value?: number; onChange: (t: number) => void; label: string; disabled?: boolean; days?: number
}) {
  const narrow = useNarrow()
  const [open, setOpen] = useState(false)
  if (!narrow) return <input className="time-input" type="datetime-local" aria-label={label} disabled={disabled} value={value ? toLocalInput(value) : ''}
    onChange={(e) => { const t = new Date(e.target.value).getTime(); if (!isNaN(t)) onChange(t) }} />
  const today = startOfDay(Date.now())
  const cur = value ?? today + DAY_MS + 9 * 60 * 60_000
  const day = startOfDay(cur)
  const mins = Math.round((cur - day) / 60_000)
  const list = Array.from({ length: days }, (_, i) => new Date(today + i * DAY_MS + 3 * 60 * 60_000).setHours(0, 0, 0, 0))
  return (
    <>
      <button type="button" className="tf-field" disabled={disabled} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <span>{value ? whenOf(value) : 'Pick a day and time'}</span><Icon name="today" />
      </button>
      {open && (
        <Dialog title={label} onClose={() => setOpen(false)} actions={<Btn kind="text" onClick={() => setOpen(false)}>Done</Btn>}>
          <span className="tf-now" aria-live="polite">{whenOf(cur)}</span>
          <span className="tf-label" id="tf-d">Day</span>
          <div className="tf-days" role="radiogroup" aria-labelledby="tf-d">
            {list.map((d) => {
              const on = d === day
              const dt = new Date(d)
              return (
                <button key={d} type="button" role="radio" aria-checked={on} className={cx('tf-day', on && 'on')} onClick={() => onChange(d + mins * 60_000)}>
                  <span className="tf-day-w">{d === today ? 'Today' : dt.toLocaleDateString([], { weekday: 'short' })}</span>
                  <span className="tf-day-n">{dt.getDate()}</span>
                </button>
              )
            })}
          </div>
          <TimeGrid value={mins} onChange={(m) => onChange(day + m * 60_000)} />
        </Dialog>
      )}
    </>
  )
}
