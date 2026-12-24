// Strict Mode for computers and browsers: the banner on protected pages, the unlock flow, and its settings.
// The database enforces it (strict_* functions and guards), so this UI only explains and asks.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { DEFAULT_STRICT, strictLine, strictLocked, type Device, type StrictMethod, type StrictSettings } from '../../shared/model'
import { useStore } from './store'
import { supabase } from './supabase'
import { Icon, type IconName } from './ui/Icon'
import { Btn, Dialog, Field, Pane, Select, Skeleton, TopBar, cx, lastCount, rememberCount, tabKeys, useBack, useNarrow } from './ui/kit'
import { inPhoneApp, openPhone, usePhoneInfo } from './phone'
import { LOCK_WHY, lockedBy, otherLockLine, otherLockedPhones, type LockedBy } from './strictLock'
import { AskStep } from './asks'
import { AFTER_UNLOCK, METHODS, PARTNER_LINE, PC_KEEPS, TYPING_CHOICES, WAIT_CHOICES, confirmLine, pcWords, phoneWords, quickOn, statusLine, unlockLine, STRICT_INTRO } from './blocking/strictWords'
import { PhoneStrictActions, PhoneStrictPane } from './blocking/PhoneStrictControls'
import { StrictComputers, dayList } from './blocking/StrictComputers'
import { FormRow, RadioRow, RadioRows } from './blocking/DeskForm'
import { StrictHours, StrictKeeps, StrictStatus } from './blocking/StrictDesk'
import { PartnerPick, useStrictPartners } from './blocking/PartnerPick'
import { StrictPhonePage } from './blocking/StrictPhonePage'
import { StrictDeviceList, type StrictListRow } from './blocking/StrictDeviceList'
import { QuickLengths, QuickStrictRow, useQuickLock } from './blocking/QuickStrict'
import { MoreMenu } from './ui/Menu'
import { choosable } from './blocking/ProfileDevices'
import { deviceIcon, shortDevice } from './report/parts'
import { useShares } from './share'

export function clock12(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24
  const m = minutes % 60
  return new Date(2000, 0, 1, h, m).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}


/** Current Strict Mode, re-checked every 15 s so "Unlocked · 3 min left" stays true. */
export function useStrict() {
  const { settings, patchSettings, reload } = useStore()
  const [, tick] = useState(0)
  useEffect(() => {
    const t = window.setInterval(() => tick((x) => x + 1), 15_000)
    return () => window.clearInterval(t)
  }, [])
  const st: StrictSettings = { ...DEFAULT_STRICT, ...(settings?.strict ?? {}) }
  const locked = strictLocked(st)
  const apply = useCallback((s: StrictSettings) => patchSettings({ strict: s }), [patchSettings])
  return { st, locked, line: strictLine(st), apply, reload }
}

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args ?? {})
  if (error) throw new Error(error.message)
  return data as T
}

/**
 * Is Strict Mode locked on the device I'm using right now? Every control that loosens protection asks this
 * (never useStrict().locked, which only knows the computers' lock). In the phone app: this phone's own lock
 * (from the app, refreshed every 15 s, when the app comes to the front and after an unlock) or the
 * computers' (the database refuses those writes anyway). On a computer or in a browser: the computers' lock.
 */
export function useLock() {
  const { locked: account } = useStrict()
  const info = usePhoneInfo()
  const by: LockedBy = lockedBy({ account, inPhoneApp: inPhoneApp(), phone: info?.strict })
  return { locked: by !== null, by, why: LOCK_WHY }
}

/** Shown on pages Strict Mode protects. [lockedLine] says what's allowed here while locked (default: adding, not removing). */
export function StrictBanner({ lockedLine = 'You can add, not remove.' }: { lockedLine?: string } = {}) {
  const { st, locked, line, apply } = useStrict()
  const { by } = useLock()
  const [open, setOpen] = useState(false)
  const nav = useNavigate()
  const temp = !locked && (st.unlockedUntil ?? 0) > Date.now()
  // This phone's own lock: it is unlocked on the phone's Strict Mode screen.
  if (by === 'phone') {
    return (
      <div className="lock-banner locked">
        <Icon name="lock" />
        <div className="col grow">
          <span className="t-tm">Strict Mode is on</span>
          <span className="t-bs c-muted">{lockedLine}</span>
        </div>
        <Btn icon="lockOpen" onClick={() => openPhone('/phone/strict')}>Unlock</Btn>
      </div>
    )
  }
  // Only when it changes what you can do here: locked, or unlocked for a few minutes.
  if (!locked && !temp) return null
  return (
    <>
      <div className={cx('lock-banner', locked && 'locked')}>
        <Icon name={locked ? 'lock' : 'lockOpen'} />
        <div className="col grow">
          <span className="t-tm">{locked ? 'Strict Mode is on' : line}</span>
          <span className="t-bs c-muted">{locked ? lockedLine : 'Changes are allowed until it locks again.'}</span>
        </div>
        {locked && st.method !== 'timer' && !quickOn(st) && <Btn icon="lockOpen" onClick={() => setOpen(true)}>Unlock</Btn>}
        {locked && (st.method === 'timer' || quickOn(st)) && <Btn kind="text" onClick={() => nav(STRICT_PATH)}>Details</Btn>}
        {temp && <Btn kind="text" onClick={async () => { await rpc('strict_lock_now'); apply({ ...st, unlockedUntil: undefined }) }}>Lock now</Btn>}
      </div>
      {open && <UnlockFlow st={st} onClose={() => setOpen(false)} onDone={(s) => { apply(s); setOpen(false) }} />}
    </>
  )
}

