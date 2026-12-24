// A phone's Strict Mode, from a computer or another phone: it can only be made stricter from here
// (turn it on, lock it now, Quick Strict). Unlocking and turning it off happen on the phone itself,
// so a lost or borrowed computer can't loosen it. The phone picks each change up on its next sync.
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import type { Device, StrictSchedule } from '../../../shared/model'
import { supabase } from '../supabase'
import { useStore } from '../store'
import { Icon } from '../ui/Icon'
import { Btn, Chip, Dialog, Select, cx } from '../ui/kit'
import { SplitButton } from '../ui/Menu'
import { useShares } from '../share'
import { FormRow, RadioRow, RadioRows } from './DeskForm'
import { dayList } from './StrictComputers'
import { StrictHours, StrictKeeps, StrictStatus } from './StrictDesk'
import {
  METHOD_NAMES, PHONE_KEEPS, PHONE_METHODS, QUICK_CHOICES, TIMER_CHOICES, WAIT_CHOICES,
  lengthWords, phoneWords, statusLine,
} from './strictWords'

type PhoneMethod = (typeof PHONE_METHODS)[number]['m']
type Action = 'on' | 'lock' | 'quick'
interface Waiting { id: string; action: Action; minutes: number | null }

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

/** Quick Strict for a phone, on another phone's page: lock it for a set time that nothing on the phone ends early. */
function QuickStrict({ name, busy, onLock }: { name: string; busy: boolean; onLock: (m: number) => void }) {
  const [minutes, setMinutes] = useState(15)
  return (
    <div className="col gap-12">
      <div className="sx-grid" role="radiogroup" aria-label="How long">
        {[...QUICK_CHOICES, 120, 240, 480].map((m) => <Chip key={m} sel={minutes === m} onClick={() => setMinutes(m)}>{lengthWords(m)}</Chip>)}
      </div>
      <span className="sx-more-note">Locks {name} even if Strict Mode is off. Nothing on the phone ends it early.</span>
      <div className="sx-act sp-quick-act"><Btn icon="lock" kind="tonal" disabled={busy} onClick={() => onLock(minutes)}>Lock for {lengthWords(minutes)}</Btn></div>
    </div>
  )
}

/** A phone's Strict Mode on a computer (the pane beside the device list), in the same form as the computers'. */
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
  const [quick, setQuick] = useState(15)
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
  const chosen = !keepsPin || picked
  const setting: Record<PhoneMethod, ReactNode> = {
    cooldown: <Select ariaLabel="Wait before it unlocks" value={String(wait)} onChange={(v) => setWait(Number(v))} options={[...WAIT_CHOICES, 120].map((n) => ({ value: String(n), label: lengthWords(n) }))} />,
    timer: <Select ariaLabel="Locked for" value={String(timer)} onChange={(v) => setTimer(Number(v))} options={TIMER_CHOICES.map((n) => ({ value: String(n), label: lengthWords(n) }))} />,
    charger: null, partner: null,
  }
  return (
    <div className="fm">
      <StrictStatus words={words} line={statusLine(words)} about={`Only ${phone.name} can unlock it or turn it off. From here it can only get stricter.`}
        actions={<>
          {off && <Btn icon="lock" disabled={busy} onClick={() => setConfirmOn(true)}>Turn on</Btn>}
          {words.state === 'unlocked' && <Btn icon="lock" disabled={busy} onClick={() => void send('lock')}>Lock now</Btn>}
        </>}>
        {note && <p className="row gap-8 t-bs c-muted strict-wait" role="status"><Icon name="sync" size={16} />{note}</p>}
      </StrictStatus>
      {words.state !== 'unknown' && (
        <>
          <FormRow label="Lock right now">
            <div className="fm-line">
              <SplitButton kind="outlined" icon="lock" label={`Lock for ${lengthWords(quick)}`} menuLabel="Lock for another length" disabled={busy} onClick={() => void send('quick', quick)}>
                <div className="menu-label">Lock for</div>
                {[...QUICK_CHOICES, 120, 240, 480].map((m) => (
                  <button key={m} type="button" role="menuitem" className={cx('menu-item', m === quick && 'sel')} onClick={() => { setQuick(m); void send('quick', m) }}><Icon name={m === quick ? 'check' : 'lock'} />{lengthWords(m)}</button>
                ))}
              </SplitButton>
              <span className="t-bs c-muted">Nothing on the phone ends it early.</span>
            </div>
          </FormRow>
          <FormRow label="Unlock method">
            {off ? (
              <>
                <RadioRows label="Unlock method">
                  {PHONE_METHODS.map((m, i) => {
                    const blocked = m.m === 'partner' && !partners
                    return (
                      <RadioRow key={m.m} on={chosen && method === m.m} tab={!chosen && i === 0} title={m.title} line={blocked ? 'Add a partner first' : m.line} disabled={blocked}
                        onPick={() => { setMethod(m.m); setPicked(true) }}>{setting[m.m]}</RadioRow>
                    )
                  })}
                </RadioRows>
                <span className="t-bs c-muted">{chosen ? '' : `${phone.name} unlocks with its PIN. `}A PIN is chosen on the phone itself.</span>
              </>
            ) : <><span>{reported ? METHOD_NAMES[reported] : 'Not reported yet'}</span><span className="t-bs c-muted">Set on the phone</span></>}
          </FormRow>
          <StrictKeeps list={PHONE_KEEPS} />
          {!(off ? method === 'timer' && chosen : reported === 'timer') && (off
            ? <StrictHours sch={hours} onChange={(h) => setHours(h)} />
            : <FormRow label="Locked"><span>{s?.schedule?.on ? hoursLine(s.schedule) : 'Whenever it\u2019s on'}</span></FormRow>)}
        </>
      )}

      {confirmOn && (
        <Dialog title={`Turn on Strict Mode on ${phone.name}?`} onClose={() => setConfirmOn(false)}
          actions={<><Btn kind="text" onClick={() => setConfirmOn(false)}>Not yet</Btn><Btn icon="lock" onClick={() => void turnOn()}>Turn on</Btn></>}>
          <span className="t-bm">{how}</span>
          <span className="t-bs c-muted">{SYNC_NOTE}</span>
        </Dialog>
      )}
    </div>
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
        <QuickStrict name={phone.name} busy={busy} onLock={(m) => void send('quick', m)} />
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
