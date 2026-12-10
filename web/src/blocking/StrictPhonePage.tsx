// Another phone's Strict Mode, seen from a browser (or from a different phone). It can't be changed
// from here, so the page says where it stands, how it unlocks and what it keeps in place, says in
// one line why only that phone can change it, and gives the next step. Never a dead end.
import { Icon } from '../ui/Icon'
import { Btn, cx } from '../ui/kit'
import { METHOD_ICONS, METHOD_NAMES, PHONE_KEEPS, type StrictWords } from './strictWords'
import type { StrictMethod } from '../../../shared/model'

const TITLES = { off: 'Strict Mode is off', locked: 'Strict Mode is locked', unlocked: 'Strict Mode is unlocked', on: 'Strict Mode is on', unknown: 'Not set up yet' }

export function StrictPhonePage({ name, words, method, seen, onComputers }: {
  name: string; words: StrictWords; method?: string; seen: string; onComputers?: () => void
}) {
  const m = method && method in METHOD_NAMES ? (method as StrictMethod) : null
  const on = words.state === 'locked' || words.state === 'unlocked'
  return (
    <div className="sx">
      <section className={cx('sx-status', words.state)}>
        <span className="sx-status-icon"><Icon name={words.icon} size={28} /></span>
        <span className="sx-status-text">
          <span className="sx-status-title">{TITLES[words.state]}</span>
          {words.line && <span className="sx-status-line">{words.line}</span>}
          <span className="sx-status-scope">{seen}</span>
        </span>
      </section>

      {on && m && (
        <section className="col" aria-labelledby="sp-how">
          <div className="sec-head"><h2 id="sp-how">How it unlocks</h2></div>
          <div className="lgroup">
            <div className="sx-fixed">
              <span className="lrow-lead box"><Icon name={METHOD_ICONS[m]} /></span>
              <span className="sx-opt-text"><span className="sx-opt-title">{METHOD_NAMES[m]}</span><span className="sx-opt-line">Set on the phone</span></span>
            </div>
          </div>
        </section>
      )}

      <section className="col" aria-labelledby="sp-keeps">
        <div className="sec-head"><h2 id="sp-keeps">{on ? 'While it’s locked' : 'When it’s on'}</h2></div>
        <ul className="sx-keeps">{PHONE_KEEPS.map((k) => <li key={k}>{k}</li>)}</ul>
      </section>

      <section className="sx-where" aria-labelledby="sp-where">
        <span className="lrow-lead box"><Icon name="phone" /></span>
        <span className="sx-opt-text">
          <span className="sx-opt-title" id="sp-where">Changed only on {name}</span>
          <span className="sx-opt-line">A phone’s Strict Mode guards the phone itself, so nobody can switch it off from a browser. To change it, open Gatekeeper on that phone and go to Blocking, then Strict Mode.</span>
        </span>
      </section>

      {onComputers && (
        <div className="sx-act">
          <Btn kind="tonal" icon="pc" onClick={onComputers}>Strict Mode for computers and browsers</Btn>
        </div>
      )}
    </div>
  )
}
