// Quick Strict (F-010): one tap locks Strict Mode for the last length used, and nothing ends it early.
// Inside the phone app it locks this phone (the bridge); on a computer it locks that computer (the
// pc_strict_quick database function, as the Windows app and the extension's block page do), and on the
// Strict Mode page the computer whose page it is. The wait screen's slot opens the lengths in place, above the button, so nothing moves; on a PC the
// same lengths sit in a split button's menu (QuickStrictButton) and the sidebar's Strict chip.
import { useCallback, useEffect, useRef, useState } from 'react'
import { strictLocked, type StrictSettings } from '../../../shared/model'
import { Icon } from '../ui/Icon'
import { cx } from '../ui/kit'
import { SplitButton } from '../ui/Menu'
import { phoneInfo } from '../phone'
import { FormRow } from './DeskForm'
import { supabase } from '../supabase'
import { useStore } from '../store'
import { thisComputerId } from '../thisComputer'

const CAP = 24 * 60
const PRESETS = [5, 15, 60]
const KEY = 'gk-quick-minutes'

export const canQuickLock = () => typeof window !== 'undefined' && typeof window.GatekeeperAndroid?.quickLock === 'function'
/** The lengths a PC's menus offer, as the phone's Strict Mode page sends them. */
export const QUICK_LENGTHS = [5, 15, 60, 120, 240, 480]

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
const saveMinutes = (m: number) => { try { localStorage.setItem(KEY, String(m)) } catch { /* private mode */ } }

export interface QuickLock {
  /** Locking is possible here and nothing locks it already (a running Quick Strict shows [until] instead). */
  offered: boolean
  /** A running Quick Strict ends then (ms). */
  until: number | null
  /** The last length used. */
  minutes: number
  /** What it locks, for labels: this phone, this computer, or another computer (its page). */
  scope: 'phone' | 'computer' | 'other'
  busy: boolean
  /** Locks for [m] minutes (default: the last length) and remembers it; resolves to the end time, or null. */
  lock: (m?: number) => Promise<number | null>
}

/**
 * Quick Strict where you are: this phone in the phone app, else this computer when the dashboard knows which
 * it is. [target]: a computer's device id ('account': the old one for every computer), as on its Strict Mode page.
 */
export function useQuickLock(target?: string): QuickLock {
  const { settings, strictPcs, patchSettings, patchStrictPc, toast } = useStore()
  const phone = !target && canQuickLock()
  const pc = phone ? null : target ?? thisComputerId()
  const [minutes, setMinutes] = useState(loadMinutes)
  const [busy, setBusy] = useState(false)
  const [phoneUntil, setPhoneUntil] = useState<number | null>(() => (phone ? phoneInfo()?.strict?.quickUntil ?? null : null))
  const [, tick] = useState(0)
  const st = (pc === 'account' ? settings?.strict : strictPcs.find((r) => r.device_id === pc)?.strict) as StrictSettings | undefined
  const now = Date.now()
  const raw = phone ? phoneUntil : st?.quickUntil ?? null
  const until = raw && raw > now ? raw : null
  // Re-render when a running lock ends, so the button comes back on its own.
  useEffect(() => {
    if (!until) return
    const t = window.setTimeout(() => tick((x) => x + 1), Math.min(until - Date.now() + 500, 2 ** 31 - 1))
    return () => window.clearTimeout(t)
  }, [until])
  // On a PC another lock (Strict Mode locked now) makes it pointless: it isn't offered then, as on the phone's block screen.
  const otherLock = !phone && !until && strictLocked(st)
  const offered = !until && !otherLock && (phone || (!!settings && !!pc))
  const lock = useCallback(async (m?: number) => {
    const len = Math.min(CAP, Math.max(1, m ?? minutes))
    setMinutes(len); saveMinutes(len)
    if (phone) {
      try {
        const end = window.GatekeeperAndroid?.quickLock?.(len)
        const u = typeof end === 'number' && end > Date.now() ? end : Date.now() + len * 60_000
        setPhoneUntil(u)
        return u
      } catch { return null /* older app */ }
    }
    if (!pc) return null
    setBusy(true)
    const { data, error } = pc === 'account' ? await supabase.rpc('strict_quick', { p_minutes: len }) : await supabase.rpc('pc_strict_quick', { p_device: pc, p_minutes: len })
    setBusy(false)
    if (error || !data) { toast(error?.message || 'Couldn’t lock. Check your connection and try again.'); return null }
    if (pc === 'account') patchSettings({ strict: data as StrictSettings }); else patchStrictPc({ device_id: pc, strict: data as StrictSettings })
    const u = (data as StrictSettings).quickUntil ?? Date.now() + len * 60_000
    toast(`Strict Mode is locked until ${clock(u)}`)
    return u
  }, [minutes, phone, pc, patchSettings, patchStrictPc, toast])
  return { offered, until, minutes, scope: phone ? 'phone' : pc && pc === thisComputerId() ? 'computer' : 'other', busy, lock }
}

