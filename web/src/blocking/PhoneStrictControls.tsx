// A phone's Strict Mode, from a computer or another phone: it can only be made stricter from here
// (turn it on, lock it now, Quick Strict). Unlocking and turning it off happen on the phone itself,
// so a lost or borrowed computer can't loosen it. The phone picks each change up on its next sync.
import { useCallback, useEffect, useState } from 'react'
import type { Device, StrictSchedule } from '../../../shared/model'
import { supabase } from '../supabase'
import { useStore } from '../store'
import { Icon } from '../ui/Icon'
import { Btn, Chip, Dialog, Switch, cx } from '../ui/kit'
import { TimeField } from '../ui/TimeField'
import { useShares } from '../share'
import { dayList } from './StrictComputers'
import {
  KEEPS_TITLE, METHOD_ICONS, METHOD_NAMES, PHONE_KEEPS, PHONE_METHODS, QUICK_CHOICES, STATUS_TITLES, TIMER_CHOICES, WAIT_CHOICES,
  lengthWords, phoneWords, statusLine,
} from './strictWords'

type PhoneMethod = (typeof PHONE_METHODS)[number]['m']
type Action = 'on' | 'lock' | 'quick'
interface Waiting { id: string; action: Action; minutes: number | null }

const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const clock = (m: number) => new Date(2000, 0, 1, Math.floor(m / 60) % 24, m % 60).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
const DEFAULT_HOURS: StrictSchedule = { on: false, days: [true, true, true, true, true, false, false], from: 9 * 60, to: 18 * 60 }
export const hoursLine = (s?: StrictSchedule) =>
  !s?.on ? 'Off: locked whenever it’s on' : `${s.from === s.to ? 'All day' : `${clock(s.from)} to ${clock(s.to)}${s.from > s.to ? ', overnight' : ''}`}, ${dayList(s.days)}`
const SYNC_NOTE = 'Phones pick changes up within about 10 minutes, sooner when Gatekeeper is opened.'
const waitingWord = (w: Waiting) => (w.action === 'on' ? 'Turn on' : w.action === 'lock' ? 'Lock now' : `Lock for ${lengthWords(w.minutes ?? 15)}`)

/** Sends changes to [phone] and lists the ones it hasn't picked up yet. */
export function usePhoneCommands(phone: Device) {
  const { toast } = useStore()
  const [waiting, setWaiting] = useState<Waiting[]>([])
  const [busy, setBusy] = useState(false)
  const load = useCallback(async () => {
    const { data } = await supabase.from('strict_commands').select('id,action,minutes').eq('device_id', phone.id).is('used_at', null).order('created_at')
    setWaiting((data as Waiting[] | null) ?? [])
  }, [phone.id])
  useEffect(() => {
    void load()
    const t = window.setInterval(() => void load(), 30_000)
    return () => window.clearInterval(t)
  }, [load])
  const send = async (action: Action, minutes?: number, config?: Record<string, unknown>) => {
    setBusy(true)
    const { error } = await supabase.rpc('strict_phone_send', { p_device: phone.id, p_action: action, p_minutes: minutes ?? null, p_config: config ?? null })
    setBusy(false)
    if (error) { toast(error.message); return false }
    toast(`Sent to ${phone.name}`)
    await load()
    return true
  }
  const note = waiting.length ? `Waiting for ${phone.name}: ${[...new Set(waiting.map(waitingWord))].join(', ')}. ${SYNC_NOTE}` : ''
  return { waiting, note, busy, send }
}

/** Quick Strict for a phone: lock it for a set time that nothing on the phone ends early. */
function QuickStrict({ name, busy, onLock, phone }: { name: string; busy: boolean; onLock: (m: number) => void; phone?: boolean }) {
  const [minutes, setMinutes] = useState(15)
  const lengths = [...QUICK_CHOICES, 120, 240, 480]
  const line = `Locks ${name} even if Strict Mode is off. Nothing on the phone ends it early.`
  const chips = (
    <div className={phone ? 'sx-grid' : 'row gap-8 wrap'} role="radiogroup" aria-label="How long">
      {lengths.map((m) => <Chip key={m} sel={minutes === m} onClick={() => setMinutes(m)}>{lengthWords(m)}</Chip>)}
    </div>
  )
  const lock = <Btn icon="lock" kind={phone ? 'tonal' : undefined} disabled={busy} onClick={() => onLock(minutes)}>Lock for {lengthWords(minutes)}</Btn>
  return phone ? (
    <div className="col gap-12">{chips}<span className="sx-more-note">{line}</span><div className="sx-act sp-quick-act">{lock}</div></div>
  ) : (
    <div className="col gap-8">{chips}<div className="row gap-12 wrap">{lock}<span className="t-bs c-muted grow">{line}</span></div></div>
  )
}