/**
 * One calm line when you edit on a device that is free while another phone is locked: the edit is allowed,
 * and that phone keeps every block it has until it is unlocked there. Nothing when this device is locked too.
 */
export function OtherLockNote() {
  const { devices } = useStore()
  const { locked } = useLock()
  const info = usePhoneInfo()
  if (locked) return null
  const line = otherLockLine(otherLockedPhones(devices, inPhoneApp() ? info?.deviceId : null), devices.filter((d) => d.kind === 'android'))
  return line ? <p className="row gap-8 t-bs c-muted other-lock" role="note"><Icon name="lock" size={16} />{line}</p> : null
}

export const STRICT_PATH = '/blocking/strict'

/**
 * Unlocking: pass the method first (wait, PIN or typing), then choose what to do with it:
 * unlock for 15 or 30 minutes, or turn Strict Mode off. Nothing is decided before the wait.
 */
export function UnlockFlow({ st, onClose, onDone }: { st: StrictSettings; onClose: () => void; onDone: (s: StrictSettings) => void }) {
  const { reload } = useStore()
  const [passed, setPassed] = useState(false)
  const cancel = useCallback(() => { rpc('strict_cancel_unlock').catch(() => {}); onClose() }, [onClose])
  const verify = async (pin?: string) => {
    await rpc('strict_unlock_verify', pin != null ? { p_pin: pin } : {})
    setPassed(true)
  }
  // A partner decides (Build 35): ask, then it unlocks when they allow it.
  if (st.method === 'partner') return <AskStep target="computers" onClose={onClose} onDone={async () => { await reload(); onClose() }} />
  if (passed) return <ChooseStep onDone={onDone} onClose={cancel} />
  const title = 'Unlock Strict Mode'
  if (st.method === 'pin') return <PinStep title={title} onPass={verify} onClose={cancel} />
  if (st.method === 'typing') return <TypingStep title={title} count={st.typingWords ?? 30} onPass={verify} onClose={cancel} />
  return <CooldownStep title={title} minutes={st.cooldownMinutes ?? 15} onPass={verify} onClose={cancel} />
}

const UNLOCK_CHOICES = [15, 30]

/** After the wait: how long to unlock, or off for good. */
function ChooseStep({ onDone, onClose }: { onDone: (s: StrictSettings) => void; onClose: () => void }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const choose = async (choice: 'unlock' | 'off', minutes?: number) => {
    setBusy(true)
    try {
      onDone(await rpc<StrictSettings>('strict_unlock_choose', { p_choice: choice, ...(minutes ? { p_minutes: minutes } : {}) }))
    } catch (e: any) {
      setErr(String(e.message ?? e))
      setBusy(false)
    }
  }
  const narrow = useNarrow()
  // A computer: three choices as rows, the first one ready for Enter.
  if (!narrow) return (
    <Dialog title="How long do you want it unlocked?" onClose={onClose} width={400} actions={<Btn kind="text" onClick={onClose}>Keep it locked</Btn>}>
      <div className="choose-rows">
        {UNLOCK_CHOICES.map((m, i) => (
          <button key={m} type="button" className="state" autoFocus={i === 0} disabled={busy} onClick={() => void choose('unlock', m)}><Icon name="lockOpen" /><span className="t-bl">{m} minutes</span><span className="c-muted">Then it locks again by itself</span></button>
        ))}
        <button type="button" className="state" disabled={busy} onClick={() => void choose('off')}><Icon name="shield" /><span className="t-bl">Turn it off</span><span className="c-muted">Until you turn it on again</span></button>
      </div>
      {err && <span className="t-bs c-error">{err}</span>}
    </Dialog>
  )
  return (
    <Dialog title="How long do you want it unlocked?" onClose={onClose} actions={<Btn kind="text" onClick={onClose}>Keep it locked</Btn>}>
      <span className="t-bm c-muted">Then it locks again by itself.</span>
      <div className="unlock-choices">
        {UNLOCK_CHOICES.map((m) => (
          <button key={m} type="button" className="state" disabled={busy} onClick={() => choose('unlock', m)}>
            <span className="n">{m}</span><span className="t-ls">minutes</span>
          </button>
        ))}
      </div>
      <div className="rows flat">
        <button type="button" className="r click" disabled={busy} onClick={() => choose('off')}>
          <Icon name="lockOpen" className="c-muted" />
          <span className="text"><span className="t-bl">Turn Strict Mode off</span><span className="t-bs c-muted">Stays off until you turn it on again</span></span>
          <Icon name="chevRight" className="c-faint" />
        </button>
      </div>
      {err && <span className="t-bs c-error">{err}</span>}
    </Dialog>
  )
}

