// Strict Mode for computers and browsers, on a phone. The page follows the decision: where it
// stands → how you unlock → when → what it keeps in place → the one action, last and full width
// (in thumb reach). Choosing how you unlock comes before turning it on. While it's locked, the
// choices fold into one line saying how to unlock: nothing greyed out without a reason.
// Presentational: strict.tsx wires it to the account (the dev pages, to fake data).
import type { StrictSettings } from '../../../shared/model'
import { Icon } from '../ui/Icon'
import { Btn, Chip, Field, Switch, cx } from '../ui/kit'
import { PartnerPick, type PartnerChoice } from './PartnerPick'
import { AFTER_UNLOCK, METHODS, METHOD_ICONS, PARTNER_LINE, PC_KEEPS, TYPING_CHOICES, WAIT_CHOICES, unlockLine, type StrictWords } from './strictWords'

type Schedule = NonNullable<StrictSettings['schedule']>
const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const hhmm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
const minsOf = (v: string) => { const [h, m] = v.split(':').map(Number); return (h || 0) * 60 + (m || 0) }
const clock = (m: number) => new Date(2000, 0, 1, Math.floor(m / 60) % 24, m % 60).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
/** "weekdays", "every day", "Mon, Wed, Fri". */
function dayList(days: boolean[]): string {
  if (days.every(Boolean)) return 'every day'
  if (days.slice(0, 5).every(Boolean) && !days[5] && !days[6]) return 'weekdays'
  if (!days.slice(0, 5).some(Boolean) && days[5] && days[6]) return 'weekends'
  return DAY_NAMES.filter((_, i) => days[i]).map((d) => d.slice(0, 3)).join(', ') || 'no days'
}
function toLocalInput(ms: number) {
  const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60_000)
  return d.toISOString().slice(0, 16)
}

export interface StrictComputersProps {
  /** As saved: what the status and the action say. */
  st: StrictSettings
  /** What's being chosen (saves by itself). */
  draft: StrictSettings
  words: StrictWords
  editable: boolean
  partners: boolean
  /** Who can be asked (partner unlock); null while loading. */
  partnerList?: PartnerChoice[] | null
  pin: string
  onPin: (v: string) => void
  onSavePin: () => void
  onSet: (p: Partial<StrictSettings>, delay?: number) => void
  onTurnOn: () => void
  onTurnOff: () => void
  onUnlock: () => void
  onLockNow: () => void
}

const TITLES = { off: 'Strict Mode is off', locked: 'Strict Mode is locked', unlocked: 'Strict Mode is unlocked', on: 'Strict Mode is on', unknown: 'Strict Mode is off' }

