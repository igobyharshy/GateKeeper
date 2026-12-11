// Prototypes for the phone's own Strict Mode (native on Android): the five unlock-method sheets,
// the unlock-length sheet, the "unlock for a while or turn off" choice and the cooldown screen.
// Two directions to choose from, everything else equal:
//   A · Stops: a value is a stop on a track, said big, with one live sentence of what will happen.
//       The PIN has its own keypad in the sheet. The cooldown is a big countdown over a thin line.
//   B · Steps: a value is a tile; a three-step strip shows what happens with it. The PIN is digit
//       boxes on the phone's keyboard. The cooldown screen walks through the same three steps.
// Fake data only; nothing is saved.
import { useEffect, useRef, useState } from 'react'
import { Icon, type IconName } from '../../ui/Icon'
import { Btn, Dialog, ListGroup, ListRow, SectionHeader, TopBar, cx } from '../../ui/kit'
import { PartnerPick } from '../../blocking/PartnerPick'
import './unlock-proto.css'

type Variant = 'a' | 'b'
type Method = 'cooldown' | 'timer' | 'pin' | 'charger' | 'partner'
type Sheet = Method | 'length' | 'unlock' | 'enter-pin' | null

const PARTNERS = [{ id: 'p1', name: 'Sam' }, { id: 'p2', name: 'Jordan' }, { id: 'p3', name: 'Riley' }]
const COOLDOWNS = [1, 2, 3, 5, 10, 15, 30]
const TIMERS = [60, 120, 240, 480, 1440, 10080]
const LENGTHS = [5, 15, 30, 60]
const ROWS: { m: Method; title: string; line: string; icon: IconName }[] = [
  { m: 'cooldown', title: 'Cooldown', line: 'Wait before it unlocks', icon: 'hourglass' },
  { m: 'timer', title: 'Timer', line: 'Locked until a set time', icon: 'timer' },
  { m: 'pin', title: 'PIN', line: 'Someone else keeps the PIN', icon: 'dialpad' },
  { m: 'charger', title: 'Charger', line: 'Unlocks only while charging', icon: 'charging' },
  { m: 'partner', title: 'A partner', line: 'You ask, a partner allows it', icon: 'group' },
]

const dur = (m: number) => (m >= 10080 ? '1 week' : m >= 1440 ? `${m / 1440} day${m === 1440 ? '' : 's'}` : m >= 60 ? `${m / 60} h` : `${m} min`)
const durLong = (m: number) => (m >= 10080 ? '1 week' : m >= 1440 ? `${m / 1440} day${m === 1440 ? '' : 's'}` : m >= 60 ? `${m / 60} hour${m === 60 ? '' : 's'}` : `${m} minute${m === 1 ? '' : 's'}`)
const clock = (t: number) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
const when = (t: number) => {
  const d = new Date(t), now = new Date()
  const day = d.toDateString() === now.toDateString() ? '' : `${d.toLocaleDateString([], { weekday: 'short' })} `
  return `${day}${clock(t)}`
}
const adj = (m: number) => (m >= 10080 ? '1-week' : m >= 1440 ? `${m / 1440}-day` : m >= 60 ? `${m / 60}-hour` : `${m}-minute`)
const mmss = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }

// ---- A · Stops ---------------------------------------------------------------------------------

/** Values as stops on one line: tap a stop (or its label). Arrow keys move along it. */
function Stops({ values, value, fmt, onChange, label }: { values: number[]; value: number; fmt: (v: number) => string; onChange: (v: number) => void; label: string }) {
  const i = Math.max(0, values.indexOf(value))
  return (
    <div className="up-stops" role="radiogroup" aria-label={label} style={{ ['--n' as string]: values.length, ['--i' as string]: i }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); onChange(values[Math.min(values.length - 1, i + 1)]) }
        if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); onChange(values[Math.max(0, i - 1)]) }
      }}>
      <span className="up-track" aria-hidden><i /></span>
      {values.map((v, j) => (
        <button key={v} type="button" role="radio" aria-checked={j === i} tabIndex={j === i ? 0 : -1} className={cx('up-stop', j <= i && 'past', j === i && 'on')} onClick={() => onChange(v)}>
          <span className="up-dot" aria-hidden />
          <span className="up-stop-label">{fmt(v)}</span>
        </button>
      ))}
    </div>
  )
}