function CooldownStep({ title, minutes, onPass, onClose }: { title: string; minutes: number; onPass: () => Promise<void>; onClose: () => void }) {
  const [readyAt, setReadyAt] = useState<number | null>(null)
  const [now, setNow] = useState(Date.now())
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => {
    rpc<number>('strict_begin_unlock', { p_action: 'unlock' }).then((r) => setReadyAt(Number(r)), (e) => setErr(String(e.message ?? e)))
  }, [])
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 250)
    // Leaving the page cancels, like the phone's cooldown.
    const hide = () => document.visibilityState === 'hidden' && onClose()
    document.addEventListener('visibilitychange', hide)
    return () => { window.clearInterval(t); document.removeEventListener('visibilitychange', hide) }
  }, [onClose])
  const total = minutes * 60_000
  const left = readyAt ? Math.max(0, readyAt - now) : total
  const [finishing, setFinishing] = useState(false)
  useEffect(() => {
    if (readyAt && left === 0 && !finishing) {
      setFinishing(true)
      // The server's clock decides; retry a moment later if this one runs a little fast.
      const go = (n: number) => onPass().catch((e) => n > 0 ? window.setTimeout(() => go(n - 1), 1500) : setErr(String(e.message ?? e)))
      go(5)
    }
  }, [readyAt, left, finishing, onPass])
  const pct = 1 - left / total
  const s = Math.ceil(left / 1000)
  const R = 92
  const C = 2 * Math.PI * R
  const narrow = useNarrow()
  // A computer: the clock and a bar, in a dialog the size of what it says.
  if (!narrow) return (
    <Dialog title={title} onClose={onClose} width={400} actions={<Btn kind="outlined" onClick={onClose}>Cancel</Btn>}>
      <div className="wait-now">
        <span className="wait-clock t-num" role="timer">{Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}</span>
        <span className="c-muted">left of {minutes} min</span>
        <span className="wait-bar" aria-hidden><i style={{ transform: `scaleX(${pct})` }} /></span>
      </div>
      <span className="t-bm">Then you choose how long to unlock, or turn it off.</span>
      <span className="t-bm c-muted">Stay on this page. Leaving it cancels.</span>
      {err && <span className="t-bs c-error">{err}</span>}
    </Dialog>
  )
  return (
    <Dialog title={title} onClose={onClose} actions={<Btn kind="outlined" onClick={onClose}>Cancel</Btn>}>
      <div className="col gap-16" style={{ alignItems: 'center' }}>
        <svg width="220" height="220" viewBox="0 0 220 220" role="img" aria-label="Wait">
          <circle cx="110" cy="110" r={R} fill="none" stroke="var(--secondary-container)" strokeWidth="16" />
          <circle style={{ transform: 'rotate(-90deg)', transformOrigin: 'center' }} cx="110" cy="110" r={R} fill="none" stroke="var(--primary)" strokeWidth="16" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - pct)} />
          <text x="110" y="114" textAnchor="middle" fill="var(--on-surface)" style={{ font: '400 44px var(--font)' }}>{Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}</text>
          <text x="110" y="142" textAnchor="middle" fill="var(--on-surface-variant)" style={{ font: '500 14px var(--font)' }}>left</text>
        </svg>
        <span className="t-tm" style={{ textAlign: 'center' }}>Then choose how long to unlock, or turn it off</span>
        <span className="t-bm c-muted">Stay on this page. Leaving it cancels.</span>
        {err && <span className="t-bs c-error">{err}</span>}
      </div>
    </Dialog>
  )
}

