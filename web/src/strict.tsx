// Strict Mode for computers and browsers: the banner on protected pages, the unlock flow, and its settings.
// The database enforces it (strict_* functions and guards), so this UI only explains and asks.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { DEFAULT_STRICT, strictLine, strictLocked, type StrictMethod, type StrictSettings } from '../../shared/model'
import { useStore } from './store'
import { supabase } from './supabase'
import { Icon, type IconName } from './ui/Icon'
import { Btn, Chip, Dialog, Field, Switch, cx } from './ui/kit'

export function clock12(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24
  const m = minutes % 60
  return new Date(2000, 0, 1, h, m).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

const hhmm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
const mins = (v: string) => { const [h, m] = v.split(':').map(Number); return (h || 0) * 60 + (m || 0) }
const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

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

/** Shown on pages Strict Mode protects. `what` says what's protected there. */
export function StrictBanner({ what }: { what: string }) {
  const { st, locked, line, apply } = useStrict()
  const [open, setOpen] = useState(false)
  const nav = useNavigate()
  if (!st.enabled) return null
  const temp = !locked && (st.unlockedUntil ?? 0) > Date.now()
  return (
    <>
      <div className={cx('lock-banner', locked && 'locked')}>
        <Icon name={locked ? 'lock' : 'lockOpen'} />
        <div className="col grow">
          <span className="t-tm">{locked ? 'Strict Mode is on' : line}</span>
          <span className="t-bs c-muted">{locked ? `${what} can't be changed until you unlock. Adding something new is fine.` : temp ? 'Changes are allowed until it locks again.' : 'Outside its hours, so changes are allowed until then.'}</span>
        </div>
        {locked && st.method !== 'timer' && <Btn icon="lockOpen" onClick={() => setOpen(true)}>Unlock</Btn>}
        {locked && st.method === 'timer' && <Btn kind="text" onClick={() => nav('/settings/strict')}>Details</Btn>}
        {temp && <Btn kind="text" onClick={async () => { await rpc('strict_lock_now'); apply({ ...st, unlockedUntil: undefined }) }}>Lock now</Btn>}
      </div>
      {open && <UnlockFlow st={st} onClose={() => setOpen(false)} onDone={(s) => { apply(s); setOpen(false) }} />}
    </>
  )
}

/** Choose "for a while" or "turn off", then pass the unlock method. */
export function UnlockFlow({ st, onClose, onDone, action: fixed }: { st: StrictSettings; onClose: () => void; onDone: (s: StrictSettings) => void; action?: 'unlock' | 'off' }) {
  const [action, setAction] = useState<'unlock' | 'off' | null>(fixed ?? null)
  const [error, setError] = useState<string | null>(null)
  const cancel = useCallback(() => { rpc('strict_cancel_unlock').catch(() => {}); onClose() }, [onClose])
  if (!action) {
    return (
      <Dialog title="Unlock Strict Mode" onClose={onClose} actions={<Btn kind="text" onClick={onClose}>Cancel</Btn>}>
        <span className="t-bm c-muted">{methodLine(st)}</span>
        <div className="rows flat">
          <button type="button" className="r click" onClick={() => setAction('unlock')}>
            <Icon name="timer" className="c-muted" />
            <span className="text"><span className="t-bl">Unlock for {st.unlockMinutes ?? 15} minutes</span><span className="t-bs c-muted">Then it locks again by itself</span></span>
            <Icon name="chevRight" className="c-faint" />
          </button>
          <button type="button" className="r click" onClick={() => setAction('off')}>
            <Icon name="lockOpen" className="c-muted" />
            <span className="text"><span className="t-bl">Turn Strict Mode off</span><span className="t-bs c-muted">Stays off until you turn it on again</span></span>
            <Icon name="chevRight" className="c-faint" />
          </button>
        </div>
      </Dialog>
    )
  }
  const finish = async (pin?: string) => {
    try {
      onDone(await rpc<StrictSettings>('strict_finish_unlock', pin != null ? { p_pin: pin } : {}))
    } catch (e: any) {
      setError(String(e.message ?? e))
      throw e
    }
  }
  const title = action === 'off' ? 'Turn off Strict Mode' : `Unlock for ${st.unlockMinutes ?? 15} minutes`
  if (st.method === 'pin') return <PinStep title={title} action={action} onFinish={finish} onClose={cancel} />
  if (st.method === 'typing') return <TypingStep title={title} action={action} count={st.typingWords ?? 30} onFinish={finish} onClose={cancel} error={error} />
  return <CooldownStep title={title} action={action} minutes={st.cooldownMinutes ?? 15} unlockMinutes={st.unlockMinutes ?? 15} onFinish={finish} onClose={cancel} />
}

function methodLine(st: StrictSettings) {
  if (st.method === 'pin') return 'You\'ll need the PIN.'
  if (st.method === 'typing') return `You'll type ${st.typingWords ?? 30} random words.`
  return `You'll wait ${st.cooldownMinutes ?? 15} minutes on this page first.`
}

function CooldownStep({ title, action, minutes, unlockMinutes, onFinish, onClose }: { title: string; action: 'unlock' | 'off'; minutes: number; unlockMinutes: number; onFinish: () => Promise<void>; onClose: () => void }) {
  const [readyAt, setReadyAt] = useState<number | null>(null)
  const [now, setNow] = useState(Date.now())
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => {
    rpc<number>('strict_begin_unlock', { p_action: action }).then((r) => setReadyAt(Number(r)), (e) => setErr(String(e.message ?? e)))
  }, [action])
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
      const go = (n: number) => onFinish().catch(() => n > 0 && window.setTimeout(() => go(n - 1), 1500))
      go(5)
    }
  }, [readyAt, left, finishing, onFinish])
  const pct = 1 - left / total
  const s = Math.ceil(left / 1000)
  const R = 92
  const C = 2 * Math.PI * R
  return (
    <Dialog title={title} onClose={onClose} actions={<Btn kind="outlined" onClick={onClose}>Cancel</Btn>}>
      <div className="col gap-16" style={{ alignItems: 'center' }}>
        <svg width="220" height="220" viewBox="0 0 220 220" role="img" aria-label="Cooldown">
          <circle cx="110" cy="110" r={R} fill="none" stroke="var(--secondary-container)" strokeWidth="16" />
          <circle style={{ transform: 'rotate(-90deg)', transformOrigin: 'center' }} cx="110" cy="110" r={R} fill="none" stroke="var(--primary)" strokeWidth="16" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - pct)} />
          <text x="110" y="114" textAnchor="middle" fill="var(--on-surface)" style={{ font: '400 44px var(--font)' }}>{Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}</text>
          <text x="110" y="142" textAnchor="middle" fill="var(--on-surface-variant)" style={{ font: '500 14px var(--font)' }}>cooldown</text>
        </svg>
        <span className="t-tm" style={{ textAlign: 'center' }}>{action === 'off' ? 'Then Strict Mode turns off' : `Then you get ${unlockMinutes} minutes to make changes`}</span>
        <span className="t-bm c-muted">Stay on this page. Leaving it cancels.</span>
        {err && <span className="t-bs c-error">{err}</span>}
      </div>
    </Dialog>
  )
}

