// Settings → This phone → Floating timer (F-002; per-app and "Show it now", 17 Dec 2026). Settings of
// this phone only: read and written through the app's bridge (GatekeeperAndroid.getFloatingTimer /
// setFloatingTimer), never synced. Saves at once. Outside the app (a browser, the screenshot harness)
// the page works on local state so it can be seen.
import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { Icon } from '../ui/Icon'
import { AppMark } from '../ui/AppMark'
import { Btn, Dialog, Field, ListGroup, ListRow, SectionHeader, Seg, Switch, TopBar, cx } from '../ui/kit'
import { haptic } from '../ui/haptic'
import type { CounterMode } from './Counting'

export type TimerMode = 'app' | 'phone' | 'countdown'
export type TimerApps = 'all' | 'except' | 'chosen' | 'limited'
/** Why the timer did or didn't show in the last app it saw (timer/TimerLogic.kt, Why). */
export type TimerWhy = 'shown' | 'off' | 'notChosen' | 'noLimit' | 'hiddenForAWhile' | 'keyboard' | 'fullscreen' | 'notAnApp' | 'screen' | 'preview'
export interface TimerState {
  enabled: boolean; mode: TimerMode; apps: TimerApps; opacity: number; text: number; format: 'clock' | 'words'; hide: number
  /** Switched off (Every app, Apps with a daily limit). */
  hiddenApps: string[]
  /** Switched on (Only apps you choose). */
  onlyApps: string[]
  last?: { pkg: string; app: string; why: TimerWhy; at: number }
}
export interface PhoneApp { pkg: string; label: string }
const DEFAULTS: TimerState = { enabled: false, mode: 'app', apps: 'all', opacity: 85, text: 100, format: 'clock', hide: 5, hiddenApps: [], onlyApps: [] }

type Bridge = { getFloatingTimer?(): string; setFloatingTimer?(json: string): boolean; previewFloatingTimer?(): boolean; phoneApps?(): string }
const bridge = () => (window as unknown as { GatekeeperAndroid?: Bridge }).GatekeeperAndroid

/** Older apps sent hidden apps as {pkg, label}. */
const pkgs = (a: unknown): string[] => (Array.isArray(a) ? a.map((x) => (typeof x === 'string' ? x : (x as { pkg?: string })?.pkg)).filter((x): x is string => !!x) : [])