function PinStep({ title, onPass, onClose }: { title: string; onPass: (pin: string) => Promise<void>; onClose: () => void }) {
  const [pin, setPin] = useState('')
  const [bad, setBad] = useState(false)
  const check = async () => {
    try {
      await rpc('strict_begin_unlock', { p_action: 'unlock' })
      await onPass(pin)
    } catch {
      setBad(true)
      setPin('')
    }
  }
  return (
    <Dialog title={title} onClose={onClose} actions={<><Btn kind="text" onClick={onClose}>Cancel</Btn><Btn disabled={pin.length < 4} onClick={check}>Next</Btn></>}>
      <Field label="PIN" type="password" inputMode="numeric" autoFocus value={pin} error={bad} onChange={(v) => { setPin(v.replace(/\D/g, '').slice(0, 8)); setBad(false) }} onKeyDown={(e) => e.key === 'Enter' && pin.length >= 4 && check()} style={{ ['--label-bg' as string]: 'var(--surface-high)' }} />
      {bad && <span className="field-help err">Wrong PIN</span>}
    </Dialog>
  )
}

const WORDS = (
  'focus river window planet quiet garden paper simple bright orange morning silver coffee lantern meadow ' +
  'pencil castle harbor velvet thunder marble rocket violet canyon blanket mirror island tunnel feather breeze ' +
  'compass shadow candle forest pocket ribbon summer winter autumn spring button cotton puzzle saddle walnut ' +
  'circle anchor bridge cactus dragon engine falcon glacier hammer jacket kettle ladder magnet needle parrot ' +
  'rabbit salmon timber vessel wander yellow zipper basket cherry dinner effort fabric gentle honest invent ' +
  'jungle kitten little market narrow object pepper rescue sudden throne useful valley wonder steady'
).split(' ')

function TypingStep({ title, count, onPass, onClose }: { title: string; count: number; onPass: () => Promise<void>; onClose: () => void }) {
  const words = useMemo(() => Array.from({ length: count }, () => WORDS[Math.floor(Math.random() * WORDS.length)]), [count])
  const target = words.join(' ')
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  useEffect(() => { rpc('strict_begin_unlock', { p_action: 'unlock' }).catch(() => {}) }, [])
  let okUpTo = 0
  while (okUpTo < text.length && text[okUpTo] === target[okUpTo]) okUpTo++
  const done = text === target
  const next = () => onPass().catch((e: any) => setError(String(e.message ?? e)))
  return (
    <Dialog title={title} onClose={onClose} width={600} actions={<><Btn kind="text" onClick={onClose}>Cancel</Btn><Btn disabled={!done} onClick={next}>Next</Btn></>}>
      <span className="t-bm c-muted">Type these words exactly. Pasting is off.</span>
      <div className="typing-target"><span className="ok">{target.slice(0, okUpTo)}</span><span>{target.slice(okUpTo)}</span></div>
      <textarea className="typing" value={text} onPaste={(e) => e.preventDefault()} onChange={(e) => setText(e.target.value)} autoFocus aria-label="Type the words" />
      {error && <span className="t-bs c-error">{error === 'Not yet' ? 'A little too fast. Try Next again in a moment.' : error}</span>}
    </Dialog>
  )
}

// Settings › Strict Mode ---------------------------------------------------------------------



/**
 * Strict Mode for computers and browsers, as an editable draft: every choice saves by itself
 * (there is no Save button to forget, and nothing to unlock with the wrong value). Shared by the
 * desktop's settings pane and the phone's page.
 */
export function useStrictDraft() {
  const { st, locked, line, apply } = useStrict()
  const { toast } = useStore()
  const [draft, setDraft] = useState<StrictSettings>(st)
  const [pin, setPin] = useState('')
  const draftRef = useRef(draft)
  const timer = useRef<number | undefined>(undefined)
  const pending = useRef(false)
  useEffect(() => { if (!pending.current) { draftRef.current = st; setDraft(st) } }, [settingsKey(st)]) // eslint-disable-line react-hooks/exhaustive-deps
  const editable = !locked
  const { shares } = useShares()
  const partners = (shares ?? []).some((x) => x.status === 'active')
  const partnerList = useStrictPartners()
  const sch = draft.schedule ?? { on: false, days: [true, true, true, true, true, false, false], from: 9 * 60, to: 18 * 60 }

  const save = async (next: StrictSettings = draftRef.current) => {
    const body: Record<string, unknown> = {
      enabled: next.enabled, method: next.method, cooldownMinutes: next.cooldownMinutes, typingWords: next.typingWords,
      unlockMinutes: next.unlockMinutes, schedule: next.schedule ?? null, lockedUntil: next.lockedUntil ?? null, partners: next.partners ?? [],
    }
    if (pin) body.pin = pin
    try {
      apply(await rpc<StrictSettings>('strict_set', { p: body }))
      setPin('')
      toast(next.enabled && !st.enabled ? 'Strict Mode is on' : !next.enabled && st.enabled ? 'Strict Mode is off' : 'Saved')
    } catch (e: any) {
      toast(String(e.message ?? e))
      draftRef.current = st
      setDraft(st)
    }
  }
  const set = (p: Partial<StrictSettings>, delay = 0) => {
    const next = { ...draftRef.current, ...p }
    draftRef.current = next
    setDraft(next)
    pending.current = true
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => { pending.current = false; void save(next) }, delay)
  }
  const lockNow = async () => { await rpc('strict_lock_now'); apply({ ...st, unlockedUntil: undefined }) }
  return { st, locked, line, apply, draft, draftRef, pin, setPin, editable, partners, partnerList, sch, save, set, lockNow }
}

