// Settings → This phone → Floating timer (F-002). Settings of this phone only: read and written through
// the app's bridge (GatekeeperAndroid.getFloatingTimer / setFloatingTimer), never synced. Saves at once.
// Outside the app (a browser, the screenshot harness) the page works on local state so it can be seen.
import { useState } from 'react'
import { Icon } from '../ui/Icon'
import { ListGroup, ListRow, SectionHeader, Seg, Switch, TopBar, cx } from '../ui/kit'
import { haptic } from '../ui/haptic'

export type TimerMode = 'app' | 'phone' | 'countdown'
export interface TimerState {
  enabled: boolean; mode: TimerMode; apps: 'limited' | 'all'; opacity: number; text: number; format: 'clock' | 'words'; hide: number
  hiddenApps: { pkg: string; label: string }[]
}
const DEFAULTS: TimerState = { enabled: false, mode: 'app', apps: 'limited', opacity: 85, text: 100, format: 'clock', hide: 5, hiddenApps: [] }

type Bridge = { getFloatingTimer?(): string; setFloatingTimer?(json: string): boolean }
const bridge = () => (window as unknown as { GatekeeperAndroid?: Bridge }).GatekeeperAndroid

/** The phone's floating-timer settings, and a way to change some of them. */
export function useFloatingTimer(): { value: TimerState; set: (patch: Partial<TimerState>) => void; native: boolean } {
  const read = (): TimerState => {
    try { const raw = bridge()?.getFloatingTimer?.(); if (raw) return { ...DEFAULTS, ...JSON.parse(raw) } } catch { /* older app */ }
    return DEFAULTS
  }
  const [value, setValue] = useState<TimerState>(read)
  const set = (patch: Partial<TimerState>) => {
    setValue((v) => ({ ...v, ...patch }))
    try { bridge()?.setFloatingTimer?.(JSON.stringify(patch)) } catch { /* older app */ }
  }
  return { value, set, native: !!bridge()?.getFloatingTimer }
}

/** "On · Time in this app" for the This phone row. */
export function timerLine(v: TimerState): string {
  return v.enabled ? `On · ${MODES.find((m) => m.value === v.mode)!.short}` : 'Off'
}

const MODES: { value: TimerMode; label: string; sub?: string; short: string }[] = [
  { value: 'app', label: 'Time in this app today', short: 'Time in this app' },
  { value: 'phone', label: 'Phone time today', short: 'Phone time' },
  { value: 'countdown', label: 'Time left today', sub: 'For apps with a daily limit. Others show their time.', short: 'Time left' },
]
const sample = (f: TimerState['format'], mode: TimerMode) => (mode === 'phone' ? (f === 'clock' ? '2:14:05' : '2h 14m') : mode === 'countdown' ? (f === 'clock' ? '0:21:18' : '21m 18s') : (f === 'clock' ? '0:08:42' : '8m 42s'))

export function FloatingTimerPage({ value: v, onChange, onBack, native }: { value: TimerState; onChange: (p: Partial<TimerState>) => void; onBack: () => void; native: boolean }) {
  const set = (p: Partial<TimerState>) => { haptic('tick'); onChange(p) }
  return (
    <>
      <TopBar title="Floating timer" back={onBack} />
      <div className="set-page ft-page">
        {!native && <p className="t-bm c-muted">Works in the Gatekeeper app on Android.</p>}
        <ListGroup className="set-first">
          <ListRow lead={<Icon name="timer" />} title="Floating timer" sub={v.enabled ? 'Shows over your apps' : 'Off'} onClick={() => set({ enabled: !v.enabled })}
            trail={<Switch on={v.enabled} label="Floating timer" onChange={(on) => set({ enabled: on })} />} />
        </ListGroup>

        <div className="ft-preview" aria-label="Preview" role="img">
          <span className="ft-chip t-num" style={{ opacity: v.opacity / 100, fontSize: `calc(14px * ${v.text / 100})` }}>{sample(v.format, v.mode)}</span>
        </div>

        <SectionHeader title="Shows" />
        <div className="lgroup" role="radiogroup" aria-label="Shows">
          {MODES.map((m) => (
            <button key={m.value} type="button" role="radio" aria-checked={v.mode === m.value} className="ft-radio state" onClick={() => set({ mode: m.value })}>
              <span className="ft-radio-t"><span className="t-bl">{m.label}</span>{m.sub && <span className="t-bm c-muted">{m.sub}</span>}</span>
              <Icon name={v.mode === m.value ? 'radioOn' : 'radioOff'} className={cx(v.mode === m.value && 'c-primary')} />
            </button>
          ))}
        </div>

        <SectionHeader title="Look and behaviour" />
        <div className="lgroup">
          <div className="set-block">
            <span className="set-block-text"><span className="t-bl">In which apps</span></span>
            <Seg full items={[{ value: 'limited', label: 'Apps with a limit' }, { value: 'all', label: 'Every app' }]} value={v.apps} onChange={(a) => set({ apps: a as TimerState['apps'] })} />
          </div>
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
            <span className="set-block-text"><span className="t-bl">Hide for</span><span className="t-bm">Tap the timer, then Hide. A double tap does the same.</span></span>
            <Seg full items={[1, 5, 15, 30].map((n) => ({ value: String(n), label: `${n} min` }))} value={String(v.hide)} onChange={(n) => set({ hide: Number(n) })} />
          </div>
        </div>

        {v.hiddenApps.length > 0 && <>
          <SectionHeader title="Hidden in these apps" />
          <ListGroup>
            {v.hiddenApps.map((a) => (
              <ListRow key={a.pkg} title={a.label} trail={<button type="button" className="btn text state" onClick={() => set({ hiddenApps: v.hiddenApps.filter((x) => x.pkg !== a.pkg) })}>Show again</button>} />
            ))}
          </ListGroup>
        </>}
        <p className="t-bm c-muted ft-foot">Drag the timer to move it. It hides itself in fullscreen video, while you type, and on the lock screen.</p>
      </div>
    </>
  )
}