function PinStep({ title, action, onFinish, onClose }: { title: string; action: 'unlock' | 'off'; onFinish: (pin: string) => Promise<void>; onClose: () => void }) {
  const [pin, setPin] = useState('')
  const [bad, setBad] = useState(false)
  const check = async () => {
    try {
      await rpc('strict_begin_unlock', { p_action: action })
      await onFinish(pin)
    } catch {
      setBad(true)
      setPin('')
    }
  }
  return (
    <Dialog title={title} onClose={onClose} actions={<><Btn kind="text" onClick={onClose}>Cancel</Btn><Btn disabled={pin.length < 4} onClick={check}>Unlock</Btn></>}>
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

function TypingStep({ title, action, count, onFinish, onClose, error }: { title: string; action: 'unlock' | 'off'; count: number; onFinish: () => Promise<void>; onClose: () => void; error: string | null }) {
  const words = useMemo(() => Array.from({ length: count }, () => WORDS[Math.floor(Math.random() * WORDS.length)]), [count])
  const target = words.join(' ')
  const [text, setText] = useState('')
  useEffect(() => { rpc('strict_begin_unlock', { p_action: action }).catch(() => {}) }, [action])
  let okUpTo = 0
  while (okUpTo < text.length && text[okUpTo] === target[okUpTo]) okUpTo++
  const done = text === target
  return (
    <Dialog title={title} onClose={onClose} width={600} actions={<><Btn kind="text" onClick={onClose}>Cancel</Btn><Btn disabled={!done} onClick={() => onFinish().catch(() => {})}>Unlock</Btn></>}>
      <span className="t-bm c-muted">Type these words exactly. Pasting is off.</span>
      <div className="typing-target"><span className="ok">{target.slice(0, okUpTo)}</span><span>{target.slice(okUpTo)}</span></div>
      <textarea className="typing" value={text} onPaste={(e) => e.preventDefault()} onChange={(e) => setText(e.target.value)} autoFocus aria-label="Type the words" />
      {error && <span className="t-bs c-error">{error === 'Not yet' ? 'A little too fast. Try Unlock again in a moment.' : error}</span>}
    </Dialog>
  )
}

// Settings › Strict Mode ---------------------------------------------------------------------

const METHODS: { m: StrictMethod; title: string; line: string; icon: IconName }[] = [
  { m: 'cooldown', title: 'Cooldown', line: 'Wait a few minutes on the page to unlock', icon: 'hourglass' },
  { m: 'pin', title: 'PIN', line: 'Someone else keeps the PIN', icon: 'dialpad' },
  { m: 'typing', title: 'Typing test', line: 'Type random words to unlock', icon: 'keyboard' },
  { m: 'timer', title: 'Timer', line: 'Locked until a set time, no way out', icon: 'timer' },
]

export const STRICT_LOCKS = [
  'Turn off, change or delete profiles (adding new ones is fine)',
  'Edit categories',
  'Remove devices',
  'Sign out of the dashboard, the Windows app or the extension',
  'Change Strict Mode itself',
]

export function StrictSection() {
  const { st, locked, line, apply } = useStrict()
  const { toast, devices } = useStore()
  const [draft, setDraft] = useState<StrictSettings>(st)
  const [pin, setPin] = useState('')
  const [unlock, setUnlock] = useState<null | 'unlock' | 'off'>(null)
  const [confirmOn, setConfirmOn] = useState(false)
  useEffect(() => { setDraft(st) }, [settingsKey(st)]) // eslint-disable-line react-hooks/exhaustive-deps
  const editable = !locked
  const set = (p: Partial<StrictSettings>) => setDraft({ ...draft, ...p })
  const sch = draft.schedule ?? { on: false, days: [true, true, true, true, true, false, false], from: 9 * 60, to: 18 * 60 }

  const save = async (patch: Partial<StrictSettings> = {}) => {
    const next = { ...draft, ...patch }
    const body: Record<string, unknown> = {
      enabled: next.enabled, method: next.method, cooldownMinutes: next.cooldownMinutes, typingWords: next.typingWords,
      unlockMinutes: next.unlockMinutes, schedule: next.schedule ?? null, lockedUntil: next.lockedUntil ?? null,
    }
    if (pin) body.pin = pin
    try {
      apply(await rpc<StrictSettings>('strict_set', { p: body }))
      setPin('')
      toast(next.enabled && !st.enabled ? 'Strict Mode is on' : 'Saved')
    } catch (e: any) {
      toast(String(e.message ?? e))
    }
  }
  const phones = devices.filter((d) => d.kind === 'android')

  return (
    <>
      <div className={cx('set-card strict-hero', st.enabled && 'on', locked && 'locked')}>
        <div className="row gap-16">
          <span className="hero-icon"><Icon name={locked ? 'lock' : st.enabled ? 'lockOpen' : 'shield'} size={28} /></span>
          <div className="col grow">
            <span className="t-tl">{st.enabled ? (locked ? 'Strict Mode is on' : line) : 'Strict Mode is off'}</span>
            <span className="t-bm c-muted">For your computers and browsers. Your phone has its own Strict Mode.</span>
          </div>
          {!st.enabled && <Btn icon="lock" onClick={() => setConfirmOn(true)}>Turn on</Btn>}
          {st.enabled && locked && st.method !== 'timer' && <Btn icon="lockOpen" onClick={() => setUnlock('unlock')}>Unlock</Btn>}
          {st.enabled && !locked && <Btn kind="tonal" onClick={() => save({ enabled: false })}>Turn off</Btn>}
        </div>
        <div className="col gap-4">
          <span className="t-ls c-muted">While it's locked, from any computer or browser you can't</span>
          <ul className="strict-list">{STRICT_LOCKS.map((l) => <li key={l} className="t-bm"><Icon name="close" size={18} />{l}</li>)}</ul>
        </div>
      </div>

      <div className={cx('set-card', !editable && 'locked-form')}>
        <h3 className="t-tm">How you unlock</h3>
        <div className="rows flat">
          {METHODS.map((m) => (
            <button key={m.m} type="button" disabled={!editable} className={cx('r click', draft.method === m.m && 'sel')} onClick={() => set({ method: m.m })}>
              <Icon name={m.icon} className="c-muted" />
              <span className="text"><span className="t-bl">{m.title}</span><span className="t-bs c-muted">{m.line}</span></span>
              {draft.method === m.m && <Icon name="checkCircle" className="c-primary" />}
            </button>
          ))}
        </div>
        {draft.method === 'cooldown' && (
          <div className="col gap-8"><span className="t-ls c-muted">Wait</span>
            <div className="row gap-8 wrap">{[1, 5, 10, 15, 30, 60].map((n) => <Chip key={n} sel={(draft.cooldownMinutes ?? 15) === n} onClick={() => editable && set({ cooldownMinutes: n })}>{n} min</Chip>)}</div>
          </div>
        )}
        {draft.method === 'pin' && (
          <Field label={st.hasPin ? 'New PIN (leave empty to keep)' : 'PIN (4–8 digits)'} type="password" inputMode="numeric" disabled={!editable} value={pin} onChange={(v) => setPin(v.replace(/\D/g, '').slice(0, 8))} style={{ ['--label-bg' as string]: 'var(--surface-low)', maxWidth: 300 }} />
        )}
        {draft.method === 'typing' && (
          <div className="row gap-8 wrap">{[15, 30, 50, 100].map((n) => <Chip key={n} sel={(draft.typingWords ?? 30) === n} onClick={() => editable && set({ typingWords: n })}>{n} words</Chip>)}</div>
        )}
        {draft.method === 'timer' && (
          <label className="col gap-4 t-bs c-muted">Locked until (it can't end early)
            <input className="time-input" type="datetime-local" disabled={!editable} value={draft.lockedUntil ? toLocalInput(draft.lockedUntil) : ''} onChange={(e) => set({ lockedUntil: new Date(e.target.value).getTime() })} />
          </label>
        )}
        {draft.method !== 'timer' && (
          <div className="col gap-8"><span className="t-ls c-muted">An unlock lasts</span>
            <div className="row gap-8 wrap">{[5, 15, 30, 60].map((n) => <Chip key={n} sel={(draft.unlockMinutes ?? 15) === n} onClick={() => editable && set({ unlockMinutes: n })}>{n === 60 ? '1 hour' : `${n} min`}</Chip>)}</div>
            <span className="t-bs c-muted">Then it locks again by itself. You can also turn it off for good when you unlock.</span>
          </div>
        )}
      </div>

      {draft.method !== 'timer' && (
        <div className={cx('set-card', !editable && 'locked-form')}>
          <div className="row gap-12">
            <div className="col grow"><h3 className="t-tm">Only at certain hours</h3><span className="t-bs c-muted">Locked during these hours, free outside them</span></div>
            <Switch on={sch.on} disabled={!editable} label="Only at certain hours" onChange={(on) => set({ schedule: { ...sch, on } })} />
          </div>
          {sch.on && (
            <>
              <div className="days">{DAYS.map((d, i) => <button key={i} type="button" disabled={!editable} className={cx(sch.days[i] && 'on')} onClick={() => set({ schedule: { ...sch, days: sch.days.map((x, j) => (j === i ? !x : x)) } })}>{d}</button>)}</div>
              <div className="row gap-12 wrap">
                <label className="col gap-4 t-bs c-muted">From<input className="time-input" type="time" disabled={!editable} value={hhmm(sch.from)} onChange={(e) => set({ schedule: { ...sch, from: mins(e.target.value) } })} /></label>
                <label className="col gap-4 t-bs c-muted">To<input className="time-input" type="time" disabled={!editable} value={hhmm(sch.to)} onChange={(e) => set({ schedule: { ...sch, to: mins(e.target.value) } })} /></label>
              </div>
              <span className="t-bs c-muted">{sch.from === sch.to ? 'All day on the chosen days.' : `${clock12(sch.from)} to ${clock12(sch.to)}${sch.from > sch.to ? ', overnight' : ''}.`}</span>
            </>
          )}
        </div>
      )}

      {editable && (JSON.stringify(cleanDraft(draft)) !== JSON.stringify(cleanDraft(st)) || pin) ? (
        <div className="row gap-8 sticky-actions"><span className="spacer" /><Btn kind="text" onClick={() => { setDraft(st); setPin('') }}>Discard</Btn><Btn icon="check" onClick={() => save()}>Save</Btn></div>
      ) : null}

      {phones.length > 0 && (
        <div className="set-card">
          <h3 className="t-tm">Your phone</h3>
          {phones.map((p) => {
            const s = p.meta?.strict
            return (
              <div key={p.id} className="set-row">
                <span className="lead-icon"><Icon name="phone" /></span>
                <div className="text"><span className="t-bl">{p.name}</span><span className="t-bs c-muted">{!s ? 'Update the phone app to see its Strict Mode here' : s.on ? (s.locked ? 'Strict Mode on · locked' : 'Strict Mode on · unlocked for now') : 'Strict Mode off'}</span></div>
              </div>
            )
          })}
          <span className="t-bs c-muted">Change it on the phone: Profiles › Strict Mode.</span>
        </div>
      )}

      {confirmOn && (
        <Dialog title="Turn on Strict Mode?" onClose={() => setConfirmOn(false)} actions={<><Btn kind="text" onClick={() => setConfirmOn(false)}>Not yet</Btn><Btn icon="lock" onClick={async () => { setConfirmOn(false); await save({ enabled: true }) }}>Turn on</Btn></>}>
          <span className="t-bm">{draft.method === 'timer' ? `It stays locked until ${draft.lockedUntil ? new Date(draft.lockedUntil).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : 'the time you pick'}, with no way to end it early.` : `Unlocking will take ${draft.method === 'pin' ? 'the PIN' : draft.method === 'typing' ? `a ${draft.typingWords ?? 30}-word typing test` : `a ${draft.cooldownMinutes ?? 15}-minute cooldown`}.`}</span>
          {draft.method === 'pin' && !st.hasPin && !pin && <span className="t-bs c-error">Choose a PIN first.</span>}
        </Dialog>
      )}
      {unlock && <UnlockFlow st={st} onClose={() => setUnlock(null)} onDone={(s) => { apply(s); setUnlock(null) }} />}
    </>
  )
}

const cleanDraft = (s: StrictSettings) => ({ m: s.method, c: s.cooldownMinutes, t: s.typingWords, u: s.unlockMinutes, l: s.lockedUntil, s: s.schedule })
const settingsKey = (s: StrictSettings) => JSON.stringify([s.enabled, cleanDraft(s), s.hasPin])
function toLocalInput(ms: number) {
  const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60_000)
  return d.toISOString().slice(0, 16)
}

/** Small status line for the sidebar. */
export function StrictChip() {
  const { st, locked } = useStrict()
  const nav = useNavigate()
  if (!st.enabled) return null
  return (
    <button type="button" className={cx('strict-chip state', locked && 'locked')} onClick={() => nav('/settings/strict')}>
      <Icon name={locked ? 'lock' : 'lockOpen'} size={18} />
      <span className="col" style={{ minWidth: 0, padding: '6px 0' }}>
        <span className="ellipsis">Strict Mode</span>
        <span className="ellipsis t-bs" style={{ opacity: 0.85 }}>{locked ? 'Locked' : strictLine(st).replace(/^On · l/, 'L')}</span>
      </span>
    </button>
  )
}