/** The computers' Strict Mode on a computer: the state and its one action, then a form. The phone's decisions and
 *  words (StrictComputers.tsx), each choice with its own setting on the same row. Locked, the choices fold into
 *  how you unlock and when. */
export function StrictSection() {
  const { st, apply, draft, draftRef, pin, setPin, editable, partners, partnerList, sch, save, set, lockNow } = useStrictDraft()
  const [unlock, setUnlock] = useState(false)
  const [confirmOn, setConfirmOn] = useState(false)
  const words = pcWords(st)
  const quick = quickOn(st)
  const needsPin = draft.method === 'pin' && !st.hasPin && pin.length < 4
  const needsTime = draft.method === 'timer' && !(draft.lockedUntil && draft.lockedUntil > Date.now())
  const turnOff = () => void save({ ...draftRef.current, enabled: false })
  /** The picked method's own setting, at the end of its row. */
  const setting: Record<StrictMethod, ReactNode> = {
    cooldown: <Select ariaLabel="Wait before it unlocks" value={String(draft.cooldownMinutes ?? 15)} onChange={(v) => set({ cooldownMinutes: Number(v) })}
      options={WAIT_CHOICES.map((n) => ({ value: String(n), label: `${n} min` }))} />,
    timer: <label className="fm-line"><span className="c-muted">Until</span><input className="time-input" type="datetime-local" value={draft.lockedUntil ? toLocalInput(draft.lockedUntil) : ''}
      onChange={(e) => { const t = new Date(e.target.value).getTime(); if (!isNaN(t)) set({ lockedUntil: t }, 800) }} /></label>,
    pin: (
      <form className="fm-line" onSubmit={(e) => { e.preventDefault(); if (pin.length >= 4) void save() }}>
        <input className="time-input pin-in" type="password" inputMode="numeric" autoComplete="off" aria-label={st.hasPin ? 'New PIN' : 'PIN, 4 to 8 digits'} placeholder={st.hasPin ? 'New PIN' : '4 to 8 digits'}
          value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))} />
        <Btn kind="tonal" type="submit" disabled={pin.length < 4}>{st.hasPin ? 'Change' : 'Set PIN'}</Btn>
      </form>
    ),
    typing: <Select ariaLabel="Words to type" value={String(draft.typingWords ?? 30)} onChange={(v) => set({ typingWords: Number(v) })}
      options={TYPING_CHOICES.map((n) => ({ value: String(n), label: `${n} words` }))} />,
    partner: null,
  }
  const after = draft.method === 'partner' ? PARTNER_LINE : draft.method === 'timer' ? 'It can\u2019t end early.' : AFTER_UNLOCK
  return (
    <div className="fm">
      <StrictStatus words={words} line={statusLine(words, st)} about="Covers every computer and browser on your account. Each phone has its own."
        note={words.state === 'off' ? (needsPin ? 'Choose a PIN first' : needsTime ? 'Pick when the timer ends first' : undefined) : undefined}
        actions={<>
          {words.state === 'off' && <Btn icon="lock" disabled={needsPin || needsTime} onClick={() => setConfirmOn(true)}>Turn on</Btn>}
          {words.state === 'locked' && st.enabled && st.method !== 'timer' && !quick && <Btn icon="lockOpen" onClick={() => setUnlock(true)}>Unlock</Btn>}
          {words.state === 'unlocked' && <><Btn kind="outlined" onClick={turnOff}>Turn off</Btn><Btn icon="lock" onClick={() => void lockNow()}>Lock now</Btn></>}
          {words.state === 'on' && <Btn kind="outlined" onClick={turnOff}>Turn off</Btn>}
        </>} />
      <QuickStrictRow />
      <FormRow label="Unlock method">
        {!editable ? <><span>{unlockLine(st)}</span><span className="t-bs c-muted">You can change this after you unlock.</span></> : (
          <>
            <RadioRows label="Unlock method">
              {METHODS.map((m) => (
                <RadioRow key={m.m} on={draft.method === m.m} title={m.title} line={m.m === 'partner' && !partners ? 'Add a partner first' : m.line}
                  disabled={m.m === 'partner' && !partners && draft.method !== 'partner'} onPick={() => set({ method: m.m })}>{setting[m.m]}</RadioRow>
              ))}
            </RadioRows>
            {draft.method === 'partner' && !!partnerList?.length && (
              <div className="col gap-4 fm-under"><span className="t-ls" id="strict-who">Who gets the ask</span><PartnerPick list={partnerList} chosen={draft.partners} labelledBy="strict-who" onChange={(ids) => set({ partners: ids })} /></div>
            )}
            <span className="t-bs c-muted">{after}</span>
          </>
        )}
      </FormRow>
      <StrictKeeps list={PC_KEEPS} />
      {draft.method !== 'timer' && (editable
        ? <StrictHours sch={sch} onChange={(schedule, delay) => set({ schedule }, delay)} />
        : <FormRow label="Locked"><span>{!sch.on ? 'Whenever it\u2019s on' : `${sch.from === sch.to ? 'All day' : `${clock12(sch.from)} to ${clock12(sch.to)}${sch.from > sch.to ? ', overnight' : ''}`}, ${dayList(sch.days)}`}</span></FormRow>)}

      {confirmOn && (
        <Dialog title="Turn on Strict Mode?" onClose={() => setConfirmOn(false)} actions={<><Btn kind="text" onClick={() => setConfirmOn(false)}>Not yet</Btn><Btn icon="lock" onClick={async () => { setConfirmOn(false); await save({ ...draftRef.current, enabled: true }) }}>Turn on</Btn></>}>
          <span className="t-bm">{confirmLine(draft)}</span>
        </Dialog>
      )}
      {unlock && <UnlockFlow st={st} onClose={() => setUnlock(false)} onDone={(s) => { apply(s); setUnlock(false) }} />}
    </div>
  )
}

