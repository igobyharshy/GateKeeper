// Prototypes for the phone's own Strict Mode (native on Android): the five unlock-method sheets,
// the unlock-length sheet, the "unlock for a while or turn off" choice and the cooldown screen.
// Every length (cooldown, timer, unlock length) is set freely, in hours and minutes:
// − [hours] : [minutes] +. Hold a button to run; tap a box to type it.
// Two directions to choose from, everything else equal:
//   A · Sentence: one live sentence says what will happen. The PIN has its own keypad in the sheet.
//       The cooldown is a big countdown over a thin line.
//   B · Steps: a three-step strip shows what happens. The PIN is digit boxes on the phone's
//       keyboard. The cooldown screen walks through the same three steps.
// Fake data only; nothing is saved.
import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { Icon, type IconName } from '../../ui/Icon'
import { Btn, Dialog, ListGroup, ListRow, SectionHeader, TopBar, cx } from '../../ui/kit'
import { PartnerPick } from '../../blocking/PartnerPick'
import './unlock-proto.css'

type Variant = 'a' | 'b'
type Method = 'cooldown' | 'timer' | 'pin' | 'charger' | 'partner'
type Sheet = Method | 'length' | 'unlock' | 'enter-pin' | null

const PARTNERS = [{ id: 'p1', name: 'Sam' }, { id: 'p2', name: 'Jordan' }, { id: 'p3', name: 'Riley' }]
const DAY = 24 * 60
const MAX = { cooldown: DAY, timer: 7 * DAY, length: DAY }
const ROWS: { m: Method; title: string; line: string; icon: IconName }[] = [
  { m: 'cooldown', title: 'Cooldown', line: 'Wait before it unlocks', icon: 'hourglass' },
  { m: 'timer', title: 'Timer', line: 'Locked until a set time', icon: 'timer' },
  { m: 'pin', title: 'PIN', line: 'Someone else keeps the PIN', icon: 'dialpad' },
  { m: 'charger', title: 'Charger', line: 'Unlocks only while charging', icon: 'charging' },
  { m: 'partner', title: 'A partner', line: 'You ask, a partner allows it', icon: 'group' },
]

const parts = (m: number) => [Math.floor(m / 60), m % 60] as const
/** "2 h 35 min", "2 h", "35 min" */
const dur = (m: number) => { const [h, mm] = parts(m); return [h && `${h} h`, mm && `${mm} min`].filter(Boolean).join(' ') }
/** "2 hours 35 minutes", "1 hour", "35 minutes" */
const durLong = (m: number) => { const [h, mm] = parts(m); return [h && `${h} hour${h === 1 ? '' : 's'}`, mm && `${mm} minute${mm === 1 ? '' : 's'}`].filter(Boolean).join(' ') }
const clock = (t: number) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
const when = (t: number) => {
  const d = new Date(t), now = new Date()
  const day = d.toDateString() === now.toDateString() ? '' : `${d.toLocaleDateString([], { weekday: 'short' })} `
  return `${day}${clock(t)}`
}
const pad = (n: number) => String(n).padStart(2, '0')
const mmss = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600)
  return h ? `${h}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}` : `${Math.floor(s / 60)}:${pad(s % 60)}`
}

// ---- Hours and minutes (both) -------------------------------------------------------------------

/** Press to step once; hold to keep stepping, faster after a moment. Stops at a limit or on release. */
function useHold(step: (d: number) => boolean) {
  const timer = useRef(0)
  const stop = useRef(() => {})
  useEffect(() => () => stop.current(), [])
  return (d: number) => (e: RPointerEvent) => {
    if (e.button !== 0) return
    e.preventDefault()
    stop.current()
    if (!step(d)) return
    let n = 0
    const tick = () => { if (!step(d)) return stop.current(); n++; timer.current = window.setTimeout(tick, n > 8 ? 50 : 110) }
    const end = () => { window.clearTimeout(timer.current); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end) }
    stop.current = end
    timer.current = window.setTimeout(tick, 400)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
  }
}