export function StrictComputers(p: StrictComputersProps) {
  const { st, draft, words, editable } = p
  const sch: Schedule = draft.schedule ?? { on: false, days: [true, true, true, true, true, false, false], from: 9 * 60, to: 18 * 60 }
  // Locked, "how you unlock" is right below; the status says what that means instead of repeating it.
  const line = words.state === 'off' ? 'Choose how you unlock, then turn it on.' : words.state === 'locked' ? 'Your blocks stay in place.' : words.line
  const needsPin = draft.method === 'pin' && !st.hasPin && p.pin.length < 4
  const needsTime = draft.method === 'timer' && !(draft.lockedUntil && draft.lockedUntil > Date.now())
  return (
    <div className="sx">
      <section className={cx('sx-status', words.state)} aria-live="polite">
        <span className="sx-status-icon"><Icon name={words.icon} size={28} /></span>
        <span className="sx-status-text">
          <span className="sx-status-title">{TITLES[words.state]}</span>
          {line && <span className="sx-status-line">{line}</span>}
          <span className="sx-status-scope">Covers every computer and browser on your account.</span>
        </span>
      </section>

      <section className="col" aria-labelledby="sx-how">
        <div className="sec-head"><h2 id="sx-how">How you unlock</h2></div>
        {editable ? (
          <div className="lgroup" role="radiogroup" aria-labelledby="sx-how">
            {METHODS.map((m) => {
              const sel = draft.method === m.m
              const blocked = m.m === 'partner' && !p.partners && !sel
              return (
                <div key={m.m} className={cx('sx-opt-wrap', sel && 'sel')}>
                  <button type="button" role="radio" aria-checked={sel} disabled={blocked} className="sx-opt" onClick={() => p.onSet({ method: m.m })}>
                    <span className="lrow-lead box"><Icon name={m.icon} /></span>
                    <span className="sx-opt-text"><span className="sx-opt-title">{m.title}</span><span className="sx-opt-line">{blocked ? 'Add a partner first' : m.line}</span></span>
                    <Icon name={sel ? 'radioOn' : 'radioOff'} className="sx-radio" />
                  </button>
                  {sel && <MethodMore {...p} />}
                </div>
              )
            })}
          </div>
        ) : (
          <div className="lgroup">
            <div className="sx-fixed">
              <span className="lrow-lead box"><Icon name={METHOD_ICONS[st.method ?? 'cooldown']} /></span>
              <span className="sx-opt-text"><span className="sx-opt-title">{unlockLine(st)}</span><span className="sx-opt-line">You can change this after you unlock.</span></span>
            </div>
          </div>
        )}
      </section>

      {draft.method !== 'timer' && (
        <section className="col" aria-labelledby="sx-when">
          <div className="sec-head"><h2 id="sx-when">When</h2></div>
          <div className="lgroup">
            <div className="sx-when">
              <div className="sx-when-row">
                <span className="lrow-lead box"><Icon name="schedule" /></span>
                <span className="sx-opt-text">
                  <span className="sx-opt-title">Only at certain hours</span>
                  <span className="sx-opt-line">{!sch.on ? 'Off: locked whenever it’s on' : `${sch.from === sch.to ? 'All day' : `${clock(sch.from)} to ${clock(sch.to)}${sch.from > sch.to ? ', overnight' : ''}`}, ${dayList(sch.days)}`}</span>
                </span>
                {editable && <Switch on={sch.on} label="Only at certain hours" onChange={(on) => p.onSet({ schedule: { ...sch, on } })} />}
              </div>
              {sch.on && editable && (
                <div className="sx-when-more">
                  <div className="days sx-days" role="group" aria-label="Days">
                    {DAYS.map((d, i) => (
                      <button key={i} type="button" aria-label={DAY_NAMES[i]} aria-pressed={sch.days[i]} className={cx(sch.days[i] && 'on')}
                        onClick={() => p.onSet({ schedule: { ...sch, days: sch.days.map((x, j) => (j === i ? !x : x)) } })}>{d}</button>
                    ))}
                  </div>
                  <div className="sx-times">
                    <label className="sx-time">From<input className="time-input" type="time" value={hhmm(sch.from)} onChange={(e) => e.target.value && p.onSet({ schedule: { ...sch, from: minsOf(e.target.value) } }, 800)} /></label>
                    <label className="sx-time">To<input className="time-input" type="time" value={hhmm(sch.to)} onChange={(e) => e.target.value && p.onSet({ schedule: { ...sch, to: minsOf(e.target.value) } }, 800)} /></label>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      <section className="col" aria-labelledby="sx-keeps">
        <div className="sec-head"><h2 id="sx-keeps">While it’s locked</h2></div>
        <ul className="sx-keeps">{PC_KEEPS.map((k) => <li key={k}>{k}</li>)}</ul>
      </section>

      <div className="sx-act">
        {words.state === 'off' && (
          <>
            {(needsPin || needsTime) && <span className="sx-act-note">{needsPin ? 'Choose a PIN first.' : 'Pick when the timer ends first.'}</span>}
            <Btn icon="lock" disabled={needsPin || needsTime} onClick={p.onTurnOn}>Turn on Strict Mode</Btn>
          </>
        )}
        {words.state === 'locked' && st.method !== 'timer' && <Btn icon="lockOpen" onClick={p.onUnlock}>Unlock</Btn>}
        {words.state === 'unlocked' && (
          <div className="sx-act-two">
            <Btn kind="tonal" onClick={p.onTurnOff}>Turn off</Btn>
            <Btn icon="lock" onClick={p.onLockNow}>Lock now</Btn>
          </div>
        )}
        {words.state === 'on' && <Btn kind="tonal" onClick={p.onTurnOff}>Turn off</Btn>}
      </div>
    </div>
  )
}

/** The chosen method's own choices, right under it. */
function MethodMore(p: StrictComputersProps) {
  const { draft, st } = p
  switch (draft.method) {
    case 'cooldown':
      return (
        <div className="sx-more">
          <span className="sx-more-label" id="sx-wait">How long</span>
          <div className="sx-grid" role="group" aria-labelledby="sx-wait">
            {WAIT_CHOICES.map((n) => <Chip key={n} sel={(draft.cooldownMinutes ?? 15) === n} onClick={() => p.onSet({ cooldownMinutes: n })}>{n} min</Chip>)}
          </div>
          <span className="sx-more-note">{AFTER_UNLOCK}</span>
        </div>
      )
    case 'typing':
      return (
        <div className="sx-more">
          <span className="sx-more-label" id="sx-words">How many words</span>
          <div className="sx-grid two" role="group" aria-labelledby="sx-words">
            {TYPING_CHOICES.map((n) => <Chip key={n} sel={(draft.typingWords ?? 30) === n} onClick={() => p.onSet({ typingWords: n })}>{n} words</Chip>)}
          </div>
          <span className="sx-more-note">{AFTER_UNLOCK}</span>
        </div>
      )
    case 'pin':
      return (
        <div className="sx-more">
          <div className="sx-pin">
            <Field label={st.hasPin ? 'New PIN (leave empty to keep)' : 'PIN, 4 to 8 digits'} type="password" inputMode="numeric" value={p.pin}
              onChange={(v) => p.onPin(v.replace(/\D/g, '').slice(0, 8))} style={{ ['--label-bg' as string]: 'var(--surface-container)' }} />
            {st.hasPin && p.pin.length >= 4 && <Btn kind="tonal" onClick={p.onSavePin}>Change PIN</Btn>}
          </div>
          <span className="sx-more-note">{st.hasPin ? 'Give the PIN to someone you trust. ' : ''}{AFTER_UNLOCK}</span>
        </div>
      )
    case 'timer':
      return (
        <div className="sx-more">
          <label className="sx-time">Locked until
            <input className="time-input" type="datetime-local" value={draft.lockedUntil ? toLocalInput(draft.lockedUntil) : ''}
              onChange={(e) => { const t = new Date(e.target.value).getTime(); if (!isNaN(t)) p.onSet({ lockedUntil: t }, 800) }} />
          </label>
          <span className="sx-more-note">It can’t end early.</span>
        </div>
      )
    case 'partner':
      return (
        <div className="sx-more">
          {!!p.partnerList?.length && (
            <>
              <span className="sx-more-label" id="sx-who">Who gets the ask</span>
              <PartnerPick list={p.partnerList} chosen={draft.partners} labelledBy="sx-who" onChange={(ids) => p.onSet({ partners: ids })} />
            </>
          )}
          <span className="sx-more-note">{PARTNER_LINE}</span>
        </div>
      )
    default:
      return null
  }
}