/** The computers' Strict Mode as a phone page, wired to the account (the confirm sheet and unlock flow included). */
function StrictComputersPhone() {
  const { st, apply, draft, draftRef, pin, setPin, editable, partners, partnerList, save, set, lockNow } = useStrictDraft()
  const [unlock, setUnlock] = useState(false)
  const [confirmOn, setConfirmOn] = useState(false)
  return (
    <>
      <StrictComputers st={st} draft={draft} words={pcWords(st)} editable={editable} partners={partners} partnerList={partnerList} pin={pin} onPin={setPin}
        onSavePin={() => void save()} onSet={set} onTurnOn={() => setConfirmOn(true)} onTurnOff={() => void save({ ...draftRef.current, enabled: false })}
        onUnlock={() => setUnlock(true)} onLockNow={() => void lockNow()} />
      {confirmOn && (
        <Dialog title="Turn on Strict Mode?" onClose={() => setConfirmOn(false)}
          actions={<><Btn kind="text" onClick={() => setConfirmOn(false)}>Not yet</Btn><Btn icon="lock" onClick={async () => { setConfirmOn(false); await save({ ...draftRef.current, enabled: true }) }}>Turn on</Btn></>}>
          <span className="t-bm">{confirmLine(draft)}</span>
        </Dialog>
      )}
      {unlock && <UnlockFlow st={st} onClose={() => setUnlock(false)} onDone={(s) => { apply(s); setUnlock(false) }} />}
    </>
  )
}

const cleanDraft = (s: StrictSettings) => ({ m: s.method, c: s.cooldownMinutes, t: s.typingWords, u: s.unlockMinutes, l: s.lockedUntil, s: s.schedule, p: s.partners })
const settingsKey = (s: StrictSettings) => JSON.stringify([s.enabled, cleanDraft(s), s.hasPin])
function toLocalInput(ms: number) {
  const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60_000)
  return d.toISOString().slice(0, 16)
}

/** How long ago a device last checked in, in a few words. */
function seen(iso?: string | null) {
  if (!iso) return 'Never seen'
  const s = (Date.now() - new Date(iso).getTime()) / 1000
  return s < 600 ? 'Active now' : s < 3600 ? `Seen ${Math.round(s / 60)} min ago` : s < 86400 ? `Seen ${Math.round(s / 3600)} h ago` : `Seen ${Math.round(s / 86400)} d ago`
}

interface StrictDev { id: string; name: string; icon: IconName; state: string; locked: boolean; on: boolean; sub: string; phone?: Device; here?: boolean }

/**
 * /blocking/strict: every device and its Strict Mode, as one list (Build 29). Your computers and
 * browsers share one; each phone has its own. On a computer the one you pick shows beside the list;
 * on a phone it opens as its own page (and this phone's opens the app's Strict Mode screen).
 */
