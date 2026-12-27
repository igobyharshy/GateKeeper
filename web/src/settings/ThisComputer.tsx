// Settings → This computer (the Windows app only): the flow timer and the 30-minute check, this PC's own,
// read and written through the app's bridge (GatekeeperDesktop.getFlow / setFlow), never synced, like the
// phone's (FloatingTimer.tsx). Saves at once. While Strict Mode is locked, changes can only be stricter:
// the timer and the check can be turned on, not off, and the check can come sooner, not later.
// A window narrower than the computer layout shows it as a page of cards, like the other phone pages.
import { useState } from 'react'
import { FormRow, SwitchLine } from '../blocking/DeskForm'
import { Icon } from '../ui/Icon'
import { Btn, PageBody, Seg, Switch, TopBar, cx, useBack } from '../ui/kit'
import { useLock } from '../strict'
import { BrowserLockCard, BrowserLockDesk, hasBrowserLock } from './BrowserLock'
import { useUpdate, versionAction, versionLine } from '../update'

export interface FlowPrefs { timer: boolean; apps: 'all' | 'limited'; check: boolean; checkMinutes: number; hidden: string[]; time?: 'left' | 'today'; format?: 'clock' | 'words' }
const DEFAULTS: FlowPrefs = { timer: true, apps: 'limited', check: false, checkMinutes: 30, hidden: [], time: 'left', format: 'clock' }
const CHECK_MINUTES = [15, 30, 45, 60]

type Bridge = { getFlow?(): string; setFlow?(json: string): string; previewTimer?(): void }
const bridge = () => (window as unknown as { GatekeeperDesktop?: Bridge }).GatekeeperDesktop
export const timerBridge = bridge
/** The Windows app can show this page (Build 27+). */
export const hasComputerSettings = () => typeof bridge()?.getFlow === 'function'

export function useFlowPrefs(): [FlowPrefs, (p: Partial<FlowPrefs>) => void] {
  const read = (): FlowPrefs => { try { const raw = bridge()?.getFlow?.(); return raw ? { ...DEFAULTS, ...JSON.parse(raw) } : DEFAULTS } catch { return DEFAULTS } }
  const [v, setV] = useState(read)
  const set = (p: Partial<FlowPrefs>) => {
    setV((x) => ({ ...x, ...p }))
    try { const raw = bridge()?.setFlow?.(JSON.stringify(p)); if (raw) setV({ ...DEFAULTS, ...JSON.parse(raw) }) } catch { /* older app */ }
  }
  return [v, set]
}

export const appLabel = (exe: string) => exe.replace(/\.exe$/i, '').replace(/^uwp:/, '')

const LOCKED = 'Strict Mode is locked, so this can only get stricter'

/** The apps the timer was hidden in, each with a way back. */
function Hidden({ list, onChange }: { list: string[]; onChange: (hidden: string[]) => void }) {
  return (
    <div className="row gap-8 wrap">
      {list.map((a) => (
        <span key={a} className="opt-chip on">{appLabel(a)}
          <button type="button" className="chip-x" aria-label={`Show the timer in ${appLabel(a)} again`} onClick={() => onChange(list.filter((x) => x !== a))}><Icon name="close" size={16} /></button>
        </span>
      ))}
    </div>
  )
}

/** On the Settings page: the check, as form rows (the float timer has its own section, FloatTimerDesk.tsx). */
export function ThisComputerDesk() {
  const [v, set] = useFlowPrefs()
  const { locked } = useLock()
  return (
    <div className="fm">
      <FormRow label="Check" hint="Keep going, 5 or 15 more minutes, or close it. Calls and meetings are left alone.">
        <SwitchLine on={v.check} label="Ask if you want to keep going" disabled={locked && v.check} why={LOCKED} onChange={(check) => set({ check })} />
        {v.check && (
          <div className="fm-line fm-under">
            <span>After</span>
            <div className="fm-picks" role="radiogroup" aria-label="Ask after">
              {CHECK_MINUTES.map((m) => {
                const later = locked && m > v.checkMinutes
                return <button key={m} type="button" role="radio" aria-checked={v.checkMinutes === m} disabled={later} data-tip={later ? LOCKED : undefined} className={cx('state', v.checkMinutes === m && 'on')} onClick={() => set({ checkMinutes: m })}>{m} min</button>
              })}
            </div>
            <span>in one app</span>
          </div>
        )}
      </FormRow>
      {hasBrowserLock() && <BrowserLockDesk />}
      <VersionRow />
    </div>
  )
}