/** One box of the pair: tap it to type. Arrow keys step it. */
function HmBox({ unit, n, maxN, onType, onArrow }: { unit: 'hour' | 'minute'; n: number; maxN: number; onType: (n: number) => void; onArrow: (d: number) => void }) {
  const [text, setText] = useState<string | null>(null)
  return (
    <label className="up-hm-box">
      <input className="up-hm-n" inputMode="numeric" role="spinbutton" aria-label={unit === 'hour' ? 'Hours' : 'Minutes'} aria-valuenow={n} aria-valuemin={0} aria-valuemax={maxN}
        value={text ?? (unit === 'minute' ? pad(n) : String(n))}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => { const t = e.target.value.replace(/\D/g, '').slice(0, unit === 'hour' ? 3 : 2); setText(t); if (t) onType(Number(t)) }}
        onBlur={() => setText(null)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); setText(null); onArrow(e.key === 'ArrowUp' ? 1 : -1) }
          if (e.key === 'Enter') e.currentTarget.blur()
        }} />
      <span className="up-hm-unit">{unit}s</span>
    </label>
  )
}

const STEP = 5
/** Any length: − [hours] : [minutes] +. The buttons move 5 minutes at a time (hold to run); tap a box
 *  to type an exact number. At least a minute. */
function HoursMinutes({ value, max, label, onChange }: { value: number; max: number; label: string; onChange: (v: number) => void }) {
  const latest = useRef(value)
  latest.current = value
  const set = (v: number) => {
    const next = Math.min(max, Math.max(1, v))
    if (next === latest.current) return false
    latest.current = next
    onChange(next)
    return true
  }
  // − and + land on whole 5-minute marks: 18 → 20 → 25, and 18 → 15 → 10.
  const step = (d: number) => { const v = latest.current; return set(d > 0 ? Math.floor(v / STEP) * STEP + STEP : Math.ceil(v / STEP) * STEP - STEP) }
  const hold = useHold(step)
  const [h, m] = parts(value)
  return (
    <div className="up-hm" role="group" aria-label={label}>
      <button type="button" className="up-hm-btn" aria-label={`${STEP} minutes less`} disabled={value <= 1} onPointerDown={hold(-1)} onClick={(e) => { if (e.detail === 0) step(-1) }}><Icon name="remove" /></button>
      <HmBox unit="hour" n={h} maxN={Math.floor(max / 60)} onType={(n) => set(n * 60 + (latest.current % 60))} onArrow={(d) => set(latest.current + d * 60)} />
      <span className="up-hm-colon" aria-hidden>:</span>
      <HmBox unit="minute" n={m} maxN={59} onType={(n) => set(Math.floor(latest.current / 60) * 60 + Math.min(59, n))} onArrow={(d) => set(latest.current + d)} />
      <button type="button" className="up-hm-btn" aria-label={`${STEP} minutes more`} disabled={value >= max} onPointerDown={hold(1)} onClick={(e) => { if (e.detail === 0) step(1) }}><Icon name="add" /></button>
    </div>
  )
}

// ---- A · Sentence ------------------------------------------------------------------------------

/** Its own keypad: no system keyboard, no pop-up. */
function Keypad({ pin, onPin, error }: { pin: string; onPin: (p: string) => void; error?: boolean }) {
  const press = (k: string) => { if (k === 'del') onPin(pin.slice(0, -1)); else if (pin.length < 8) onPin(pin + k) }
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('del') }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  return (
    <div className="up-pin">
      <div className={cx('up-dots', error && 'err')} aria-live="polite" aria-label={`${pin.length} digits entered`}>
        {Array.from({ length: Math.max(4, Math.min(8, pin.length + 1)) }, (_, i) => <i key={i} className={cx(i < pin.length && 'on')} />)}
      </div>
      <div className="up-keys">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'].map((k, i) => k === ''
          ? <span key={i} />
          : <button key={i} type="button" className="up-key" aria-label={k === 'del' ? 'Delete' : k} disabled={k === 'del' && !pin} onClick={() => press(k)}>{k === 'del' ? <Icon name="backspace" /> : k}</button>)}
      </div>
    </div>
  )
}

// ---- B · Steps ---------------------------------------------------------------------------------