export function StrictPage() {
  const nav = useNavigate()
  const { devices, loaded } = useStore()
  const { st, locked } = useStrict()
  const info = usePhoneInfo()
  const narrow = useNarrow()
  const toBlocking = useBack('/blocking')
  const [params, setParams] = useSearchParams()
  const phones = devices.filter((d) => d.kind === 'android').sort((a, b) => (b.last_seen_at ?? '').localeCompare(a.last_seen_at ?? ''))
  const hasPc = devices.some((d) => d.kind !== 'android') || !phones.length
  const thisPhone = inPhoneApp() ? phones.find((p) => p.id === info?.deviceId) : undefined
  const pcNames = choosable(devices).filter((m) => m.machine.kind !== 'android').map((m) => shortDevice(m.machine))
  const phoneRow = (p: Device): StrictDev => {
    const here = p === thisPhone
    const s = here && info?.strict ? info.strict : p.meta?.strict
    // Two phones with the same name: the one seen most recently is the phone; say which is which.
    const twin = phones.some((q) => q !== p && q.name === p.name)
    const older = twin && phones.find((q) => q.name === p.name) !== p
    return {
      id: p.id, name: here ? 'This phone' : p.name, icon: 'phone', phone: p, here,
      on: !!s?.on, locked: !!s?.on && !!s?.locked,
      state: phoneWords(s).word,
      sub: here ? p.name : older ? `Older install · ${seen(p.last_seen_at).toLowerCase()}` : seen(p.last_seen_at),
    }
  }
  const rows: StrictDev[] = [
    ...(thisPhone ? [phoneRow(thisPhone)] : []),
    ...(hasPc ? [{ id: 'pc', name: 'Computers and browsers', icon: 'pc' as IconName, on: st.enabled, locked, state: pcWords(st).word, sub: pcNames.length ? (pcNames.length > 2 ? `${pcNames.length} computers and browsers` : pcNames.join(', ')) : 'Every computer and browser you add' }] : []),
    ...phones.filter((p) => p !== thisPhone).map(phoneRow),
  ]
  useEffect(() => { if (loaded) rememberCount('strict', rows.length) }, [loaded, rows.length])
  const asked = params.get('d')
  const pick = narrow ? (rows.find((r) => r.id === asked) ?? null) : (rows.find((r) => r.id === asked) ?? rows[0])
  const choose = (r: StrictDev) => {
    if (r.here) { openPhone('/phone/strict'); return }
    // On a phone the pick is a page of its own, so Back returns to the list.
    setParams({ d: r.id }, { replace: !narrow })
  }
  const pane = (r: StrictDev) => (r.phone ? (r.here ? <ThisPhonePane phone={r.phone} /> : <PhoneStrictPane key={r.phone.id} phone={r.phone} />) : <StrictSection />)
  // Phones get their own pages: the computers' page in decision order, and another phone's page with a next step.
  const phonePane = (r: StrictDev) => (r.phone
    ? <StrictPhonePage name={r.phone.name} words={phoneWords(r.phone.meta?.strict)} method={r.phone.meta?.strict?.method}
        seen={seen(r.phone.last_seen_at)} onComputers={hasPc ? () => setParams({ d: 'pc' }, { replace: true }) : undefined}
        actions={<PhoneStrictActions phone={r.phone} />} />
    : <StrictComputersPhone />)
  // Every device by name: this phone, each computer and browser (one Strict Mode for them all), the other phones.
  const machines = choosable(devices).filter((m) => m.machine.kind !== 'android')
  const listRows: StrictListRow[] = rows.flatMap((r): StrictListRow[] => {
    if (r.phone) return [{ id: r.id, name: r.name, icon: r.icon, group: r.here ? 'here' : 'phones', words: phoneWords(r.here && info?.strict ? info.strict : r.phone.meta?.strict) }]
    if (!machines.length) return [{ id: 'pc', name: r.name, icon: r.icon, group: 'pc', words: pcWords(st), sub: 'Every computer and browser you add' }]
    return machines.map(({ machine, browsers }) => ({
      id: machine.id, opens: 'pc', name: shortDevice(machine), icon: deviceIcon(machine.kind), group: 'pc' as const, words: pcWords(st),
      sub: browsers.length ? `With ${browsers.map(shortDevice).join(', ')}` : deviceIcon(machine.kind) === 'web' ? 'Browser' : 'Computer',
    }))
  })
  const phoneList = <StrictDeviceList onOpen={(id) => { const r = rows.find((x) => x.id === id); if (r) choose(r) }} rows={listRows} />
  // A computer: one tab per device on the pane's head, each with its state, so the pane says who it's about.
  const tabs = rows.length > 1 && (
    <div className="pane-tabs" role="tablist" aria-label="Device" onKeyDown={tabKeys}>
      {rows.map((r) => (
        <button key={r.id} type="button" role="tab" className={cx('ptab state', pick?.id === r.id && 'on')} tabIndex={pick?.id === r.id ? 0 : -1} onClick={() => choose(r)} aria-selected={pick?.id === r.id} data-tip={r.sub}>
          <Icon name={r.icon} size={16} />
          <span className="ellipsis">{r.name}</span>
          <span className={cx('sd-state', r.on && 'on', r.locked && 'locked')}>{r.locked && <Icon name="lock" size={12} />}{r.state}</span>
        </button>
      ))}
    </div>
  )
  // Phones: the list's own height until the first load says which devices there are; Strict Mode must not claim "off" before it knows.
  if (narrow && !loaded) {
    const n = lastCount('strict', 2)
    return (
      <>
        <TopBar title="Strict Mode" back={toBlocking} />
        {/* The list's own shape (its intro line, then its rows), so nothing moves when it loads. */}
        <p className="sx-intro">{STRICT_INTRO}</p>
        <Skeleton variant="list" rows={n} />
      </>
    )
  }
  if (narrow && pick) return (
    <>
      <TopBar title={pick.phone ? pick.name : 'Computers and browsers'}
        back={() => ((window.history.state?.idx ?? 0) > 0 ? nav(-1) : setParams({}, { replace: true }))} />
      {phonePane(pick)}
    </>
  )
  if (narrow) return (
    <>
      <TopBar title="Strict Mode" back={toBlocking} />
      {rows.length === 1 && !rows[0].here ? phonePane(rows[0]) : phoneList}
    </>
  )
  return (
    <Pane title="Strict Mode" className="strict" sub="Keeps your blocks in place when it counts" tabs={loaded && tabs}>
      {!loaded ? <Skeleton variant="box" height="var(--skel-profile-page)" /> : pick && pane(pick)}
    </Pane>
  )
}