/** This computer's build, and Update when a newer one is ready (update.tsx). */
function VersionRow() {
  const u = useUpdate()
  const version = desktopVersion()
  const act = versionAction(u)
  return (
    <FormRow label="Version">
      <div className="fm-line"><span aria-live="polite">{versionLine(u, version)}</span>{act && <Btn kind={act.primary ? 'filled' : 'outlined'} className="xs" disabled={act.disabled} onClick={act.run}>{act.label}</Btn>}</div>
    </FormRow>
  )
}

function desktopVersion(): string | null {
  try { const raw = (window as unknown as { GatekeeperDesktop?: { info?(): string } }).GatekeeperDesktop?.info?.(); return raw ? (JSON.parse(raw) as { version?: string }).version ?? null : null } catch { return null }
}

/** In a narrow window of the Windows app. */
export function ThisComputerPage() {
  const back = useBack('/settings')
  return <><TopBar title="This computer" back={back} /><PageBody className="set-page"><ThisComputer /></PageBody></>
}

function ThisComputer() {
  const [v, set] = useFlowPrefs()
  const { locked } = useLock()
  return (
    <>
      <div className="set-card">
        <h3 className="t-tm">Float timer</h3>
        <div className="rows flat">
          <label className={cx('r scope-r', locked && v.timer && 'off')}>
            <Icon name="timer" className="c-muted" />
            <span className="text"><span className="t-bl">Show the timer</span>
              <span className="t-bs c-muted">{locked && v.timer ? LOCKED : 'A small timer over the app you’re in: what’s left of its daily limit, green to red'}</span></span>
            <Switch on={v.timer} label="Show the timer" disabled={locked && v.timer} onChange={(timer) => set({ timer })} />
          </label>
          {v.timer && (
            <div className="r">
              <Icon name="apps" className="c-muted" />
              <span className="text"><span className="t-bl">In which apps</span>
                <span className="t-bs c-muted">{v.apps === 'all' ? 'Without a limit it shows the time since you opened the app' : 'Only apps a profile gives a daily limit'}</span></span>
              <Seg items={[{ value: 'limited', label: 'With a limit' }, { value: 'all', label: 'Every app' }]} value={v.apps} onChange={(apps) => set({ apps })} />
            </div>
          )}
        </div>
        {v.timer && (
          <div className="row gap-12 flow-foot">
            <Btn kind="tonal" className="xs" icon="visibility" onClick={() => bridge()?.previewTimer?.()}>Show it now</Btn>
            <span className="t-bs c-muted">Drag it anywhere. Click it to hide it or lock Strict Mode.</span>
          </div>
        )}
        {v.hidden.length > 0 && (
          <div className="col gap-4 flow-hidden">
            <span className="t-ls c-muted">Never shown in</span>
            <Hidden list={v.hidden} onChange={(hidden) => set({ hidden })} />
          </div>
        )}
      </div>

      <div className="set-card">
        <h3 className="t-tm">Check</h3>
        <div className="rows flat">
          <label className={cx('r scope-r', locked && v.check && 'off')}>
            <Icon name="hourglass" className="c-muted" />
            <span className="text"><span className="t-bl">Ask if you want to keep going</span>
              <span className="t-bs c-muted">{locked && v.check ? LOCKED : `After ${v.checkMinutes} min in one app: 5 or 15 more minutes, or close it. Calls and meetings are left alone.`}</span></span>
            <Switch on={v.check} label="Ask if you want to keep going" disabled={locked && v.check} onChange={(check) => set({ check })} />
          </label>
          {v.check && (
            <div className="r">
              <Icon name="schedule" className="c-muted" />
              <span className="text"><span className="t-bl">After</span></span>
              <div className="row gap-8" role="radiogroup" aria-label="Ask after">
                {CHECK_MINUTES.map((m) => {
                  const on = v.checkMinutes === m
                  const later = locked && m > v.checkMinutes
                  return <button key={m} type="button" role="radio" aria-checked={on} disabled={later} title={later ? LOCKED : undefined}
                    className={cx('opt-chip state', on && 'on')} onClick={() => set({ checkMinutes: m })}>{on && <Icon name="check" size={18} />}{m} min</button>
                })}
              </div>
            </div>
          )}
        </div>
      </div>
      {hasBrowserLock() && <BrowserLockCard />}
      <VersionCard />
    </>
  )
}

function VersionCard() {
  const u = useUpdate()
  const act = versionAction(u)
  return (
    <div className="set-card">
      <div className="rows flat">
        <div className="r">
          <Icon name={u?.latest ? 'download' : 'info'} className="c-muted" />
          <span className="text"><span className="t-bl">Version</span><span className="t-bs c-muted" aria-live="polite">{versionLine(u, desktopVersion())}</span></span>
          {act && <Btn kind={act.primary ? 'filled' : 'outlined'} className="xs" disabled={act.disabled} onClick={act.run}>{act.label}</Btn>}
        </div>
      </div>
    </div>
  )
}