/** What happens, in three steps; the step that changes with the choice is the middle one. */
function StepStrip({ steps }: { steps: [IconName, string][] }) {
  return (
    <ol className="ub-steps">
      {steps.map(([icon, t], i) => (
        <li key={i} className={cx(i === 1 && 'mid')}>
          <span className="ub-step-ic"><Icon name={icon} /></span>
          <span className="ub-step-t">{t}</span>
        </li>
      ))}
    </ol>
  )
}

/** Digit boxes over one real input: the phone's number keyboard, and paste works. */
function DigitBoxes({ pin, onPin, error }: { pin: string; onPin: (p: string) => void; error?: boolean }) {
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => { input.current?.focus({ preventScroll: true }) }, [])
  const n = Math.max(4, Math.min(8, pin.length + 1))
  return (
    <label className={cx('ub-boxes', error && 'err')} onClick={() => input.current?.focus()}>
      <input ref={input} className="ub-boxes-input" inputMode="numeric" autoComplete="one-time-code" aria-label="PIN, 4 to 8 digits" value={pin}
        onChange={(e) => onPin(e.target.value.replace(/\D/g, '').slice(0, 8))} />
      {Array.from({ length: n }, (_, i) => <span key={i} className={cx('ub-box', i === pin.length && 'caret', i < pin.length && 'on')} aria-hidden>{i < pin.length ? '•' : ''}</span>)}
    </label>
  )
}

// ---- The page ----------------------------------------------------------------------------------

