// While you scroll (Build 47): the top of the phone's Blocking page, right under Strict Mode. The
// flow timer, the check every 30 minutes, and one row per app you added (Build 49: nothing is added
// for you) with today's count and its limit (Reddit 14/20 posts). A tap on an app opens its sheet:
// the limit (any number) and "Block now". All of it is
// this phone's own (app/…/focus/FocusPrefs.kt), read and written through the app's bridge
// (GatekeeperAndroid.getFocus / setFocus); nothing here syncs, and counts never leave the phone.
// While Strict Mode is locked only tighter changes stick (the phone enforces it too).
import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Icon } from '../ui/Icon'
import { AppMark } from '../ui/AppMark'
import { Btn, Dialog, Field, Seg, Switch, cx } from '../ui/kit'
import { haptic } from '../ui/haptic'
import { timerStatus, useFloatingTimer, type PhoneApp } from '../settings/FloatingTimer'

export type FocusKind = 'reels' | 'posts' | 'scrolls'
export interface FocusApp {
  pkg: string; label: string; kind: FocusKind; word: string
  /** Counted toward the limit today. */
  used: number
  /** Items a day; 0 = no limit. */
  limit: number
  /** A quick block's end (epoch ms), and its words ("until 6:40 PM", "until tomorrow"). */
  until?: number; untilWords?: string
}
export interface FocusState { checkOn: boolean; checkMinutes: number; checkSkip: string[]; locked: boolean; tomorrow: number; apps: FocusApp[] }

type Bridge = { getFocus?(): string; setFocus?(json: string): string; phoneApps?(): string }
const bridge = () => (window as unknown as { GatekeeperAndroid?: Bridge }).GatekeeperAndroid

