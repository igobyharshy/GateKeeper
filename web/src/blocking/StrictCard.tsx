// Strict Mode, first on the phone's Blocking page (plan (b)): an invitation when it's off on the
// device in your hand, a quiet status when it's on. Never a warning, never a count of slips.
import { Icon } from '../ui/Icon'
import { Btn, cx } from '../ui/kit'

export interface StrictDevice {
  /** How people say it: "this phone", "your computers", a phone's own name. */
  name: string
  state: 'off' | 'on' | 'locked'
  /** The device in your hand (this phone in the app; computers and browsers in a browser). */
  here?: boolean
  /** For an "on" device: when it locks next or how long it stays unlocked ("Locks again at 10 AM"). */
  note?: string
}

export interface StrictView { tone: 'off' | 'on' | 'locked'; title: string; line: string; start: boolean }

const part = (d: StrictDevice) => (d.state === 'locked' ? `Locked on ${d.name}` : d.state === 'on' ? `On for ${d.name}` : `Off for ${d.name}`)

/** What the card says, from how each device stands. */
export function strictView(devices: StrictDevice[]): StrictView {
  const here = devices.find((d) => d.here) ?? devices[0]
  const others = devices.filter((d) => d !== here)
  if (!here) return { tone: 'off', title: 'Strict Mode', line: 'Keep your blocks in place, even on a hard day.', start: true }
  if (here.state === 'off') {
    const on = others.filter((d) => d.state !== 'off')
    return { tone: 'off', title: 'Strict Mode', line: on.length ? `Keep your blocks in place on ${here.name} too.` : 'Keep your blocks in place, even on a hard day.', start: true }
  }
  if (devices.length > 1 && devices.every((d) => d.state === 'locked')) return { tone: 'locked', title: 'Strict Mode is on', line: 'Locked on all your devices', start: false }
  const first = here.state === 'on' && here.note ? `${here.note} on ${here.name}` : part(here)
  return { tone: here.state, title: 'Strict Mode is on', line: [first, ...others.map(part)].join(' · '), start: false }
}

export function StrictCard({ view, onOpen, onStart }: { view: StrictView; onOpen: () => void; onStart: () => void }) {
  const icon = view.tone === 'locked' ? 'lock' : view.tone === 'on' ? 'lockOpen' : 'shield'
  return (
    <section className={cx('strict-card2', view.tone)} aria-label="Strict Mode">
      <button type="button" className="sc-main" onClick={onOpen}>
        <span className="sc-icon"><Icon name={icon} /></span>
        <span className="sc-text">
          <span className="sc-title">{view.title}</span>
          <span className="sc-line">{view.line}</span>
        </span>
        {!view.start && <Icon name="chevRight" className="sc-chev" />}
      </button>
      {view.start && <div className="sc-actions"><Btn icon="lock" onClick={onStart}>Turn on</Btn></div>}
    </section>
  )
}