export function UnlockProto({ variant }: { variant: Variant }) {
  const [method, setMethod] = useState<Method>('cooldown')
  const [cooldown, setCooldown] = useState(15)
  const [timer, setTimer] = useState(120)
  const [length, setLength] = useState(15)
  const [partners, setPartners] = useState<string[]>([])
  const [hasPin, setHasPin] = useState(false)
  const [charging, setCharging] = useState(false)
  const [locked, setLocked] = useState(true)
  const [sheet, setSheet] = useState<Sheet>(null)
  const [wait, setWait] = useState<{ action: 'unlock' | 'off'; start: number; end: number } | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const close = () => setSheet(null)
  const use = (m: Method) => { setMethod(m); close(); setNote(`Unlock method: ${ROWS.find((r) => r.m === m)!.title}`) }
  const run = (action: 'unlock' | 'off') => {
    close()
    if (method === 'cooldown') setWait({ action, start: Date.now(), end: Date.now() + cooldown * 60_000 })
    else if (method === 'pin') setSheet('enter-pin')
    else if (method === 'charger') { if (charging) done(action); else setNote('Plug in your charger, then try again.') }
    else if (method === 'partner') setNote(`Asked ${partners.length ? PARTNERS.filter((p) => partners.includes(p.id)).map((p) => p.name).join(' and ') : 'every partner'}. It unlocks as soon as one allows it.`)
    else setNote('Locked until the timer ends. It can’t end early.')
  }
  const done = (action: 'unlock' | 'off') => { setWait(null); setLocked(false); setNote(action === 'off' ? 'Strict Mode is off' : `Unlocked for ${durLong(length)}`) }
  const cur = ROWS.find((r) => r.m === method)!
  const methodLine = method === 'cooldown' ? `Wait ${dur(cooldown)}` : method === 'timer' ? `Timer, ${dur(timer)}` : method === 'pin' ? (hasPin ? 'PIN is set' : 'Choose a PIN') : method === 'charger' ? 'While charging' : partners.length ? `Asks ${partners.length} partner${partners.length === 1 ? '' : 's'}` : 'Asks every partner'

  if (wait) return <CooldownScreen variant={variant} wait={wait} length={length} onCancel={() => { setWait(null); setNote('Cancelled. Still locked.') }} onDone={() => done(wait.action)} />

  return (
    <div className={cx('up', `up-${variant}`)}>
      <TopBar title="This phone" back={() => history.back()} />
      <p className="up-variant">Prototype {variant.toUpperCase()} · {variant === 'a' ? 'Sentence' : 'Steps'} · <a href={`/dev/blocking/unlock-${variant === 'a' ? 'b' : 'a'}`}>see {variant === 'a' ? 'B' : 'A'}</a></p>
      <section className={cx('up-status', locked && 'locked')}>
        <span className="up-status-ic"><Icon name={locked ? 'lock' : 'lockOpen'} size={28} /></span>
        <span className="col grow">
          <span className="up-status-t">{locked ? 'Strict Mode is locked' : 'Strict Mode is unlocked'}</span>
          <span className="up-status-l">{locked ? `Unlocks with: ${cur.title.toLowerCase()}` : 'Change anything now.'}</span>
        </span>
      </section>
      <SectionHeader title="Unlocking" />
      <ListGroup>
        <ListRow box lead={<Icon name={cur.icon} />} title="Unlock method" sub={`${cur.title} · ${methodLine}`} trail="chev" onClick={() => setSheet(method)} />
        <ListRow box lead={<Icon name="schedule" />} title="Unlock length" sub={`Locks again after ${durLong(length)}`} trail="chev" onClick={() => setSheet('length')} />
      </ListGroup>
      <SectionHeader title="Every method" />
      <ListGroup>
        {ROWS.map((r) => (
          <ListRow key={r.m} box lead={<Icon name={r.icon} />} title={r.title} sub={r.line} onClick={() => setSheet(r.m)}
            trail={r.m === method ? <Icon name="checkCircle" className="c-primary" /> : 'chev'} />
        ))}
      </ListGroup>
      <label className="up-demo"><input type="checkbox" checked={charging} onChange={(e) => setCharging(e.target.checked)} /> Prototype: the phone is charging</label>
      <div className="up-act">
        {locked ? <Btn icon="lockOpen" onClick={() => (method === 'timer' ? run('off') : setSheet('unlock'))}>Unlock</Btn> : <Btn icon="lock" onClick={() => { setLocked(true); setNote('Locked') }}>Lock now</Btn>}
      </div>
      {note && <div className="snackbar" role="status" onClick={() => setNote(null)}>{note}</div>}

      {sheet === 'cooldown' && (variant === 'a' ? (
        <Dialog title="Cooldown" onClose={close}>
          <HoursMinutes label="How long you wait" value={cooldown} max={MAX.cooldown} onChange={setCooldown} />
          <p className="up-say">To unlock, you wait {durLong(cooldown)} on a countdown. Leave it and you start over.</p>
          <Btn big onClick={() => use('cooldown')}>Use cooldown</Btn>
        </Dialog>
      ) : (
        <Dialog title="Cooldown" onClose={close}>
          <StepStrip steps={[['lockOpen', 'Tap Unlock'], ['hourglass', `Wait ${dur(cooldown)}`], ['check', `Open for ${dur(length)}`]]} />
          <HoursMinutes label="How long you wait" value={cooldown} max={MAX.cooldown} onChange={setCooldown} />
          <Btn big onClick={() => use('cooldown')}>Use cooldown</Btn>
        </Dialog>
      ))}

      {sheet === 'timer' && (variant === 'a' ? (
        <Dialog title="Timer" onClose={close}>
          <HoursMinutes label="How long it stays locked" value={timer} max={MAX.timer} onChange={setTimer} />
          <p className="up-say">Turn it on now and it stays locked until {when(Date.now() + timer * 60_000)}. Nothing ends it early, this included.</p>
          <Btn big onClick={() => use('timer')}>Use timer</Btn>
        </Dialog>
      ) : (
        <Dialog title="Timer" onClose={close}>
          <StepStrip steps={[['lock', 'Turn it on'], ['timer', `Locked ${dur(timer)}`], ['check', `Off at ${when(Date.now() + timer * 60_000)}`]]} />
          <HoursMinutes label="How long it stays locked" value={timer} max={MAX.timer} onChange={setTimer} />
          <p className="up-say">Nothing ends a timer early.</p>
          <Btn big onClick={() => use('timer')}>Use timer</Btn>
        </Dialog>
      ))}

      {sheet === 'pin' && <PinSet variant={variant} onClose={close} onSet={() => { setHasPin(true); use('pin') }} />}
      {sheet === 'enter-pin' && <PinEnter variant={variant} onClose={close} onOk={() => { close(); done('unlock') }} />}

      {sheet === 'charger' && (
        <Dialog title="Charger" onClose={close}>
          {variant === 'b' && <StepStrip steps={[['charging', 'Plug in'], ['lockOpen', 'Tap Unlock'], ['check', `Open for ${dur(length)}`]]} />}
          <div className={cx('up-charge', charging && 'on')}>
            <span className="up-charge-ic"><Icon name="charging" size={28} /></span>
            <span className="col"><span className="up-charge-t">{charging ? 'Charging now' : 'Not charging now'}</span>
              <span className="up-charge-l">{charging ? 'Unlocking would work right now.' : 'Unlocking waits until it’s plugged in.'}</span></span>
          </div>
          {variant === 'a' && <p className="up-say">Unlocking works only while your phone is charging. Keep the charger somewhere you’d have to walk to.</p>}
          <Btn big onClick={() => use('charger')}>Use charger</Btn>
        </Dialog>
      )}

      {sheet === 'partner' && (
        <Dialog title="A partner" onClose={close}>
          {variant === 'b' && <StepStrip steps={[['share', 'You ask'], ['group', 'They allow it'], ['check', `Open for ${dur(length)}`]]} />}
          <span className="up-label" id="up-who">Who gets the ask</span>
          <PartnerPick list={PARTNERS} chosen={partners} labelledBy="up-who" onChange={setPartners} />
          {variant === 'a' && <p className="up-say">You ask to unlock for {durLong(length)}, or to turn it off. They answer from Gatekeeper or a notification.</p>}
          <Btn big onClick={() => use('partner')}>Use a partner</Btn>
        </Dialog>
      )}

      {sheet === 'length' && (
        <Dialog title="Unlock length" onClose={close}>
          {variant === 'a' ? (
            <>
              <HoursMinutes label="How long it stays unlocked" value={length} max={MAX.length} onChange={setLength} />
              <p className="up-say">Unlock now and it locks again by itself at {when(Date.now() + length * 60_000)}.</p>
            </>
          ) : (
            <>
              <HoursMinutes label="How long it stays unlocked" value={length} max={MAX.length} onChange={setLength} />
              <p className="up-say">Then it locks again by itself. Unlock now: locked again at {when(Date.now() + length * 60_000)}.</p>
            </>
          )}
          <Btn big kind="tonal" onClick={close}>Done</Btn>
        </Dialog>
      )}

      {sheet === 'unlock' && <UnlockChoice variant={variant} method={method} cooldown={cooldown} length={length} onClose={close} onPick={run} />}
    </div>
  )
}