/** This phone's While-you-scroll state; null in an app too old to have it. Re-read every few seconds (counts move). */
export function useFocus(): { value: FocusState | null; set: (patch: object) => void } {
  const read = (): FocusState | null => {
    try { const raw = bridge()?.getFocus?.(); return raw ? (JSON.parse(raw) as FocusState) : null } catch { return null }
  }
  const [value, setValue] = useState<FocusState | null>(read)
  useEffect(() => {
    if (!bridge()?.getFocus) return
    const on = () => { if (document.visibilityState === 'visible') setValue(read()) }
    document.addEventListener('visibilitychange', on)
    window.addEventListener('focus', on)
    const t = window.setInterval(on, 5_000)
    return () => { document.removeEventListener('visibilitychange', on); window.removeEventListener('focus', on); window.clearInterval(t) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const set = (patch: object) => {
    try {
      const raw = bridge()?.setFocus?.(JSON.stringify(patch))
      if (raw) setValue(JSON.parse(raw) as FocusState)
    } catch { /* older app */ }
  }
  return { value, set }
}

/** Quick picks for each kind; any other number is typed or stepped to. */
const PRESETS: Record<FocusKind, number[]> = { posts: [5, 10, 20], reels: [5, 10, 20], scrolls: [20, 50, 100] }
const CHECKS = [15, 30, 45, 60]
const MAX = 9999

/** The flow timer's colour at a count against its limit: green, through amber, full red at 90%. */
export function flowColor(used: number, limit: number): string {
  if (!limit) return 'var(--flow-green)'
  const f = Math.min(1, Math.max(0, used / (limit * 0.9)))
  return f <= 0.5
    ? `color-mix(in srgb, var(--flow-amber) ${Math.round((f / 0.5) * 100)}%, var(--flow-green))`
    : `color-mix(in srgb, var(--flow-red) ${Math.round(((f - 0.5) / 0.5) * 100)}%, var(--flow-amber))`
}

function Bar({ used, limit }: { used: number; limit: number }) {
  return <span className="scroll-bar" aria-hidden><i style={{ width: `${Math.min(100, (used / limit) * 100)}%`, background: flowColor(used, limit) }} /></span>
}

/** "14 of 20 posts today", "14 posts today", "Blocked until 6:40 PM". */
export function appLine(a: FocusApp): string {
  if (a.untilWords) return `Blocked ${a.untilWords}`
  const word = a.used === 1 ? a.word.replace(/s$/, '') : a.word
  if (a.limit) return a.used > a.limit ? `All ${a.limit} ${a.word} used · closed until tomorrow` : `${a.used} of ${a.limit} ${a.word} today`
  return a.used ? `${a.used} ${word} today · no limit` : 'No limit'
}

export function ScrollSection() {
  const nav = useNavigate()
  const focus = useFocus()
  const timer = useFloatingTimer()
  const [open, setOpen] = useState<{ kind: 'app'; pkg: string } | { kind: 'check' } | { kind: 'add' } | null>(null)
  const f = focus.value
  // An app too old to have it: the section waits for the update instead of showing what it can't do.
  if (!f) return null
  const set = (patch: object) => { haptic('tick'); focus.set(patch) }
  const app = open?.kind === 'app' ? f.apps.find((a) => a.pkg === open.pkg) : undefined
  return (
    <section className="col scroll-sec" aria-labelledby="scroll-h">
      <div className="sec-head"><h2 id="scroll-h">While you scroll</h2></div>
      <div className="lgroup">
        <div className="lrow two">
          <button type="button" className="lrow-main" onClick={() => nav('/settings/timer')}>
            <span className="lrow-lead"><span className="flow-tag green t-num" aria-hidden>0:08</span></span>
            <span className="lrow-text"><span className="lrow-title">Flow timer</span><span className="lrow-sub">{timer.value.enabled ? timerStatus(timer.value) : 'Off'}</span></span>
          </button>
          <span className="lrow-trail"><Switch on={timer.value.enabled} label="Flow timer" onChange={(on) => { haptic('tick'); timer.set({ enabled: on }) }} /></span>
        </div>
        <div className="lrow two">
          <button type="button" className="lrow-main" onClick={() => setOpen({ kind: 'check' })}>
            <span className="lrow-lead"><Icon name="hourglass" /></span>
            <span className="lrow-text">
              <span className="lrow-title">Check every {f.checkMinutes} min</span>
              <span className="lrow-sub">{f.checkOn ? 'Asks if you want to keep going' : 'Off'}</span>
            </span>
          </button>
          <span className="lrow-trail">
            <Switch on={f.checkOn} label={`Check every ${f.checkMinutes} min`} disabled={f.locked && f.checkOn}
              why={f.locked && f.checkOn ? 'Strict Mode is on' : undefined} onChange={(checkOn) => set({ checkOn })} />
          </span>
        </div>
      </div>

      <div className="lgroup scroll-apps" role="list" aria-label="Scroll limits">
        {f.apps.map((a) => {
          return (
            <div key={a.pkg} className="lrow two scroll-app" role="listitem">
              <button type="button" className="lrow-main" onClick={() => setOpen({ kind: 'app', pkg: a.pkg })}>
                <span className="lrow-lead"><AppMark label={a.label} app={a.pkg} size={40} /></span>
                <span className="lrow-text">
                  <span className="lrow-title">{a.label}</span>
                  <span className={cx('lrow-sub', (!!a.untilWords || (a.limit > 0 && a.used > a.limit)) && 'c-error')}>{appLine(a)}</span>
                  {a.limit > 0 && !a.untilWords && <Bar used={a.used} limit={a.limit} />}
                </span>
                <span className={cx('scroll-limit t-num', !a.limit && !a.untilWords && 'none')}>
                  {a.untilWords ? <Icon name="block" size={18} /> : a.limit ? `${a.limit}/day` : 'Set limit'}
                </span>
              </button>
            </div>
          )
        })}
        <div className="lrow">
          <button type="button" className="lrow-main" onClick={() => setOpen({ kind: 'add' })}>
            <span className="lrow-lead box"><Icon name="add" /></span>
            <span className="lrow-text">
              <span className="lrow-title">Add an app</span>
              {!f.apps.length && <span className="lrow-sub">Count its posts, Reels or scrolls, and set a limit</span>}
            </span>
          </button>
        </div>
      </div>

      {open?.kind === 'check' && <CheckSheet f={f} set={set} onClose={() => setOpen(null)} />}
      {open?.kind === 'app' && app && <AppSheet a={app} locked={f.locked} set={set} onClose={() => setOpen(null)} />}
      {open?.kind === 'add' && <AddSheet f={f} set={set} onClose={() => setOpen(null)} />}
    </section>
  )
}

/** The check's length. Its switch is on the row. */
function CheckSheet({ f, set, onClose }: { f: FocusState; set: (p: object) => void; onClose: () => void }) {
  return (
    <Dialog title="Check every" onClose={onClose} closeAbove className="scroll-sheet">
      <Seg full items={CHECKS.map((m) => ({ value: String(m), label: `${m} min` }))} value={String(f.checkMinutes)}
        onChange={(m) => {
          const n = Number(m)
          if (f.locked && f.checkOn && n > f.checkMinutes) return
          set({ checkMinutes: n, checkOn: true })
        }} />
      <p className="t-bm c-muted scroll-note">
        After this long in one app, Gatekeeper asks if you really want to keep going: close it, 5 or 15 more minutes, or block it until tomorrow. Never in calls, maps or the camera.
        {f.locked && f.checkOn && ' Strict Mode is on: it can only get shorter.'}
      </p>
    </Dialog>
  )
}

/** Press to step once; hold to keep stepping, faster after a moment (as the cooldown's picker). */
function useHold(step: (d: number) => boolean) {
  const timer = useRef(0)
  const stop = useRef(() => {})
  useEffect(() => () => stop.current(), [])
  return (d: number) => (e: RPointerEvent) => {
    if (e.button !== 0) return
    e.preventDefault()
    stop.current()
    if (!step(d)) return
    let n = 0
    const tick = () => { if (!step(d)) return stop.current(); n++; timer.current = window.setTimeout(tick, n > 8 ? 50 : 110) }
    const end = () => { window.clearTimeout(timer.current); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end) }
    stop.current = end
    timer.current = window.setTimeout(tick, 400)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
  }
}

/** Any number: − [count] +. The buttons step by 1 (by 5 past 20, by 10 past 100; hold to run); tap the
 *  number to type one. 0 is no limit. [max]: the highest allowed now (Strict Mode: the current limit). */
function CountPicker({ value, max, word, onChange }: { value: number; max: number; word: string; onChange: (n: number) => void }) {
  const latest = useRef(value)
  latest.current = value
  const [text, setText] = useState<string | null>(null)
  const set = (v: number) => {
    const next = Math.min(max, Math.max(0, v))
    if (next === latest.current) return false
    latest.current = next
    onChange(next)
    return true
  }
  const by = (v: number) => (v < 20 ? 1 : v < 100 ? 5 : 10)
  const step = (d: number) => {
    const v = latest.current
    if (d > 0) return set(v === 0 ? 5 : Math.floor(v / by(v)) * by(v) + by(v))
    return set(v <= 1 ? 0 : Math.ceil(v / by(v - 1)) * by(v - 1) - by(v - 1))
  }
  const hold = useHold(step)
  const commit = () => { if (text !== null) { const n = Number(text); if (text && Number.isFinite(n)) set(n); setText(null) } }
  return (
    <div className="scroll-pick" role="group" aria-label={`${word} a day`}>
      <button type="button" className="scroll-pick-btn" aria-label="Fewer" disabled={value <= 0} onPointerDown={hold(-1)} onClick={(e) => { if (e.detail === 0) step(-1) }}><Icon name="remove" /></button>
      <label className="scroll-pick-box">
        <input className="scroll-pick-n t-num" inputMode="numeric" role="spinbutton" aria-label={`${word} a day`} aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}
          placeholder="None" value={text ?? (value ? String(value) : '')}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => setText(e.target.value.replace(/\D/g, '').slice(0, 4))}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); setText(null); step(e.key === 'ArrowUp' ? 1 : -1) }
            if (e.key === 'Enter') e.currentTarget.blur()
          }} />
        <span className="scroll-pick-unit">{value ? `${word} a day` : 'no limit'}</span>
      </label>
      <button type="button" className="scroll-pick-btn" aria-label="More" disabled={value >= max} onPointerDown={hold(1)} onClick={(e) => { if (e.detail === 0) step(1) }}><Icon name="add" /></button>
    </div>
  )
}

