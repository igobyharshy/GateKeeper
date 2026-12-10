// Your day, Appearance and Account on a phone. Every change saves as it's made.
import { useRef, useState } from 'react'
import type { ThemeMode } from '../../../shared/model'
import { Icon, type IconName } from '../ui/Icon'
import { Confirm, ListGroup, ListRow, SectionHeader, TopBar, cx } from '../ui/kit'
import { haptic } from '../ui/haptic'
import { AutoField, SaveError } from './parts'

export interface SaveState { error?: string | null; onRetry?: () => void }

const hhmm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

/** When your day starts: late nights count toward the day before. */
export function DayPage({ dayStart, onChange, onBack, save }: { dayStart: number; onChange: (minutes: number) => void; onBack: () => void; save?: SaveState }) {
  const input = useRef<HTMLInputElement>(null)
  const open = () => { const el = input.current; if (!el) return; try { el.showPicker() } catch { el.focus() } }
  return (
    <>
      <TopBar title="Your day" back={onBack} />
      <div className="set-page">
        <SaveError {...save} />
        <ListGroup className="set-first">
          <ListRow title="Day starts at" sub="Late nights count toward the day before" onClick={open}
            trail={<input ref={input} className="time-chip" type="time" aria-label="Day starts at" value={hhmm(dayStart)}
              onChange={(e) => { if (!e.target.value) return; const [h, m] = e.target.value.split(':').map(Number); onChange((h || 0) * 60 + (m || 0)) }} />} />
        </ListGroup>
      </div>
    </>
  )
}

export interface AccentOption { id: string; label: string; light: string[]; dark: string[] }

/** Light, dark or the phone's setting, and one of the colour themes. */
export function AppearancePage({ theme, accent, accents, dark, onTheme, onAccent, onBack, save }: {
  theme: ThemeMode; accent: string; accents: AccentOption[]; dark: boolean; onTheme: (t: ThemeMode) => void; onAccent: (id: string) => void; onBack: () => void; save?: SaveState
}) {
  const modes: { v: ThemeMode; label: string; icon: IconName }[] = [
    { v: 'light', label: 'Light', icon: 'light' }, { v: 'dark', label: 'Dark', icon: 'dark' }, { v: 'system', label: 'System', icon: 'autoTheme' },
  ]
  return (
    <>
      <TopBar title="Appearance" back={onBack} />
      <div className="set-page">
        <SaveError {...save} />
        <SectionHeader title="Theme" />
        <div className="set-fields">
          <div className="theme-seg-big" role="radiogroup" aria-label="Theme">
            {modes.map((m) => (
              <button key={m.v} type="button" role="radio" aria-checked={theme === m.v} className={cx('state', theme === m.v && 'on')}
                onClick={() => { haptic('tick'); onTheme(m.v) }}><Icon name={m.icon} />{m.label}</button>
            ))}
          </div>
        </div>
        <SectionHeader title="Colour" />
        <div className="set-fields">
          <div className="accent-grid big" role="radiogroup" aria-label="Colour">
            {accents.map((a) => {
              const [pr, pc, sf] = dark ? a.dark : a.light
              const on = accent === a.id
              return (
                <button key={a.id} type="button" role="radio" aria-checked={on} className={cx('accent-sw state', on && 'on')} onClick={() => { haptic('tick'); onAccent(a.id) }}>
                  <span className="sw" style={{ background: sf, borderColor: pc }}><i style={{ background: pr }} /><b style={{ background: pc }} />{on && <Icon name="check" style={{ color: pr }} />}</span>
                  <span className="t-bs">{a.label}</span>
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </>
  )
}

/** Your name (what partners see) and signing out. */
export function AccountPage({ email, name, locked, onName, onSignOut, onBack, save }: {
  email: string; name: string; locked: boolean; onName: (name: string) => void; onSignOut: () => void; onBack: () => void; save?: SaveState
}) {
  const [asking, setAsking] = useState(false)
  return (
    <>
      <TopBar title="Account" back={onBack} />
      <div className="set-page">
        <SaveError {...save} />
        <div className="set-fields set-first-block">
          <AutoField label="Your name" value={name} placeholder="Name" help="Partners see this name" onCommit={onName} />
        </div>
        <SectionHeader title="Signed in as" />
        <ListGroup>
          <ListRow box lead={<Icon name={locked ? 'lock' : 'logout'} />} title="Sign out" disabled={locked}
            sub={locked ? 'Strict Mode is on. Unlock it to sign out.' : email} onClick={locked ? undefined : () => setAsking(true)} />
        </ListGroup>
      </div>
      {asking && (
        <Confirm title="Sign out on this phone?" body="Time on this phone stops syncing until you sign in again." confirm="Sign out"
          onConfirm={() => { haptic('confirm'); onSignOut() }} onClose={() => setAsking(false)} />
      )}
    </>
  )
}