/** A phone's Strict Mode on a computer (the pane beside the device list), in the same cards as the computers'. */
export function PhoneStrictPane({ phone }: { phone: Device }) {
  const s = phone.meta?.strict
  const words = phoneWords(s)
  const { note, busy, send } = usePhoneCommands(phone)
  const { shares } = useShares()
  const partners = (shares ?? []).some((x) => x.status === 'active')
  const reported = s?.method && s.method in METHOD_NAMES ? (s.method as keyof typeof METHOD_NAMES) : null
  const [method, setMethod] = useState<PhoneMethod>(PHONE_METHODS.some((m) => m.m === s?.method) ? (s!.method as PhoneMethod) : 'cooldown')
  const [wait, setWait] = useState(15)
  const [timer, setTimer] = useState(120)
  const [hours, setHours] = useState<StrictSchedule>(s?.schedule ?? DEFAULT_HOURS)
  const [confirmOn, setConfirmOn] = useState(false)
  const off = words.state === 'off'
  const keepsPin = off && reported === 'pin'
  // A phone set to a PIN keeps it unless another method is picked here.
  const [picked, setPicked] = useState(false)
  const turnOn = async () => {
    setConfirmOn(false)
    const config: Record<string, unknown> = { schedule: hours }
    if (!keepsPin || picked) config.method = { type: method, ...(method === 'cooldown' ? { minutes: wait } : method === 'timer' ? { minutes: timer } : {}) }
    await send('on', undefined, config)
  }
  const how = keepsPin && !picked ? 'Unlocking will need the PIN set on the phone.'
    : method === 'cooldown' ? `Unlocking will take a wait of ${lengthWords(wait)}.`
    : method === 'timer' ? `It stays on for ${lengthWords(timer)}. A timer can’t end early.`
    : method === 'charger' ? 'Unlocking will need the phone’s charger.' : 'Unlocking will need a partner’s OK.'
  return (
    <>
      <div className={cx('set-card strict-hero', s?.on && 'on', words.state === 'locked' && 'locked')}>
        <div className="row gap-16">
          <span className="hero-icon"><Icon name={words.icon} size={28} /></span>
          <div className="col grow" aria-live="polite">
            <span className="t-tl">{STATUS_TITLES[words.state]}</span>
            <span className="t-bm">{statusLine(words)}</span>
            <span className="t-bs c-muted">For {phone.name}. Only {phone.name} can unlock it or turn it off; from here it can only get stricter.</span>
          </div>
          <div className="col gap-4 strict-act">
            {off && <Btn icon="lock" disabled={busy} onClick={() => setConfirmOn(true)}>Turn on</Btn>}
            {words.state === 'unlocked' && <Btn icon="lock" disabled={busy} onClick={() => void send('lock')}>Lock now</Btn>}
          </div>
        </div>
        {note && <p className="row gap-8 t-bs c-muted strict-wait" role="status"><Icon name="sync" size={16} />{note}</p>}
        <div className="col gap-4">
          <span className="t-ls c-muted">{KEEPS_TITLE}</span>
          <ul className="strict-list">{PHONE_KEEPS.map((l) => <li key={l} className="t-bm"><Icon name="close" size={18} />{l}</li>)}</ul>
        </div>
      </div>

      {words.state !== 'unknown' && (
        <div className="set-card">
          <h3 className="t-tm">Unlock method</h3>
          {off ? (
            <>
              <div className="rows flat" role="radiogroup" aria-label="Unlock method">
                {PHONE_METHODS.map((m) => {
                  const sel = (!keepsPin || picked) && method === m.m
                  const blocked = m.m === 'partner' && !partners
                  return (
                    <button key={m.m} type="button" role="radio" aria-checked={sel} disabled={blocked} className={cx('r click', sel && 'sel')} onClick={() => { setMethod(m.m); setPicked(true) }}>
                      <Icon name={m.icon} className="c-muted" />
                      <span className="text"><span className="t-bl">{m.title}</span><span className="t-bs c-muted">{blocked ? 'Add a partner first' : m.line}</span></span>
                      {sel && <Icon name="checkCircle" className="c-primary" />}
                    </button>
                  )
                })}
              </div>
              {method === 'cooldown' && (!keepsPin || picked) && (
                <div className="col gap-8"><span className="t-ls c-muted">Wait before it unlocks</span>
                  <div className="row gap-8 wrap">{[...WAIT_CHOICES, 120].map((n) => <Chip key={n} sel={wait === n} onClick={() => setWait(n)}>{lengthWords(n)}</Chip>)}</div>
                </div>
              )}
              {method === 'timer' && (!keepsPin || picked) && (
                <div className="col gap-8"><span className="t-ls c-muted">Locked for</span>
                  <div className="row gap-8 wrap">{TIMER_CHOICES.map((n) => <Chip key={n} sel={timer === n} onClick={() => setTimer(n)}>{lengthWords(n)}</Chip>)}</div>
                </div>
              )}
              <span className="t-bs c-muted">{keepsPin && !picked ? `${phone.name} unlocks with its PIN. ` : ''}A PIN is chosen on the phone itself.</span>
            </>
          ) : (
            <div className="row gap-12 strict-fixed">
              <Icon name={reported ? METHOD_ICONS[reported] : 'shield'} className="c-muted" />
              <span className="col"><span className="t-bl">{reported ? METHOD_NAMES[reported] : 'Not reported yet'}</span><span className="t-bs c-muted">Set on the phone</span></span>
            </div>
          )}
        </div>
      )}

      {words.state !== 'unknown' && !(off ? method === 'timer' && (!keepsPin || picked) : reported === 'timer') && (
        <div className="set-card">
          <div className="row gap-12">
            <div className="col grow"><h3 className="t-tm">Only at certain hours</h3>
              <span className="t-bs c-muted">{off ? 'Locked during these hours, free outside them' : hoursLine(s?.schedule)}</span></div>
            {off && <Switch on={hours.on} label="Only at certain hours" onChange={(on) => setHours({ ...hours, on })} />}
          </div>
          {off && hours.on && (
            <>
              <div className="days">{DAYS.map((d, i) => <button key={i} type="button" aria-label={DAY_NAMES[i]} aria-pressed={hours.days[i]} className={cx(hours.days[i] && 'on')}
                onClick={() => { const days = hours.days.map((x, j) => (j === i ? !x : x)); if (days.some(Boolean)) setHours({ ...hours, days }) }}>{d}</button>)}</div>
              <div className="row gap-12 wrap">
                <span className="col gap-4 t-bs c-muted">From<TimeField label="From" value={hours.from} onChange={(from) => setHours({ ...hours, from })} /></span>
                <span className="col gap-4 t-bs c-muted">To<TimeField label="To" value={hours.to} onChange={(to) => setHours({ ...hours, to })} /></span>
              </div>
              <span className="t-bs c-muted">{hours.from === hours.to ? 'All day on the chosen days.' : `${clock(hours.from)} to ${clock(hours.to)}${hours.from > hours.to ? ', overnight' : ''}.`}</span>
            </>
          )}
        </div>
      )}

      {words.state !== 'unknown' && (
        <div className="set-card">
          <h3 className="t-tm">Quick Strict</h3>
          <QuickStrict name={phone.name} busy={busy} onLock={(m) => void send('quick', m)} />
        </div>
      )}

      {confirmOn && (
        <Dialog title={`Turn on Strict Mode on ${phone.name}?`} onClose={() => setConfirmOn(false)}
          actions={<><Btn kind="text" onClick={() => setConfirmOn(false)}>Not yet</Btn><Btn icon="lock" onClick={() => void turnOn()}>Turn on</Btn></>}>
          <span className="t-bm">{how}</span>
          <span className="t-bs c-muted">{SYNC_NOTE}</span>
        </Dialog>
      )}
    </>
  )
}

/** The same, on a phone (another phone's page): the actions only, with the phone's own method and hours. */
export function PhoneStrictActions({ phone }: { phone: Device }) {
  const words = phoneWords(phone.meta?.strict)
  const { note, busy, send } = usePhoneCommands(phone)
  if (words.state === 'unknown') return null
  return (
    <>
      <section className="col" aria-labelledby="sp-quick">
        <div className="sec-head"><h2 id="sp-quick">Quick Strict</h2></div>
        <QuickStrict name={phone.name} busy={busy} onLock={(m) => void send('quick', m)} phone />
      </section>
      {note && <p className="row gap-8 t-bs c-muted strict-wait" role="status"><Icon name="sync" size={16} />{note}</p>}
      {(words.state === 'off' || words.state === 'unlocked') && (
        <div className="sx-act">
          {words.state === 'off' && <Btn icon="lock" disabled={busy} onClick={() => void send('on')}>Turn on Strict Mode</Btn>}
          {words.state === 'unlocked' && <Btn icon="lock" disabled={busy} onClick={() => void send('lock')}>Lock now</Btn>}
        </div>
      )}
    </>
  )
}