/** One app: its limit (any number, a few quick picks) and Block now. */
function AppSheet({ a, locked, set, onClose }: { a: FocusApp; locked: boolean; set: (p: object) => void; onClose: () => void }) {
  const presets = PRESETS[a.kind]
  // With Strict Mode locked a limit can be added or lowered, never raised or taken away.
  const allowed = (n: number) => !locked || (n > 0 && (!a.limit || n <= a.limit))
  const max = locked && a.limit ? a.limit : MAX
  const setLimit = (n: number) => { if (allowed(n) || n === a.limit) set({ limit: { pkg: a.pkg, count: n } }) }
  const what = a.kind === 'posts' ? `Each post that reaches your screen counts once, videos too. Past the limit, ${a.label} closes until tomorrow.`
    : a.kind === 'reels' ? `Each ${a.word.replace(/s$/, '')} counts once. Past the limit, ${a.label}'s ${a.word} close until tomorrow; the rest of the app stays.`
      : `Each full swipe of the screen counts once. Past the limit, ${a.label} closes until tomorrow.`
  return (
    <Dialog title={a.label} onClose={onClose} closeAbove className="scroll-sheet" view={a.pkg}>
      <div className="scroll-today">
        <span className="t-bl">{a.limit ? `${a.used} of ${a.limit} ${a.word} today` : `${a.used} ${a.word} today`}</span>
        {a.limit > 0 && <Bar used={a.used} limit={a.limit} />}
      </div>
      <h3 className="scroll-h">{a.word.charAt(0).toUpperCase() + a.word.slice(1)} a day</h3>
      <CountPicker value={a.limit} max={max} word={a.word} onChange={setLimit} />
      <div className="scroll-presets" role="radiogroup" aria-label={`Quick picks, ${a.word} a day`}>
        {[...presets, 0].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={a.limit === n} disabled={!allowed(n) && a.limit !== n}
            className={cx('scroll-preset state t-num', a.limit === n && 'on')} onClick={() => setLimit(n)}>
            {a.limit === n && <Icon name="check" size={18} />}{n ? n : 'No limit'}
          </button>
        ))}
      </div>
      <p className="t-bm c-muted scroll-note">{what}{locked && ' Strict Mode is on: the limit can only go down.'}</p>

      <h3 className="scroll-h">Block now</h3>
      {a.untilWords ? (
        <div className="scroll-blocked">
          <span className="t-bl"><Icon name="block" size={20} className="c-error" />Blocked {a.untilWords}</span>
          {!locked && <Btn kind="text" onClick={() => set({ unblock: a.pkg })}>Unblock</Btn>}
        </div>
      ) : (
        <div className="scroll-now">
          <Btn kind="tonal" icon="schedule" onClick={() => { set({ block: { pkg: a.pkg, minutes: 60 } }); haptic('confirm') }}>For 1 hour</Btn>
          <Btn kind="tonal" icon="block" onClick={() => { set({ block: { pkg: a.pkg, minutes: 0 } }); haptic('confirm') }}>Until tomorrow</Btn>
        </div>
      )}
      {!locked && (
        <div className="scroll-remove">
          <Btn kind="text" onClick={() => { set({ untrack: a.pkg }); onClose() }}>Take {a.label} off this list</Btn>
        </div>
      )}
    </Dialog>
  )
}