/** Re-reads when the page comes back into view (after a look at another app). */
function useOnReturn(fn: () => void) {
  useEffect(() => {
    const on = () => { if (document.visibilityState === 'visible') fn() }
    document.addEventListener('visibilitychange', on)
    window.addEventListener('focus', on)
    return () => { document.removeEventListener('visibilitychange', on); window.removeEventListener('focus', on) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
}

/** The phone's floating-timer settings, and a way to change some of them. */
export function useFloatingTimer(): { value: TimerState; set: (patch: Partial<TimerState>) => void; native: boolean; preview: () => boolean } {
  const read = (): TimerState => {
    try {
      const raw = bridge()?.getFloatingTimer?.()
      if (raw) { const o = JSON.parse(raw); return { ...DEFAULTS, ...o, hiddenApps: pkgs(o.hiddenApps), onlyApps: pkgs(o.onlyApps) } }
    } catch { /* older app */ }
    return DEFAULTS
  }
  const [value, setValue] = useState<TimerState>(read)
  useOnReturn(() => { if (bridge()?.getFloatingTimer) setValue(read()) })
  const set = (patch: Partial<TimerState>) => {
    setValue((v) => ({ ...v, ...patch }))
    try { bridge()?.setFloatingTimer?.(JSON.stringify(patch)) } catch { /* older app */ }
  }
  const preview = () => { try { return bridge()?.previewFloatingTimer?.() ?? false } catch { return false } }
  return { value, set, native: !!bridge()?.getFloatingTimer, preview }
}

/** This phone's apps you can open (outside the app: a few, so the page can be seen). */
function usePhoneAppList(): PhoneApp[] {
  return useMemo(() => {
    try { const raw = bridge()?.phoneApps?.(); if (raw) return JSON.parse(raw) as PhoneApp[] } catch { /* older app */ }
    return SAMPLE_APPS
  }, [])
}
const SAMPLE_APPS: PhoneApp[] = ['Browser', 'Camera', 'Chat', 'Maps', 'Music', 'Notes', 'Photos', 'Podcasts', 'Social', 'Video', 'Weather']
  .map((n) => ({ pkg: `com.example.${n.toLowerCase()}`, label: n }))

/** Whether the timer shows in [pkg], by the choice of apps (its limit aside). The same switch in every mode. */
export const timerIn = (v: TimerState, pkg: string) => (v.apps === 'chosen' ? v.onlyApps.includes(pkg) : !v.hiddenApps.includes(pkg))
export function withApp(v: TimerState, pkg: string, on: boolean): Partial<TimerState> {
  if (v.apps === 'chosen') return { onlyApps: on ? [...new Set([...v.onlyApps, pkg])] : v.onlyApps.filter((p) => p !== pkg) }
  // Leaving one out of "Every app" makes it "Every app except" (as the phone does).
  return { ...(v.apps === 'all' && !on ? { apps: 'except' as const } : {}), hiddenApps: on ? v.hiddenApps.filter((p) => p !== pkg) : [...new Set([...v.hiddenApps, pkg])] }
}

/** "On · Time in this app" for the This phone row. */
export function timerLine(v: TimerState): string {
  return v.enabled ? `On · ${MODES.find((m) => m.value === v.mode)!.short}` : 'Off'
}

/** The switch's second line: is it working, and if not, why (in the last app it saw). */
export function timerStatus(v: TimerState): string {
  if (!v.enabled) return 'Off'
  if (v.apps === 'chosen' && v.onlyApps.length === 0) return 'Not showing: no apps chosen yet'
  const l = v.last
  if (!l) return 'Shows over your apps'
  switch (l.why) {
    case 'shown': return `Showing in ${l.app}`
    case 'notChosen': return `Not in ${l.app}: it’s switched off there`
    case 'noLimit': return `Not in ${l.app}: it has no daily limit`
    case 'hiddenForAWhile': return `Hidden for a while in ${l.app}`
    case 'keyboard': return `Hidden in ${l.app} while you type`
    case 'fullscreen': return `Hidden in ${l.app} during full-screen video`
    default: return 'Shows over your apps'
  }
}

/** The apps row's summary: "Every app", "All but 3", "4 apps". */
export function appsLine(v: TimerState): string {
  if (v.apps === 'chosen') return v.onlyApps.length ? `${v.onlyApps.length} app${v.onlyApps.length === 1 ? '' : 's'}` : 'None yet'
  const off = v.hiddenApps.length
  if (v.apps === 'except') return off ? `${off} app${off === 1 ? '' : 's'} left out` : 'None left out yet'
  return off ? `All but ${off}` : v.apps === 'limited' ? 'Every app with a limit' : 'Every app'
}

const MODES: { value: TimerMode; label: string; sub?: string; short: string }[] = [
  { value: 'app', label: 'Time in this app today', short: 'Time in this app' },
  { value: 'phone', label: 'Phone time today', short: 'Phone time' },
  { value: 'countdown', label: 'Time left today', sub: 'For apps with a daily limit. Others show their time.', short: 'Time left' },
]
const COUNTS: { value: CounterMode; label: string; sub: string }[] = [
  { value: 'always', label: 'Reels and posts', sub: 'Each one counts once a day, after 1.5 seconds on screen' },
  { value: 'limit', label: 'Only Reels', sub: 'Posts show only where a profile limits them' },
  { value: 'never', label: 'Off', sub: 'Limits still count and block' },
]
const WHICH: { value: TimerApps; label: string; sub?: string }[] = [
  { value: 'all', label: 'Every app' },
  { value: 'except', label: 'Every app except…', sub: 'Leave out the apps you choose' },
  { value: 'chosen', label: 'Only apps you choose' },
  { value: 'limited', label: 'Apps with a daily limit', sub: 'Set in a profile’s daily allowance' },
]
const sample = (f: TimerState['format'], mode: TimerMode) => (mode === 'phone' ? (f === 'clock' ? '2:14:05' : '2h 14m') : mode === 'countdown' ? (f === 'clock' ? '0:21:18' : '21m 18s') : (f === 'clock' ? '0:08:42' : '8m 42s'))

/** The floating timer as the phone shows it: a dark pill with the time, and in Reels a second pill
 *  with the count (timer/FloatingTimerChip.kt). Follows Transparency and Text size. */
function TimerPreview({ v, counter }: { v: TimerState; counter: CounterMode }) {
  const time = sample(v.format, v.mode)
  const style = { opacity: v.opacity / 100, '--ft-text': v.text / 100 } as CSSProperties
  return (
    <span className="ft-pills" role="img" aria-label={counter === 'never' ? `Preview: the timer showing ${time}` : `Preview: the timer showing ${time}, and in Reels a second pill showing 14 Reels`} style={style}>
      <span className="ft-pill">
        <span className="ft-pill-dot flow"><Icon name="timerFill" /></span>
        <span className="ft-pill-num t-num">{time}</span>
      </span>
      {counter !== 'never' && <span className="ft-pill">
        <span className="ft-pill-dot reels"><Icon name="reelsFill" /></span>
        <span className="ft-pill-num t-num">14</span><span className="ft-pill-word">Reels</span>
      </span>}
    </span>
  )
}

function Radios<T extends string>({ label, items, value, onChange }: { label: string; items: { value: T; label: string; sub?: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="lgroup" role="radiogroup" aria-label={label}>
      {items.map((m) => (
        <button key={m.value} type="button" role="radio" aria-checked={value === m.value} className="ft-radio state" onClick={() => onChange(m.value)}>
          <span className="ft-radio-t"><span className="t-bl">{m.label}</span>{m.sub && <span className="t-bm c-muted">{m.sub}</span>}</span>
          <Icon name={value === m.value ? 'radioOn' : 'radioOff'} className={cx(value === m.value && 'c-primary')} />
        </button>
      ))}
    </div>
  )
}

export function FloatingTimerPage({ value: v, onChange, onBack, native, onPreview, counts, onCounts, counter = 'always', onCounter }: {
  value: TimerState; onChange: (p: Partial<TimerState>) => void; onBack: () => void; native: boolean; onPreview?: () => boolean
  /** Today's Reels and posts, and the way to their page. */
  counts?: string; onCounts?: () => void
  /** Which counts the second pill shows (the phone's counter setting). */
  counter?: CounterMode; onCounter?: (c: CounterMode) => void
}) {
  const set = (p: Partial<TimerState>) => { haptic('tick'); onChange(p) }
  const [picking, setPicking] = useState(false)
  const [previewed, setPreviewed] = useState<'shown' | 'failed' | null>(null)
  const preview = () => {
    haptic('tick')
    const ok = onPreview?.() ?? false
    setPreviewed(ok ? 'shown' : 'failed')
  }
  const which = (a: TimerApps) => {
    // "Every app" means every app: nothing left out.
    set(a === 'all' ? { apps: a, hiddenApps: [] } : { apps: a })
    // Nothing chosen yet: the list opens ready to choose from.
    if ((a === 'chosen' && v.onlyApps.length === 0) || (a === 'except' && v.hiddenApps.length === 0)) setPicking(true)
  }
  return (
    <>
      <TopBar title="Float timer" back={onBack} />
      <div className="set-page ft-page">
        {!native && <p className="t-bm c-muted">Works in the Gatekeeper app on Android.</p>}
        <ListGroup className="set-first">
          <ListRow lead={<Icon name="timer" />} title="Float timer" sub={timerStatus(v)} onClick={() => set({ enabled: !v.enabled })}
            trail={<Switch on={v.enabled} label="Float timer" onChange={(on) => set({ enabled: on })} />} />
        </ListGroup>

        <div className="ft-preview">
          <TimerPreview v={v} counter={counter} />
          <Btn kind="tonal" icon="visibility" disabled={!native} onClick={preview}>Show it now</Btn>
        </div>
        <p className={cx('t-bm ft-preview-line', previewed === 'failed' ? 'c-error' : 'c-muted')} aria-live="polite">
          {previewed === 'failed' ? 'Can’t show it: Gatekeeper’s blocking service is off. Turn it on in Permissions.'
            : previewed === 'shown' ? 'It’s on screen for 10 seconds. Drag it to where you want it.' : 'Shows it for 10 seconds, in the spot where it will sit.'}
        </p>

        <p className="t-bm c-muted ft-colors">The dot turns from green to amber, then red after 30 minutes in an app or at the end of a daily limit.</p>

        <SectionHeader title="In which apps" />
        <Radios label="In which apps" items={WHICH} value={v.apps} onChange={which} />
        {v.apps !== 'all' && (
          <ListGroup className="ft-apps">
            <ListRow lead={<Icon name="apps" />} box title={v.apps === 'except' ? 'Left out' : 'Apps'} sub={appsLine(v)} trail="chev" onClick={() => setPicking(true)} />
          </ListGroup>
        )}

        <SectionHeader title="Time" />
        <Radios label="Time" items={MODES} value={v.mode} onChange={(mode) => set({ mode })} />

        {onCounter && (
          <>
            <SectionHeader title="Counts" />
            <Radios label="Counts" items={COUNTS} value={counter} onChange={(c) => { haptic('tick'); onCounter(c) }} />
            {onCounts && (
              <ListGroup className="ft-apps">
                <ListRow lead={<Icon name="reels" />} box title="Counted today" sub={counts} trail="chev" onClick={onCounts} />
              </ListGroup>
            )}
          </>
        )}

        <SectionHeader title="Look and behaviour" />
        <div className="lgroup">
          <div className="set-block">
            <span className="set-block-text"><span className="t-bl">Format</span></span>
            <Seg full items={[{ value: 'clock', label: '0:08:42' }, { value: 'words', label: '8m 42s' }]} value={v.format} onChange={(f) => set({ format: f as TimerState['format'] })} />
          </div>
          <label className="set-block">
            <span className="set-block-text ft-range-h"><span className="t-bl">Transparency</span><span className="t-bm t-num">{100 - v.opacity}%</span></span>
            <input className="ft-range" type="range" min={0} max={70} step={5} value={100 - v.opacity} onChange={(e) => onChange({ opacity: 100 - Number(e.target.value) })} />
          </label>
          <label className="set-block">
            <span className="set-block-text ft-range-h"><span className="t-bl">Text size</span><span className="t-bm t-num">{v.text}%</span></span>
            <input className="ft-range" type="range" min={80} max={160} step={10} value={v.text} onChange={(e) => onChange({ text: Number(e.target.value) })} />
          </label>
          <div className="set-block">
            <span className="set-block-text"><span className="t-bl">Hide for</span><span className="t-bm">Hold the timer, then Hide. A double tap does the same.</span></span>
            <Seg full items={[1, 5, 15, 30].map((n) => ({ value: String(n), label: `${n} min` }))} value={String(v.hide)} onChange={(n) => set({ hide: Number(n) })} />
          </div>
        </div>
        <p className="t-bm c-muted ft-foot">Limits for Reels and posts are set in a profile, under Schedule and limits.</p>
        <p className="t-bm c-muted ft-foot">Drag the timer to move it. It stays over full-screen Reels, and steps away in other full-screen video, while you type and on the lock screen.</p>
      </div>
      {picking && <TimerAppsSheet value={v} onChange={set} onClose={() => setPicking(false)} />}
    </>
  )
}

/** The phone's apps, a switch each: on = the timer shows there. */
function TimerAppsSheet({ value: v, onChange, onClose }: { value: TimerState; onChange: (p: Partial<TimerState>) => void; onClose: () => void }) {
  const apps = usePhoneAppList()
  const [q, setQ] = useState('')
  // The order is fixed when the sheet opens (apps it shows in first), so nothing moves under your thumb.
  // "Every app except": a switch is on for an app left out. Otherwise on = the timer shows there.
  const out = v.apps === 'except'
  const sw = (pkg: string) => (out ? !timerIn(v, pkg) : timerIn(v, pkg))
  const [order] = useState(() => [...apps].sort((a, b) => Number(sw(b.pkg)) - Number(sw(a.pkg)) || a.label.localeCompare(b.label)))
  const needle = q.trim().toLowerCase()
  const list = order.filter((a) => !needle || a.label.toLowerCase().includes(needle))
  const shown = apps.filter((a) => timerIn(v, a.pkg)).length
  return (
    <Dialog title={v.apps === 'except' ? 'Left out' : 'Apps'} onClose={onClose} closeAbove className="ft-sheet">
      <p className="t-bm c-muted ft-sheet-line">
        {out ? `${apps.length - shown} left out. The timer shows in every other app.` : v.apps === 'limited' ? `Shows in ${shown} of ${apps.length}, where a profile sets a daily limit.` : `Shows in ${shown} of ${apps.length}.`}
      </p>
      <Field value={q} onChange={setQ} placeholder="Search apps" sm />
      <div className="ft-app-list" role="list">
        {list.map((a) => {
          const on = sw(a.pkg)
          return (
            <div key={a.pkg} className="ft-app" role="listitem">
              <button type="button" className="ft-app-main state" onClick={() => onChange(withApp(v, a.pkg, out ? on : !on))}>
                <AppMark label={a.label} app={a.pkg} size={32} />
                <span className="t-bl ellipsis">{a.label}</span>
              </button>
              <Switch on={on} label={out ? `Leave out ${a.label}` : a.label} onChange={(x) => onChange(withApp(v, a.pkg, out ? !x : x))} />
            </div>
          )
        })}
        {!list.length && <p className="t-bm c-muted ft-app-none">No app called “{q.trim()}”.</p>}
      </div>
    </Dialog>
  )
}
