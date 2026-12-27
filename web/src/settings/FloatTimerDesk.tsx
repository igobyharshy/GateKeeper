// Settings → Float timer, on a computer (Build 53): the phone's float timer for browsers and Windows apps, in
// one place. Browsers' settings are the account's (settings.tracking.floatTimer), the same in every browser,
// and reach them at once; the Windows app's are this PC's own, through its bridge (ThisComputer.tsx). Saves as
// you change. While Strict Mode is locked the timer can be turned on, not off. The preview shows the pills as
// they will look, and is where you pick the corner: click a corner of it.
import type { CSSProperties } from 'react'
import { FormRow, SwitchLine } from '../blocking/DeskForm'
import { Icon } from '../ui/Icon'
import { Btn, Seg, cx } from '../ui/kit'
import { useStore } from '../store'
import { useLock } from '../strict'
import { floatPrefs, type FloatCorner, type FloatPrefs } from '../../../shared/floatTimer'
import { flowColour } from '../../../shared/flowColour'
import { SaveError } from './parts'
import { useSettingsSaver } from '../pages/SettingsPhone'
import { hasComputerSettings, useFlowPrefs, timerBridge, appLabel, type FlowPrefs } from './ThisComputer'

const LOCKED = 'Strict Mode is locked, so this can only get stricter'

/** The browsers' float timer settings, and a way to change them (saved to the account, sent to the extension). */
export function useFloatPrefs(): { v: FloatPrefs; set: (p: Partial<FloatPrefs>) => void; state: ReturnType<typeof useSettingsSaver>['state'] } {
  const { settings } = useStore()
  const { save, state } = useSettingsSaver()
  const t = settings?.tracking ?? {}
  const v = floatPrefs(t.floatTimer)
  const set = (p: Partial<FloatPrefs>) => {
    void save({ tracking: { ...t, floatTimer: { ...v, ...p } } }).then(() => {
      // The extension picks it up now, not at its next minute.
      window.postMessage({ type: 'gatekeeper:block-sets-changed' }, location.origin)
    })
  }
  return { v, set, state }
}

/** "On · Every site" for the section list. */
export function floatLine(v: FloatPrefs): string {
  return v.on ? `On · ${v.sites === 'all' ? 'Every site' : 'Sites with a limit'}` : 'Off'
}

const CORNERS: { c: FloatCorner; label: string }[] = [
  { c: 'tl', label: 'Top left' }, { c: 'tr', label: 'Top right' }, { c: 'bl', label: 'Bottom left' }, { c: 'br', label: 'Bottom right' },
]

/** The pills as a page shows them, in their corner of a small page; each corner is a button that moves them there. */
function Preview({ v, onCorner }: { v: FloatPrefs; onCorner: (c: FloatCorner) => void }) {
  const time = v.time === 'left' ? (v.format === 'clock' ? '0:21:18' : '21m 18s') : (v.format === 'clock' ? '0:08:42' : '8m 42s')
  const style = { '--fp-s': v.size / 100, opacity: v.opacity / 100 } as CSSProperties
  const counts = v.counts !== 'never'
  const label = `Preview: the timer showing ${time}${v.time === 'left' ? ' left' : ''}${counts ? ', and 12 Reels left' : ''}, in the ${CORNERS.find((x) => x.c === v.corner)!.label.toLowerCase()} corner`
  return (
    <div className="fp-stage" data-c={v.corner}>
      <div className="fp-page" aria-hidden="true"><i /><i /><i /><i className="short" /></div>
      {CORNERS.map((x) => (
        <button key={x.c} type="button" className={cx('fp-corner state', x.c, v.corner === x.c && 'on')} aria-pressed={v.corner === x.c} aria-label={`Put it in the ${x.label.toLowerCase()} corner`} data-tip={x.label} onClick={() => onCorner(x.c)} />
      ))}
      <span className="fp-pills" role="img" aria-label={label} style={style}>
        <span className="fp-pill"><span className="fp-dot" style={{ color: flowColour(v.time === 'left' ? 0.53 : 0.29).bg }}><Icon name="timerFill" /></span><span className="fp-num t-num">{time}</span>{v.time === 'left' && <span className="fp-word">left</span>}</span>
        {counts && <span className="fp-pill"><span className="fp-dot" style={{ color: flowColour(0.6).bg }}><Icon name="reelsFill" /></span><span className="fp-num t-num">12</span><span className="fp-word">Reels left</span></span>}
      </span>
    </div>
  )
}

/** Sites or apps it never shows on, each with a way back. */
function Never({ list, name, onChange }: { list: string[]; name: (x: string) => string; onChange: (l: string[]) => void }) {
  return (
    <div className="row gap-8 wrap">
      {list.map((a) => (
        <span key={a} className="opt-chip on">{name(a)}
          <button type="button" className="chip-x" aria-label={`Show it on ${name(a)} again`} onClick={() => onChange(list.filter((x) => x !== a))}><Icon name="close" size={16} /></button>
        </span>
      ))}
    </div>
  )
}