/** "Unlock for a while, or turn it off": first, before the method runs. */
function UnlockChoice({ variant, method, cooldown, length, onClose, onPick }: {
  variant: Variant; method: Method; cooldown: number; length: number; onClose: () => void; onPick: (a: 'unlock' | 'off') => void
}) {
  const [pick, setPick] = useState<'unlock' | 'off'>('unlock')
  const needs = method === 'cooldown' ? `a wait of ${durLong(cooldown)}` : method === 'pin' ? 'the PIN' : method === 'charger' ? 'your charger plugged in' : "a partner's OK"
  if (variant === 'a') return (
    <Dialog title="Unlock Strict Mode" onClose={onClose}>
      <p className="up-say up-say-top">Either way, it takes {needs}.</p>
      <div className="up-choices">
        <button type="button" className="up-choice" onClick={() => onPick('unlock')}>
          <span className="up-choice-ic"><Icon name="lockOpen" /></span>
          <span className="col grow"><span className="up-choice-t">Unlock for {durLong(length)}</span><span className="up-choice-l">Locks again by itself at {when(Date.now() + (method === 'cooldown' ? cooldown : 0) * 60_000 + length * 60_000)}</span></span>
          <Icon name="chevRight" className="c-faint" />
        </button>
        <button type="button" className="up-choice" onClick={() => onPick('off')}>
          <span className="up-choice-ic quiet"><Icon name="power" /></span>
          <span className="col grow"><span className="up-choice-t">Turn Strict Mode off</span><span className="up-choice-l">Stays off until you turn it on</span></span>
          <Icon name="chevRight" className="c-faint" />
        </button>
      </div>
    </Dialog>
  )
  const first: [IconName, string] = method === 'cooldown' ? ['hourglass', `Wait ${dur(cooldown)}`] : method === 'pin' ? ['dialpad', 'Enter the PIN'] : method === 'charger' ? ['charging', 'Plug in'] : ['group', 'A partner allows it']
  return (
    <Dialog title="Unlock Strict Mode" onClose={onClose}>
      <div className="ub-seg" role="radiogroup" aria-label="Unlock how">
        <button type="button" role="radio" aria-checked={pick === 'unlock'} className={cx(pick === 'unlock' && 'on')} onClick={() => setPick('unlock')}>For {dur(length)}</button>
        <button type="button" role="radio" aria-checked={pick === 'off'} className={cx(pick === 'off' && 'on')} onClick={() => setPick('off')}>Turn off</button>
      </div>
      <StepStrip steps={[first, pick === 'unlock' ? ['lockOpen', `Open for ${dur(length)}`] : ['power', 'Off'], pick === 'unlock' ? ['lock', 'Locks again'] : ['shield', 'Until you turn it on']]} />
      <Btn big icon={pick === 'unlock' ? 'lockOpen' : 'power'} onClick={() => onPick(pick)}>
        {method === 'cooldown' ? `Start the ${dur(cooldown)} wait` : method === 'pin' ? 'Enter the PIN' : method === 'charger' ? (pick === 'unlock' ? 'Unlock' : 'Turn off') : 'Ask'}
      </Btn>
    </Dialog>
  )
}