/** The lengths as menu rows; the last length used is marked. */
export function QuickLengths({ q, label, onLocked }: { q: QuickLock; label?: string; onLocked?: () => void }) {
  return (
    <>
      <div className="menu-label">{label ?? (q.scope === 'phone' ? 'Lock this phone for' : q.scope === 'computer' ? 'Lock this computer for' : 'Lock for')}</div>
      {QUICK_LENGTHS.map((m) => (
        <button key={m} type="button" role="menuitem" className={cx('menu-item', m === q.minutes && 'sel')} disabled={q.busy}
          onClick={async () => { if (await q.lock(m)) onLocked?.() }}>
          <Icon name={m === q.minutes ? 'check' : 'lock'} />{fmtLen(m)}
        </button>
      ))}
    </>
  )
}

/** PC: "Lock for 15 min" and the other lengths in its menu. Nothing when it can't act; a running lock says when it ends. */
export function QuickStrictButton({ kind = 'tonal', target, onLocked }: { kind?: 'filled' | 'tonal' | 'outlined'; target?: string; onLocked?: () => void }) {
  const q = useQuickLock(target)
  if (q.until) return <span className="qs-running" role="status"><Icon name="lock" size={18} />Locked until {clock(q.until)}</span>
  if (!q.offered) return null
  return (
    <SplitButton kind={kind} icon="lock" label={`Lock for ${fmtLen(q.minutes)}`} menuLabel="Lock for another length" disabled={q.busy}
      onClick={async () => { if (await q.lock()) onLocked?.() }}>
      <QuickLengths q={q} label="Lock for" onLocked={onLocked} />
    </SplitButton>
  )
}

/** PC Strict Mode page: Quick Strict under the state, with what it does. Nothing while anything locks already
 *  (the state above says until when). */
export function QuickStrictRow({ target }: { target: string }) {
  const q = useQuickLock(target)
  if (!q.offered) return null
  return (
    <FormRow label="Lock right now" className="qs-row">
      <div className="fm-line">
        <SplitButton kind="outlined" icon="lock" label={`Lock for ${fmtLen(q.minutes)}`} menuLabel="Lock for another length" disabled={q.busy} onClick={() => void q.lock()}>
          <QuickLengths q={q} label="Lock for" />
        </SplitButton>
        <span className="t-bs c-muted">Nothing ends it early, whatever the unlock method.</span>
      </div>
    </FormRow>
  )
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
  const q = useQuickLock()
  const minutes = q.minutes
  const [other, setOther] = useState(() => !PRESETS.includes(loadMinutes()))
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  // Picking a length only changes the button; the lock waits for the button.
  const [picked, setPicked] = useState(minutes)
  const pick = (m: number) => { setPicked(m); saveMinutes(m) }
  useEffect(() => {
    if (!open) return
    const out = (e: PointerEvent) => { if (root.current && !root.current.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false) } }
    document.addEventListener('pointerdown', out); document.addEventListener('keydown', esc, true)
    return () => { document.removeEventListener('pointerdown', out); document.removeEventListener('keydown', esc, true) }
  }, [open])

  if (q.until) return (
    <div className="qs-slot">
      <div className="qs-note" role="status"><Icon name="lock" /><b>Strict Mode is on until {clock(q.until)}</b></div>
    </div>
  )
  if (!q.offered) return null
  const lock = async () => {
    setOpen(false)
    if (await q.lock(picked)) onLocked?.()
  }
  const label = `Lock for ${fmtLen(picked)}`
  return (
    <div className="qs-slot" ref={root}>
      {open && (
        <div className="qs-panel" role="group" aria-label="How long">
          <h3 className="qs-h" aria-hidden>How long</h3>
          <div className="qs-chips" role="radiogroup" aria-label="How long">
            {PRESETS.map((p) => {
              const on = !other && picked === p
              return <button key={p} type="button" role="radio" aria-checked={on} className={cx('qs-chip state', on && 'sel')}
                onClick={() => { setOther(false); pick(p); setOpen(false) }}>{on && <Icon name="check" size={18} />}{fmtLen(p)}</button>
            })}
            <button type="button" role="radio" aria-checked={other} className={cx('qs-chip state', other && 'sel')} onClick={() => setOther(true)}>
              {other && <Icon name="check" size={18} />}Other</button>
          </div>
          {other && <Steppers minutes={picked} onChange={pick} />}
        </div>
      )}
      <div className="qs-split">
        <button type="button" className="qs-main state" onClick={lock} disabled={q.busy} aria-label={`${label}. Turns on Strict Mode${q.scope === 'computer' ? ' on this computer' : q.scope === 'phone' ? ' on this phone' : ''}.`}><Icon name="lock" />{label}</button>
        <button type="button" className="qs-chev state" aria-expanded={open} aria-label="Change how long" onClick={() => setOpen(!open)}>
          <Icon name={open ? 'chevDown' : 'chevUp'} /></button>
      </div>
    </div>
  )
}
