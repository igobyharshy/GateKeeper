// While you scroll (Build 47): the top of the phone's Blocking page, right under Strict Mode. The
// flow timer, the check every 30 minutes, and one row per app with today's count and its limit
// (Reddit 14/20 posts). A tap on an app opens its sheet: the limit and "Block now". All of it is
// this phone's own (app/…/focus/FocusPrefs.kt), read and written through the app's bridge
// (GatekeeperAndroid.getFocus / setFocus); nothing here syncs, and counts never leave the phone.
// While Strict Mode is locked only tighter changes stick (the phone enforces it too).
import { useEffect, useMemo, useState } from 'react'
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

/** Limits offered for each kind: a few, from "only a couple" up. */
const PRESETS: Record<FocusKind, number[]> = { posts: [5, 10, 20, 50], reels: [5, 10, 20, 40], scrolls: [20, 50, 100, 200] }
const CHECKS = [15, 30, 45, 60]

/** Where the count is against the limit: the flow timer's colours. */
function flowOf(used: number, limit: number): 'green' | 'amber' | 'red' {
  if (!limit) return 'green'
  const f = used / limit
  return f < 0.7 ? 'green' : f < 1 ? 'amber' : 'red'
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
          const flow = a.untilWords ? 'red' : flowOf(a.used, a.limit)
          return (
            <div key={a.pkg} className="lrow two scroll-app" role="listitem">
              <button type="button" className="lrow-main" onClick={() => setOpen({ kind: 'app', pkg: a.pkg })}>
                <span className="lrow-lead"><AppMark label={a.label} app={a.pkg} size={40} /></span>
                <span className="lrow-text">
                  <span className="lrow-title">{a.label}</span>
                  <span className={cx('lrow-sub', (!!a.untilWords || (a.limit > 0 && a.used > a.limit)) && 'c-error')}>{appLine(a)}</span>
                  {a.limit > 0 && !a.untilWords && (
                    <span className={cx('scroll-bar', flow)} aria-hidden><i style={{ width: `${Math.min(100, (a.used / a.limit) * 100)}%` }} /></span>
                  )}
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
            <span className="lrow-text"><span className="lrow-title">Another app</span></span>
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

/** One app: its limit (presets for what it counts) and Block now. */
function AppSheet({ a, locked, set, onClose, onBack }: { a: FocusApp; locked: boolean; set: (p: object) => void; onClose: () => void; onBack?: () => void }) {
  const presets = PRESETS[a.kind]
  const options = [0, ...presets, ...(a.limit && !presets.includes(a.limit) ? [a.limit] : [])].sort((x, y) => x - y)
  // With Strict Mode locked a limit can be added or lowered, never raised or taken away.
  const allowed = (n: number) => !locked || (n > 0 && (!a.limit || n <= a.limit))
  const what = a.kind === 'posts' ? `Each post that reaches your screen counts once, videos too. Past the limit, ${a.label} closes until tomorrow.`
    : a.kind === 'reels' ? `Each ${a.word.replace(/s$/, '')} counts once. Past the limit, ${a.label}'s ${a.word} close until tomorrow; the rest of the app stays.`
      : `Each full swipe of the screen counts once. Past the limit, ${a.label} closes until tomorrow.`
  return (
    <Dialog title={a.label} onClose={onClose} onBack={onBack} view={onBack ? 'limit' : undefined} closeAbove={!onBack} className="scroll-sheet">
      <div className="scroll-today">
        <span className="t-bl">{a.limit ? `${a.used} of ${a.limit} ${a.word} today` : `${a.used} ${a.word} today`}</span>
        {a.limit > 0 && <span className={cx('scroll-bar', flowOf(a.used, a.limit))} aria-hidden><i style={{ width: `${Math.min(100, (a.used / a.limit) * 100)}%` }} /></span>}
      </div>
      <h3 className="scroll-h">{a.word.charAt(0).toUpperCase() + a.word.slice(1)} a day</h3>
      <div className="scroll-presets" role="radiogroup" aria-label={`${a.word} a day`}>
        {options.map((n) => (
          <button key={n} type="button" role="radio" aria-checked={a.limit === n} disabled={!allowed(n) && a.limit !== n}
            className={cx('scroll-preset state t-num', a.limit === n && 'on')} onClick={() => set({ limit: { pkg: a.pkg, count: n } })}>
            {a.limit === n && <Icon name="check" size={18} />}{n ? n : 'None'}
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
    </Dialog>
  )
}

/** Any other app on the phone: pick one, and its sheet opens ready to set a limit. */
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
    return <AppSheet a={a} locked={f.locked} set={(p) => { set(p) }} onClose={onClose} onBack={() => setPicked(null)} />
  }
  return (
    <Dialog title="Another app" onClose={onClose} closeAbove className="ft-sheet" view="list">
      <Field value={q} onChange={setQ} placeholder="Search apps" sm />
      <div className="ft-app-list" role="list">
        {list.map((a) => (
          <div key={a.pkg} className="ft-app" role="listitem">
            <button type="button" className="ft-app-main state" onClick={() => setPicked(a)}>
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