function PinSet({ variant, onClose, onSet }: { variant: Variant; onClose: () => void; onSet: () => void }) {
  const [first, setFirst] = useState<string | null>(null)
  const [pin, setPin] = useState('')
  const [error, setError] = useState(false)
  const next = () => {
    if (first == null) { setFirst(pin); setPin(''); return }
    if (pin === first) onSet()
    else { setError(true); setFirst(null); setPin('') }
  }
  const Entry = variant === 'a' ? Keypad : DigitBoxes
  return (
    <Dialog title={first == null ? 'Choose a PIN' : 'Enter it again'} onClose={onClose} view={first == null ? 'one' : 'two'} onBack={first == null ? undefined : () => { setFirst(null); setPin('') }}>
      {variant === 'b' && first == null && <StepStrip steps={[['person', 'Someone sets it'], ['key', 'They keep it'], ['dialpad', 'They type it to unlock']]} />}
      <p className="up-say up-say-top">{error ? 'They didn’t match. Choose it again.' : first == null ? 'Hand your phone to someone you trust. They choose 4 to 8 digits and keep them.' : 'The same digits again, to be sure.'}</p>
      <Entry key={first == null ? 'one' : 'two'} pin={pin} error={error} onPin={(p) => { setPin(p); setError(false) }} />
      <Btn big disabled={pin.length < 4} onClick={next}>{first == null ? 'Next' : 'Use this PIN'}</Btn>
    </Dialog>
  )
}

function PinEnter({ variant, onClose, onOk }: { variant: Variant; onClose: () => void; onOk: () => void }) {
  const [pin, setPin] = useState('')
  const [error, setError] = useState(false)
  const Entry = variant === 'a' ? Keypad : DigitBoxes
  return (
    <Dialog title="Enter the PIN" onClose={onClose}>
      <p className="up-say up-say-top">{error ? 'That’s not it. Try again.' : 'Ask the person who keeps it.'}</p>
      <Entry pin={pin} error={error} onPin={(p) => { setPin(p); setError(false) }} />
      <Btn big disabled={pin.length < 4} onClick={() => (pin.length >= 4 && pin !== '0000' ? onOk() : (setError(true), setPin('')))}>Unlock</Btn>
    </Dialog>
  )
}