/** Any app on the phone: picking one adds it to the list, and its sheet opens ready to set a limit. */
function AddSheet({ f, set, onClose }: { f: FocusState; set: (p: object) => void; onClose: () => void }) {
  const apps = useMemo<PhoneApp[]>(() => {
    try { const raw = bridge()?.phoneApps?.(); if (raw) return JSON.parse(raw) as PhoneApp[] } catch { /* older app */ }
    return []
  }, [])
  const [q, setQ] = useState('')
  const [picked, setPicked] = useState<PhoneApp | null>(null)
  const shown = new Set(f.apps.map((a) => a.pkg))
  const needle = q.trim().toLowerCase()
  const list = apps.filter((a) => !shown.has(a.pkg) && (!needle || a.label.toLowerCase().includes(needle)))
  if (picked) {
    const known = f.apps.find((a) => a.pkg === picked.pkg)
    const a: FocusApp = known ?? { pkg: picked.pkg, label: picked.label, kind: 'scrolls', word: 'scrolls', used: 0, limit: 0 }
    return <AppSheet a={a} locked={f.locked} set={(p) => { set(p) }} onClose={onClose} />
  }
  return (
    <Dialog title="Add an app" onClose={onClose} closeAbove className="ft-sheet" view="list">
      <Field value={q} onChange={setQ} placeholder="Search apps" sm />
      <div className="ft-app-list" role="list">
        {list.map((a) => (
          <div key={a.pkg} className="ft-app" role="listitem">
            <button type="button" className="ft-app-main state" onClick={() => { set({ track: a.pkg }); setPicked(a) }}>
              <AppMark label={a.label} app={a.pkg} size={32} />
              <span className="t-bl ellipsis">{a.label}</span>
            </button>
            <Icon name="chevRight" className="c-muted" />
          </div>
        ))}
        {!list.length && <p className="t-bm c-muted ft-app-none">{needle ? `No app called “${q.trim()}”.` : 'Every app is already in the list.'}</p>}
      </div>
    </Dialog>
  )
}
