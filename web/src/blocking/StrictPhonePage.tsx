// Another phone's Strict Mode, seen from a browser (or from a different phone). From here it can only
// get stricter (turn on, lock now, Quick Strict: [actions]); the page says where it stands, how it
// unlocks and what it stops, and that unlocking happens on that phone. Never a dead end.
import type { ReactNode } from 'react'
import { Icon } from '../ui/Icon'
import { Btn, cx } from '../ui/kit'
import { KEEPS_TITLE, METHOD_ICONS, METHOD_NAMES, PHONE_KEEPS, STATUS_TITLES, statusLine, type StrictWords } from './strictWords'

export function StrictPhonePage({ name, words, method, seen, onComputers, actions }: {
  name: string; words: StrictWords; method?: string; seen: string; onComputers?: () => void; actions?: ReactNode
}) {
  const m = method && method in METHOD_NAMES ? (method as keyof typeof METHOD_NAMES) : null
  const on = words.state === 'locked' || words.state === 'unlocked' || words.state === 'on'
  return (
    <div className="sx">
      <section className={cx('sx-status', words.state)}>
        <span className="sx-status-icon"><Icon name={words.icon} size={28} /></span>
        <span className="sx-status-text">
          <span className="sx-status-title">{STATUS_TITLES[words.state]}</span>
          <span className="sx-status-line">{statusLine(words)}</span>
          <span className="sx-status-scope">{seen}</span>
        </span>
      </section>

      {on && m && (
        <section className="col" aria-labelledby="sp-how">
          <div className="sec-head"><h2 id="sp-how">Unlock method</h2></div>
          <div className="lgroup">
            <div className="sx-fixed">
              <span className="lrow-lead box"><Icon name={METHOD_ICONS[m]} /></span>
              <span className="sx-opt-text"><span className="sx-opt-title">{METHOD_NAMES[m]}</span><span className="sx-opt-line">Set on the phone</span></span>
            </div>
          </div>
        </section>
      )}

      <section className="col" aria-labelledby="sp-keeps">
        <div className="sec-head"><h2 id="sp-keeps">{KEEPS_TITLE}</h2></div>
        <ul className="sx-keeps">{PHONE_KEEPS.map((k) => <li key={k}>{k}</li>)}</ul>
      </section>

      <section className="sx-where" aria-labelledby="sp-where">
        <span className="lrow-lead box"><Icon name="phone" /></span>
        <span className="sx-opt-text">
          <span className="sx-opt-title" id="sp-where">Unlocked only on {name}</span>
          <span className="sx-opt-line">From here it can only get stricter. To unlock it, turn it off or change how it unlocks, open Gatekeeper on {name} and go to Blocking, then Strict Mode.</span>
        </span>
      </section>

      {actions}

      {onComputers && (
        <div className="sx-act">
          <Btn kind="tonal" icon="pc" onClick={onComputers}>Strict Mode for computers and browsers</Btn>
        </div>
      )}
    </div>
  )
}
