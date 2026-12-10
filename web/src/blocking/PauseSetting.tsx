// The 10-second pause, as a setting (on by default). It lives on the Blocking page, next to what it
// slows down. Turning it off waits for the same pause; while Strict Mode is locked it stays as it is.
import { useStore } from '../store'
import { pauseOn } from '../../../shared/profiles'
import { Icon } from '../ui/Icon'
import { Switch } from '../ui/kit'

/** The setting and a way to save it (errors come back as a message). */
export function usePauseSetting() {
  const { settings, saveSettings } = useStore()
  const protection = settings?.protection ?? { method: 'none' as const }
  return {
    on: pauseOn(protection),
    save: (pause: boolean) => saveSettings({ protection: { ...protection, pause } }),
  }
}

export function PauseSetting({ on, locked, onChange }: { on: boolean; locked: boolean; onChange: (on: boolean) => void }) {
  const title = '10-second pause'
  const sub = locked ? 'Strict Mode is locked, so this stays as it is' : on ? 'Before you turn off or change a profile that’s on' : 'Off: changes happen right away'
  return (
    <section className="col" aria-labelledby="pause-h">
      <div className="sec-head"><h2 id="pause-h">Before changes</h2></div>
      <div className="lgroup">
        <div className="lrow two">
          <button type="button" className="lrow-main" disabled={locked} aria-hidden tabIndex={-1} onClick={() => onChange(!on)}>
            <span className="lrow-lead box"><Icon name="hourglass" /></span>
            <span className="lrow-text"><span className="lrow-title">{title}</span><span className="lrow-sub">{sub}</span></span>
          </button>
          <span className="lrow-trail"><Switch on={on} label={title} disabled={locked} onChange={onChange} /></span>
        </div>
      </div>
    </section>
  )
}