export function FloatTimerDesk() {
  const { v, set, state } = useFloatPrefs()
  const { locked } = useLock()
  const pc = hasComputerSettings()
  return (
    <div className="fm">
      <SaveError {...state} />
      <FormRow label="In browsers" hint="Chrome, Edge and Firefox, wherever you’re signed in to Gatekeeper">
        <SwitchLine on={v.on} label="Show the float timer" line="Your time on the site, and the Reels and posts you’ve seen" disabled={locked && v.on} why={LOCKED} onChange={(on) => set({ on })} />
        {v.on && (
          <>
            <Preview v={v} onCorner={(corner) => set({ corner })} />
            <p className="fm-under c-muted fp-cap">Click a corner to move it there, or drag the timer on any page.</p>
            <div className="fm-line fm-under"><span className="fp-lab">Where</span>
              <Seg label="On which sites" items={[{ value: 'all', label: 'Every site' }, { value: 'limited', label: 'Sites with a limit' }]} value={v.sites} onChange={(sites) => set({ sites })} />
            </div>
            <div className="fm-line fm-under"><span className="fp-lab">Time</span>
              <Seg label="Time" items={[{ value: 'left', label: 'Time left' }, { value: 'today', label: 'Time today' }]} value={v.time} onChange={(time) => set({ time })} />
              <span className="c-muted">{v.time === 'left' ? 'Counts down where a profile sets a daily limit' : 'Counts up, even with a daily limit'}</span>
            </div>
            <div className="fm-line fm-under"><span className="fp-lab">Counts</span>
              <Seg label="Counts" items={[{ value: 'always', label: 'Reels and posts' }, { value: 'limit', label: 'Only Reels' }, { value: 'never', label: 'Off' }]} value={v.counts} onChange={(counts) => set({ counts })} />
              <span className="c-muted">{v.counts === 'limit' ? 'Posts show only where a profile limits them' : v.counts === 'never' ? 'Limits still count and block' : 'Each one counts once a day, after 1.5 seconds on screen'}</span>
            </div>
            <div className="fm-line fm-under"><span className="fp-lab">Format</span>
              <Seg label="Format" items={[{ value: 'clock', label: '0:08:42' }, { value: 'words', label: '8m 42s' }]} value={v.format} onChange={(format) => set({ format })} />
            </div>
            <div className="fm-line fm-under"><span className="fp-lab">Size</span>
              <Seg label="Size" items={[{ value: '90', label: 'Small' }, { value: '100', label: 'Medium' }, { value: '120', label: 'Large' }]} value={String([90, 100, 120].includes(v.size) ? v.size : 100)} onChange={(x) => set({ size: Number(x) })} />
            </div>
            <div className="fm-line fm-under"><span className="fp-lab">Transparency</span>
              <Seg label="Transparency" items={[{ value: '100', label: 'None' }, { value: '80', label: '20%' }, { value: '60', label: '40%' }]} value={String([100, 80, 60].includes(v.opacity) ? v.opacity : 100)} onChange={(x) => set({ opacity: Number(x) })} />
              {v.opacity < 100 && <span className="c-muted">Solid while you point at it</span>}
            </div>
            <div className="fm-line fm-under"><span className="fp-lab">Hide for</span>
              <Seg label="Hide for" items={[5, 15, 30, 60].map((n) => ({ value: String(n), label: `${n} min` }))} value={String(v.hide)} onChange={(x) => set({ hide: Number(x) })} />
              <span className="c-muted">When you pick Hide in the timer’s menu</span>
            </div>
            {v.hidden.length > 0 && <div className="fm-line fm-under"><span className="fp-lab">Never on</span><Never list={v.hidden} name={(x) => x} onChange={(hidden) => set({ hidden })} /></div>}
          </>
        )}
      </FormRow>
      {pc && <WindowsApps />}
    </div>
  )
}

/** The Windows app's own timer, over the app in front (this PC only). */
function WindowsApps() {
  const [w, setW] = useFlowPrefs()
  const { locked } = useLock()
  const set = (p: Partial<FlowPrefs>) => setW(p)
  return (
    <FormRow label="In Windows apps" hint="This computer only. Browsers have their own, above.">
      <div className="fm-line">
        <SwitchLine on={w.timer} label="Show the float timer" line="Over the app you’re in" disabled={locked && w.timer} why={LOCKED} onChange={(timer) => set({ timer })} />
        {w.timer && <Btn kind="outlined" className="xs" icon="visibility" onClick={() => timerBridge()?.previewTimer?.()} data-tip="Shows it for 10 seconds. Drag it anywhere.">Show it now</Btn>}
      </div>
      {w.timer && (
        <>
          <div className="fm-line fm-under"><span className="fp-lab">Where</span>
            <Seg label="In which apps" items={[{ value: 'limited', label: 'Apps with a limit' }, { value: 'all', label: 'Every app' }]} value={w.apps} onChange={(apps) => set({ apps })} />
          </div>
          <div className="fm-line fm-under"><span className="fp-lab">Time</span>
            <Seg label="Time" items={[{ value: 'left', label: 'Time left' }, { value: 'today', label: 'Time today' }]} value={w.time ?? 'left'} onChange={(time) => set({ time })} />
          </div>
          <div className="fm-line fm-under"><span className="fp-lab">Format</span>
            <Seg label="Format" items={[{ value: 'clock', label: '0:08:42' }, { value: 'words', label: '8m 42s' }]} value={w.format ?? 'clock'} onChange={(format) => set({ format })} />
          </div>
          {w.hidden.length > 0 && <div className="fm-line fm-under"><span className="fp-lab">Never in</span><Never list={w.hidden} name={appLabel} onChange={(hidden) => set({ hidden })} /></div>}
        </>
      )}
    </FormRow>
  )
}
