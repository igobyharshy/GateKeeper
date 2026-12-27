// Strict Mode, first on the phone's Blocking page: where it stands on each device at a glance, and
// the way into the device list. Strict Mode is per device, so the card has no "Turn on" of its own:
// you turn it on for a device on that device's page, after choosing how you unlock. Calm, never a
// warning; when nothing is on yet, one line says what it's for.
import { Icon, type IconName } from '../ui/Icon'
import { cx } from '../ui/kit'
import type { StrictWords } from './strictWords'

export interface StrictDevice {
  /** "This phone", "This computer", or the device's own name. */
  name: string
  kind: 'phone' | 'pc'
  words: StrictWords
}

/** At most this many device lines; the rest are counted. */
const LINES = 3

export function StrictCard({ devices, onOpen }: { devices: StrictDevice[]; onOpen: () => void }) {
  const anyOn = devices.some((d) => d.words.state === 'locked' || d.words.state === 'unlocked' || d.words.state === 'on')
  const anyLocked = devices.some((d) => d.words.state === 'locked')
  const shown = devices.slice(0, LINES)
  const more = devices.length - shown.length
  const icon: IconName = anyLocked ? 'lock' : anyOn ? 'lockOpen' : 'shield'
  return (
    <section className={cx('strict-card3', anyOn && 'on')} aria-label="Strict Mode">
      <button type="button" className="sc3" onClick={onOpen}>
        <span className="sc3-head">
          <span className="sc3-icon"><Icon name={icon} /></span>
          <span className="sc3-title">Strict Mode</span>
          <Icon name="chevRight" className="sc3-chev" />
        </span>
        {!anyOn && <span className="sc3-line">Keeps your blocks in place when it counts. You choose how to unlock.</span>}
        <span className="sc3-devs">
          {shown.map((d) => (
            <span key={`${d.kind}:${d.name}`} className={cx('sc3-dev', d.words.state)}>
              <Icon name={d.kind} size={20} className="sc3-kind" />
              <span className="sc3-name">{d.name}</span>
              <span className="sc3-state">{d.words.state !== 'off' && d.words.state !== 'unknown' && <Icon name={d.words.icon} size={16} />}{d.words.word}</span>
            </span>
          ))}
          {more > 0 && <span className="sc3-more">{more} more {more === 1 ? 'device' : 'devices'}</span>}
        </span>
      </button>
    </section>
  )
}