/** This phone's Strict Mode, on a wide screen in the phone app: it's set on the app's own Strict Mode screen. */
function ThisPhonePane({ phone }: { phone: Device }) {
  const info = usePhoneInfo()
  const words = phoneWords(info?.strict ?? phone.meta?.strict)
  return (
    <div className="fm">
      <StrictStatus words={words} line={statusLine(words)} about="For this phone."
        actions={<Btn icon={words.state === 'locked' ? 'lockOpen' : 'lock'} onClick={() => openPhone('/phone/strict')}>{words.state === 'off' || words.state === 'unknown' ? 'Set up' : 'Open'}</Btn>} />
    </div>
  )
}

/** Small status line for the sidebar. */
/**
 * The sidebar's Strict Mode chip (computers only). Locked: it says until when and opens the details.
 * Otherwise it opens a menu right above it: lock every computer and browser for a length (Quick Strict),
 * or the Strict Mode page. Shown when Strict Mode is off too, so Quick Strict is always one click away.
 */
export function StrictChip() {
  const { st, locked } = useStrict()
  const q = useQuickLock(true)
  const nav = useNavigate()
  // One word beside the name; the whole line is in the tooltip and on the Strict Mode page.
  const sub = q.until ? `Until ${clock12FromMs(q.until)}` : locked ? 'Locked' : st.enabled ? 'On' : 'Off'
  const tip = `Strict Mode: ${q.until ? `locked until ${clock12FromMs(q.until)}` : locked ? 'locked' : st.enabled ? strictLine(st).replace(/^On · l/, 'on, l') : 'off'}`
  const chip = (p: { onClick: () => void; expanded?: boolean }) => (
    <button type="button" className={cx('strict-chip state', (locked || !!q.until) && 'locked')} onClick={p.onClick}
      aria-haspopup={p.expanded === undefined ? undefined : 'menu'} aria-expanded={p.expanded} aria-label={`Strict Mode: ${sub}`} data-tip={p.expanded ? undefined : tip}>
      <Icon name={locked || q.until ? 'lock' : 'lockOpen'} size={18} />
      <span className="col" style={{ minWidth: 0, padding: '6px 0' }}>
        <span className="ellipsis">Strict Mode</span>
        <span className="ellipsis t-bs" style={{ opacity: 0.85 }}>{sub}</span>
      </span>
    </button>
  )
  if (!q.offered) return chip({ onClick: () => nav(STRICT_PATH) })
  return (
    <div className="strict-chip-wrap">
      <MoreMenu label="Strict Mode" trigger={({ onClick, expanded }) => chip({ onClick, expanded })}>
        <QuickLengths q={q} />
        <hr className="divider" />
        <button type="button" role="menuitem" className="menu-item" onClick={() => nav(STRICT_PATH)}><Icon name="settings" />Strict Mode settings</button>
      </MoreMenu>
    </div>
  )
}

const clock12FromMs = (t: number) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
