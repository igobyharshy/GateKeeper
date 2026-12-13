// Quick Strict on the wait screen (F-010): one tap locks Strict Mode for the last length used. The chevron
// opens the lengths in place, above the button, over the free middle of the screen, so nothing moves. It
// shows only where it can act: inside the phone app (the bridge locks this phone).
import { useEffect, useRef, useState } from 'react'
import { Icon } from '../ui/Icon'
import { cx } from '../ui/kit'
import { phoneInfo } from '../phone'

const CAP = 24 * 60
const PRESETS = [5, 15, 60]
const KEY = 'gk-quick-minutes'

export const canQuickLock = () => typeof window !== 'undefined' && typeof window.GatekeeperAndroid?.quickLock === 'function'

const clock = (t: number) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
export function fmtLen(m: number): string {
  if (m < 60) return `${m} min`
  const h = Math.floor(m / 60), r = m % 60
  return r === 0 ? (h === 1 ? '1 hour' : `${h} hours`) : `${h} h ${r} min`
}
const loadMinutes = () => {
  const v = Number(localStorage.getItem(KEY))
  return Number.isFinite(v) && v >= 1 && v <= CAP ? v : 15
}

function Steppers({ minutes, onChange }: { minutes: number; onChange: (m: number) => void }) {
  const h = Math.floor(minutes / 60), m = minutes % 60
  const set = (nh: number, nm: number) => onChange(Math.min(CAP, Math.max(1, nh * 60 + nm)))
  const stepper = (label: string, value: number, max: number, on: (v: number) => void) => (
    <div className="qs-step" role="group" aria-label={label}>
      <button type="button" className="qs-ib state" aria-label={`Fewer ${label.toLowerCase()}`} disabled={value <= 0} onClick={() => on(value - 1)}><Icon name="remove" /></button>
      <span className="qs-val t-num"><b>{value}</b> {value === 1 ? label.toLowerCase().replace(/s$/, '') : label.toLowerCase()}</span>
      <button type="button" className="qs-ib state" aria-label={`More ${label.toLowerCase()}`} disabled={value >= max} onClick={() => on(value + 1)}><Icon name="add" /></button>
    </div>
  )
  return (
    <div className="qs-custom">
      {stepper('Hours', h, 24, (v) => set(v, v === 24 ? 0 : m))}
      {stepper('Minutes', m, h === 24 ? 0 : 59, (v) => set(h, v))}
      <p className="qs-hint">Up to 24 hours</p>
    </div>
  )
}

/** The slot above Continue. Fixed height: the options open above it and the note takes its place.
 *  [onLocked] runs once the lock is on: the wait screen closes then, so what it was waiting for doesn't happen. */
export function QuickStrictSlot({ onLocked }: { onLocked?: () => void } = {}) {
  const [minutes, setMinutes] = useState(loadMinutes)
  const [other, setOther] = useState(() => !PRESETS.includes(loadMinutes()))
  const [open, setOpen] = useState(false)
  const [until, setUntil] = useState<number | null>(() => {
    const q = phoneInfo()?.strict?.quickUntil
    return q && q > Date.now() ? q : null
  })
  const root = useRef<HTMLDivElement>(null)
  const pick = (m: number) => { setMinutes(m); try { localStorage.setItem(KEY, String(m)) } catch { /* private mode */ } }
  useEffect(() => {
    if (!open) return
    const out = (e: PointerEvent) => { if (root.current && !root.current.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false) } }
    document.addEventListener('pointerdown', out); document.addEventListener('keydown', esc, true)
    return () => { document.removeEventListener('pointerdown', out); document.removeEventListener('keydown', esc, true) }
  }, [open])

  if (until) return (
    <div className="qs-slot">
      <div className="qs-note" role="status"><Icon name="lock" /><b>Strict Mode is on until {clock(until)}</b></div>
    </div>
  )
  const lock = () => {
    setOpen(false)
    try {
      const end = window.GatekeeperAndroid?.quickLock?.(minutes)
      setUntil(typeof end === 'number' && end > Date.now() ? end : Date.now() + minutes * 60_000)
    } catch { return /* older app: leave the button as it was */ }
    onLocked?.()
  }
  const label = `Lock for ${fmtLen(minutes)}`
  return (
    <div className="qs-slot" ref={root}>
      {open && (
        <div className="qs-panel" role="group" aria-label="How long">
          <h3 className="qs-h" aria-hidden>How long</h3>
          <div className="qs-chips" role="radiogroup" aria-label="How long">
            {PRESETS.map((p) => {
              const on = !other && minutes === p
              return <button key={p} type="button" role="radio" aria-checked={on} className={cx('qs-chip state', on && 'sel')}
                onClick={() => { setOther(false); pick(p); setOpen(false) }}>{on && <Icon name="check" size={18} />}{fmtLen(p)}</button>
            })}
            <button type="button" role="radio" aria-checked={other} className={cx('qs-chip state', other && 'sel')} onClick={() => setOther(true)}>
              {other && <Icon name="check" size={18} />}Other</button>
          </div>
          {other && <Steppers minutes={minutes} onChange={pick} />}
        </div>
      )}
      <div className="qs-split">
        <button type="button" className="qs-main state" onClick={lock} aria-label={`${label}. Turns on Strict Mode.`}><Icon name="lock" />{label}</button>
        <button type="button" className="qs-chev state" aria-expanded={open} aria-label="Change how long" onClick={() => setOpen(!open)}>
          <Icon name={open ? 'chevDown' : 'chevUp'} /></button>
      </div>
    </div>
  )
}