function BigValue({ value, after }: { value: string; after?: string }) {
  return <p className="up-big"><span className="up-big-n">{value}</span>{after && <span className="up-big-after">{after}</span>}</p>
}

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

function Tiles({ values, value, fmt, unit, onChange, label, cols = 4 }: { values: number[]; value: number; fmt: (v: number) => string; unit?: (v: number) => string; onChange: (v: number) => void; label: string; cols?: number }) {
  return (
    <div className="ub-tiles" role="radiogroup" aria-label={label} style={{ ['--cols' as string]: cols }}>
      {values.map((v) => (
        <button key={v} type="button" role="radio" aria-checked={v === value} className={cx('ub-tile', v === value && 'on')} onClick={() => onChange(v)}>
          <span className="ub-tile-n">{fmt(v)}</span>{unit && <span className="ub-tile-u">{unit(v)}</span>}
        </button>
      ))}
    </div>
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
  const methodLine = method === 'cooldown' ? `Wait ${cooldown} min` : method === 'timer' ? `Timer, ${dur(timer)}` : method === 'pin' ? (hasPin ? 'PIN is set' : 'Choose a PIN') : method === 'charger' ? 'While charging' : partners.length ? `Asks ${partners.length} partner${partners.length === 1 ? '' : 's'}` : 'Asks every partner'

  if (wait) return <CooldownScreen variant={variant} wait={wait} length={length} onCancel={() => { setWait(null); setNote('Cancelled. Still locked.') }} onDone={() => done(wait.action)} />

  return (
    <div className={cx('up', `up-${variant}`)}>
      <TopBar title="This phone" back={() => history.back()} />
      <p className="up-variant">Prototype {variant.toUpperCase()} · {variant === 'a' ? 'Stops' : 'Steps'} · <a href={`/dev/blocking/unlock-${variant === 'a' ? 'b' : 'a'}`}>see {variant === 'a' ? 'B' : 'A'}</a></p>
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
          <BigValue value={`${cooldown}`} after={cooldown === 1 ? 'minute' : 'minutes'} />
          <Stops label="How long you wait" values={COOLDOWNS} value={cooldown} fmt={String} onChange={setCooldown} />
          <p className="up-say">To unlock, you wait {durLong(cooldown)} on a countdown. Leave it and you start over.</p>
          <Btn big onClick={() => { setMethod('cooldown'); use('cooldown') }}>Use a {cooldown}-minute cooldown</Btn>
        </Dialog>
      ) : (
        <Dialog title="Cooldown" onClose={close}>
          <StepStrip steps={[['lockOpen', 'Tap Unlock'], ['hourglass', `Wait ${cooldown} min`], ['check', `Open for ${dur(length)}`]]} />
          <Tiles label="How long you wait" values={COOLDOWNS} value={cooldown} fmt={String} unit={() => 'min'} onChange={setCooldown} />
          <Btn big onClick={() => use('cooldown')}>Use cooldown</Btn>
        </Dialog>
      ))}

      {sheet === 'timer' && (variant === 'a' ? (
        <Dialog title="Timer" onClose={close}>
          <BigValue value={dur(timer)} after={timer < 1440 ? `until ${clock(Date.now() + timer * 60_000)}` : `until ${when(Date.now() + timer * 60_000)}`} />
          <Stops label="How long it stays locked" values={TIMERS} value={timer} fmt={(v) => (v >= 10080 ? '1 wk' : v >= 1440 ? '1 d' : `${v / 60} h`)} onChange={setTimer} />
          <p className="up-say">Once on, Strict Mode stays locked for {durLong(timer)}. Nothing ends it early, this included.</p>
          <Btn big onClick={() => use('timer')}>Use a {adj(timer)} timer</Btn>
        </Dialog>
      ) : (
        <Dialog title="Timer" onClose={close}>
          <StepStrip steps={[['lock', 'Turn it on'], ['timer', `Locked ${dur(timer)}`], ['check', `Off at ${when(Date.now() + timer * 60_000)}`]]} />
          <Tiles label="How long it stays locked" values={TIMERS} value={timer} cols={3} fmt={(v) => (v >= 10080 ? '1' : v >= 1440 ? '1' : `${v / 60}`)} unit={(v) => (v >= 10080 ? 'week' : v >= 1440 ? 'day' : v === 60 ? 'hour' : 'hours')} onChange={setTimer} />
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
          {variant === 'a' && <p className="up-say">You ask to unlock for 15 or 30 minutes, or to turn it off. They answer from Gatekeeper or a notification.</p>}
          <Btn big onClick={() => use('partner')}>Use a partner</Btn>
        </Dialog>
      )}

      {sheet === 'length' && (
        <Dialog title="Unlock length" onClose={close}>
          {variant === 'a' ? (
            <>
              <BigValue value={`${length}`} after="minutes" />
              <Stops label="How long it stays unlocked" values={LENGTHS} value={length} fmt={String} onChange={setLength} />
              <p className="up-say">Unlock now and it locks again by itself at {clock(Date.now() + length * 60_000)}.</p>
            </>
          ) : (
            <>
              <Tiles label="How long it stays unlocked" values={LENGTHS} value={length} fmt={String} unit={() => 'min'} onChange={setLength} />
              <p className="up-say">Then it locks again by itself. Unlock now: locked again at {clock(Date.now() + length * 60_000)}.</p>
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
  const needs = method === 'cooldown' ? `a ${cooldown}-minute wait` : method === 'pin' ? 'the PIN' : method === 'charger' ? 'your charger plugged in' : "a partner's OK"
  if (variant === 'a') return (
    <Dialog title="Unlock Strict Mode" onClose={onClose}>
      <p className="up-say up-say-top">Either way, it takes {needs}.</p>
      <div className="up-choices">
        <button type="button" className="up-choice" onClick={() => onPick('unlock')}>
          <span className="up-choice-ic"><Icon name="lockOpen" /></span>
          <span className="col grow"><span className="up-choice-t">Unlock for {durLong(length)}</span><span className="up-choice-l">Locks again by itself at {clock(Date.now() + (method === 'cooldown' ? cooldown : 0) * 60_000 + length * 60_000)}</span></span>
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
  const first: [IconName, string] = method === 'cooldown' ? ['hourglass', `Wait ${cooldown} min`] : method === 'pin' ? ['dialpad', 'Enter the PIN'] : method === 'charger' ? ['charging', 'Plug in'] : ['group', 'A partner allows it']
  return (
    <Dialog title="Unlock Strict Mode" onClose={onClose}>
      <div className="ub-seg" role="radiogroup" aria-label="Unlock how">
        <button type="button" role="radio" aria-checked={pick === 'unlock'} className={cx(pick === 'unlock' && 'on')} onClick={() => setPick('unlock')}>For {dur(length)}</button>
        <button type="button" role="radio" aria-checked={pick === 'off'} className={cx(pick === 'off' && 'on')} onClick={() => setPick('off')}>Turn off</button>
      </div>
      <StepStrip steps={[first, pick === 'unlock' ? ['lockOpen', `Open for ${dur(length)}`] : ['power', 'Off'], pick === 'unlock' ? ['lock', 'Locks again'] : ['shield', 'Until you turn it on']]} />
      <Btn big icon={pick === 'unlock' ? 'lockOpen' : 'power'} onClick={() => onPick(pick)}>
        {method === 'cooldown' ? `Start the ${cooldown}-min wait` : method === 'pin' ? 'Enter the PIN' : method === 'charger' ? (pick === 'unlock' ? 'Unlock' : 'Turn off') : 'Ask'}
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
        <span className="up-wait-n" aria-label={ready ? 'Ready' : `${mmss(left)} left`}>{ready ? <Icon name="lockOpen" size={56} /> : mmss(left)}</span>
        <span className="up-wait-line" aria-hidden><i style={{ transform: `scaleX(${1 - left / total})` }} /></span>
        <span className="up-wait-at">{ready ? (wait.action === 'off' ? 'Tap to turn it off.' : `Open until ${clock(Date.now() + length * 60_000)}.`) : `Ready at ${clock(wait.end - skip)}. Stay on this screen: leaving it starts the wait over.`}</span>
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
            <span className="ub-ws-l">{ready ? 'Done' : `Ready at ${clock(wait.end - skip)}`}</span>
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

