// While you scroll (Build 47; Build 50 moved scroll limits into profiles as "Scrolls a day"): the top
// of the phone's Blocking page, right under Strict Mode. The flow timer, the check every 30 minutes,
// and a row for each app blocked from the timer or the check, to unblock it. All of it is this phone's
// own (app/…/focus/FocusPrefs.kt), read and written through the app's bridge (GatekeeperAndroid.getFocus
// / setFocus); nothing here syncs. While Strict Mode is locked only stricter changes stick.
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Icon } from '../ui/Icon'
import { AppMark } from '../ui/AppMark'
import { Btn, Dialog, Seg, Switch } from '../ui/kit'
import { haptic } from '../ui/haptic'
import { timerStatus, useFloatingTimer } from '../settings/FloatingTimer'

/** An app blocked now from the timer or the check. */
export interface FocusApp { pkg: string; label: string; until?: number; untilWords?: string }
export interface FocusState { checkOn: boolean; checkMinutes: number; checkSkip: string[]; locked: boolean; tomorrow: number; apps: FocusApp[] }

type Bridge = { getFocus?(): string; setFocus?(json: string): string }
const bridge = () => (window as unknown as { GatekeeperAndroid?: Bridge }).GatekeeperAndroid

/** This phone's While-you-scroll state; null in an app too old to have it. Re-read every few seconds (blocks end). */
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

const CHECKS = [15, 30, 45, 60]

export function ScrollSection() {
  const nav = useNavigate()
  const focus = useFocus()
  const timer = useFloatingTimer()
  const [checkOpen, setCheckOpen] = useState(false)
  const f = focus.value
  // An app too old to have it: the section waits for the update instead of showing what it can't do.
  if (!f) return null
  const set = (patch: object) => { haptic('tick'); focus.set(patch) }
  const blocked = f.apps.filter((a) => a.untilWords)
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
          <button type="button" className="lrow-main" onClick={() => setCheckOpen(true)}>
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
        {blocked.map((a) => (
          <div key={a.pkg} className="lrow two">
            <div className="lrow-main">
              <span className="lrow-lead"><AppMark label={a.label} app={a.pkg} size={40} /></span>
              <span className="lrow-text"><span className="lrow-title">{a.label}</span><span className="lrow-sub c-error">Blocked {a.untilWords}</span></span>
            </div>
            {!f.locked && <span className="lrow-trail"><Btn kind="text" onClick={() => set({ unblock: a.pkg })}>Unblock</Btn></span>}
          </div>
        ))}
      </div>
      {checkOpen && <CheckSheet f={f} set={set} onClose={() => setCheckOpen(false)} />}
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