/** The wait, full screen. Leaving it (Back, another app) cancels the wait, as on the phone. */
function CooldownScreen({ variant, wait, length, onCancel, onDone }: {
  variant: Variant; wait: { action: 'unlock' | 'off'; start: number; end: number }; length: number; onCancel: () => void; onDone: () => void
}) {
  const [now, setNow] = useState(Date.now())
  const [skip, setSkip] = useState(0)
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 250); return () => window.clearInterval(t) }, [])
  const left = Math.max(0, wait.end - now - skip)
  const total = wait.end - wait.start
  const ready = left === 0
  const what = wait.action === 'off' ? 'Turning Strict Mode off' : `Unlocking for ${durLong(length)}`
  const demo = <button type="button" className="up-skip" onClick={() => setSkip(wait.end - Date.now() - 3000)}>Prototype: skip to the last 3 seconds</button>
  if (variant === 'a') return (
    <div className={cx('up-wait', ready && 'ready')} role="timer" aria-live="off">
      <div className="up-wait-body">
        <span className="up-wait-what">{ready ? 'Ready' : what}</span>
        <span className={cx('up-wait-n', left >= 3_600_000 && 'long')} aria-label={ready ? 'Ready' : `${mmss(left)} left`}>{ready ? <Icon name="lockOpen" size={56} /> : mmss(left)}</span>
        <span className="up-wait-line" aria-hidden><i style={{ transform: `scaleX(${1 - left / total})` }} /></span>
        <span className="up-wait-at">{ready ? (wait.action === 'off' ? 'Tap to turn it off.' : `Open until ${when(Date.now() + length * 60_000)}.`) : `Ready at ${when(wait.end - skip)}. Stay on this screen: leaving it starts the wait over.`}</span>
      </div>
      <div className="up-wait-act">
        {ready ? <Btn big icon={wait.action === 'off' ? 'power' : 'lockOpen'} onClick={onDone}>{wait.action === 'off' ? 'Turn off' : 'Unlock'}</Btn>
          : <Btn big kind="tonal" onClick={onCancel}>Stay locked</Btn>}
        {!ready && demo}
      </div>
    </div>
  )
  const asked = clock(wait.start)
  return (
    <div className={cx('ub-wait', ready && 'ready')} role="timer" aria-live="off">
      <h1 className="ub-wait-title">{what}</h1>
      <ol className="ub-wait-steps">
        <li className="done"><span className="ub-ws-ic"><Icon name="check" /></span><span className="col"><span className="ub-ws-t">You asked</span><span className="ub-ws-l">{asked}</span></span></li>
        <li className={ready ? 'done' : 'now'}>
          <span className="ub-ws-ic">{ready ? <Icon name="check" /> : <Icon name="hourglass" />}</span>
          <span className="col grow">
            <span className="ub-ws-t">{ready ? 'Waited' : 'Waiting'}</span>
            {!ready && <span className="ub-ws-n">{mmss(left)}</span>}
            {!ready && <span className="ub-ws-bar" aria-hidden><i style={{ transform: `scaleX(${1 - left / total})` }} /></span>}
            <span className="ub-ws-l">{ready ? 'Done' : `Ready at ${when(wait.end - skip)}`}</span>
          </span>
        </li>
        <li className={ready ? 'now' : ''}>
          <span className="ub-ws-ic"><Icon name={wait.action === 'off' ? 'power' : 'lockOpen'} /></span>
          <span className="col"><span className="ub-ws-t">{wait.action === 'off' ? 'Off' : `Open for ${durLong(length)}`}</span>
            <span className="ub-ws-l">{wait.action === 'off' ? 'Until you turn it on' : 'Then it locks again by itself'}</span></span>
        </li>
      </ol>
      <p className="ub-wait-note">{ready ? '' : 'Leaving this screen starts the wait over.'}</p>
      <div className="up-wait-act">
        {ready ? <Btn big icon={wait.action === 'off' ? 'power' : 'lockOpen'} onClick={onDone}>{wait.action === 'off' ? 'Turn off' : 'Unlock'}</Btn>
          : <Btn big kind="tonal" onClick={onCancel}>Stay locked</Btn>}
        {!ready && demo}
      </div>
    </div>
  )
}

