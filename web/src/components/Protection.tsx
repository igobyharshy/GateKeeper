import { useEffect, useMemo, useState } from 'react'
import type { Protection } from '../../../shared/model'
import { useStore } from '../store'
import { Icon } from '../ui/Icon'
import { Btn, Dialog } from '../ui/kit'

export function clock12(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24
  const m = minutes % 60
  const d = new Date(2000, 0, 1, h, m)
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

const KEY = 'gk-unlocked-until'
const UNLOCK_MS = 10 * 60_000

export async function hashPin(pin: string): Promise<string> {
  // Same hash as the Android app's Strict Mode PIN.
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`gatekeeper:${pin}`))
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function nowMinute() {
  const d = new Date()
  return d.getHours() * 60 + d.getMinutes()
}

function inWindow(p: Protection) {
  const from = p.windowFrom ?? 0
  const to = p.windowTo ?? 0
  const m = nowMinute()
  if (from === to) return true
  return from < to ? m >= from && m < to : m >= from || m < to
}

export interface LockState {
  locked: boolean
  line: string
  canUnlock: boolean
}

export function lockState(p: Protection, unlockedUntil: number): LockState {
  const now = Date.now()
  if (p.method === 'none') return { locked: false, line: '', canUnlock: false }
  if (p.method === 'window') {
    return inWindow(p)
      ? { locked: false, line: `Editable until ${clock12(p.windowTo ?? 0)}`, canUnlock: false }
      : { locked: true, line: `Editable only from ${clock12(p.windowFrom ?? 0)} to ${clock12(p.windowTo ?? 0)}`, canUnlock: false }
  }
  if (p.method === 'timer') {
    const until = p.lockedUntil ?? 0
    return until > now
      ? { locked: true, line: `Locked until ${new Date(until).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}. Timers can't end early.`, canUnlock: false }
      : { locked: false, line: 'Timer ended', canUnlock: false }
  }
  if (unlockedUntil > now) {
    const mins = Math.ceil((unlockedUntil - now) / 60_000)
    return { locked: false, line: `Unlocked · locks again in ${mins} min`, canUnlock: false }
  }
  const how = p.method === 'cooldown' ? `Wait ${p.cooldownMinutes ?? 15} min to edit` : p.method === 'pin' ? 'Enter the PIN to edit' : `Type ${p.typingWords ?? 30} words to edit`
  return { locked: true, line: how, canUnlock: true }
}

/** Whether protected things (block sets, protection itself) can be edited right now. */
export function useLock() {
  const { protection } = useStore()
  const [until, setUntil] = useState(() => Number(localStorage.getItem(KEY) || 0))
  const [, tick] = useState(0)
  useEffect(() => {
    const t = window.setInterval(() => tick((x) => x + 1), 15_000)
    return () => window.clearInterval(t)
  }, [])
  const state = lockState(protection, until)
  const grant = () => {
    const u = Date.now() + UNLOCK_MS
    localStorage.setItem(KEY, String(u))
    setUntil(u)
  }
  const relock = () => {
    localStorage.removeItem(KEY)
    setUntil(0)
  }
  return { ...state, protection, grant, relock }
}

/** Banner shown above protected editors, with the unlock flow for the chosen method. */
export function LockBanner({ lock }: { lock: ReturnType<typeof useLock> }) {
  const [open, setOpen] = useState(false)
  if (lock.protection.method === 'none') return null
  return (
    <>
      <div className={`lock-banner${lock.locked ? ' locked' : ''}`}>
        <Icon name={lock.locked ? 'lock' : 'lockOpen'} />
        <div className="col grow">
          <span className="t-tm">{lock.locked ? 'Locked' : 'Unlocked'}</span>
          <span className="t-bs c-muted">{lock.line}</span>
        </div>
        {lock.canUnlock && <Btn onClick={() => setOpen(true)} icon="lockOpen">Unlock</Btn>}
        {!lock.locked && lock.protection.method !== 'window' && lock.protection.method !== 'timer' && <Btn kind="text" onClick={lock.relock}>Lock now</Btn>}
      </div>
      {open && <UnlockDialog protection={lock.protection} onDone={() => { lock.grant(); setOpen(false) }} onClose={() => setOpen(false)} />}
    </>
  )
}

const WORDS = (
  'focus river window planet quiet garden paper simple bright orange morning silver window coffee lantern meadow ' +
  'pencil castle harbor velvet thunder marble rocket violet canyon blanket mirror island tunnel feather breeze ' +
  'compass shadow candle forest pocket ribbon summer winter autumn spring button cotton puzzle saddle walnut ' +
  'circle anchor bridge cactus dragon engine falcon glacier hammer jacket kettle ladder magnet needle parrot ' +
  'rabbit salmon timber vessel wander yellow zipper basket cherry dinner effort fabric gentle honest invent ' +
  'jungle kitten little market narrow object pepper rescue sudden throne useful valley wonder unlock steady'
).split(' ')

function UnlockDialog({ protection, onDone, onClose }: { protection: Protection; onDone: () => void; onClose: () => void }) {
  if (protection.method === 'cooldown') return <CooldownUnlock minutes={protection.cooldownMinutes ?? 15} onDone={onDone} onClose={onClose} />
  if (protection.method === 'pin') return <PinUnlock hash={protection.pinHash ?? ''} onDone={onDone} onClose={onClose} />
  return <TypingUnlock count={protection.typingWords ?? 30} onDone={onDone} onClose={onClose} />
}

function CooldownUnlock({ minutes, onDone, onClose }: { minutes: number; onDone: () => void; onClose: () => void }) {
  const total = minutes * 60_000
  const [start] = useState(Date.now())
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 250)
    // Leaving the page cancels, like the phone's cooldown.
    const hide = () => document.visibilityState === 'hidden' && onClose()
    document.addEventListener('visibilitychange', hide)
    return () => { window.clearInterval(t); document.removeEventListener('visibilitychange', hide) }
  }, [onClose])
  const left = Math.max(0, total - (now - start))
  useEffect(() => { if (left === 0) onDone() }, [left, onDone])
  const pct = 1 - left / total
  const s = Math.ceil(left / 1000)
  const R = 92
  const C = 2 * Math.PI * R
  return (
    <Dialog title="Cooldown" onClose={onClose} actions={<Btn kind="outlined" onClick={onClose}>I don't want to</Btn>}>
      <div className="col gap-16" style={{ alignItems: 'center' }}>
        <svg width="220" height="220" viewBox="0 0 220 220">
          <circle cx="110" cy="110" r={R} fill="none" stroke="var(--secondary-container)" strokeWidth="16" />
          <circle style={{ transform: 'rotate(-90deg)', transformOrigin: 'center' }} cx="110" cy="110" r={R} fill="none" stroke="var(--primary)" strokeWidth="16" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - pct)} />
          <text x="110" y="118" textAnchor="middle" fill="var(--on-surface)" style={{ font: '400 44px var(--font)' }}>
            {Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}
          </text>
        </svg>
        <div className="t-bm c-muted">Stay on this page. Leaving cancels it.</div>
      </div>
    </Dialog>
  )
}

function PinUnlock({ hash, onDone, onClose }: { hash: string; onDone: () => void; onClose: () => void }) {
  const [pin, setPin] = useState('')
  const [bad, setBad] = useState(false)
  const check = async () => {
    if ((await hashPin(pin)) === hash) onDone()
    else { setBad(true); setPin('') }
  }
  return (
    <Dialog title="Enter PIN" onClose={onClose} actions={<><Btn kind="text" onClick={onClose}>Cancel</Btn><Btn onClick={check}>Unlock</Btn></>}>
      <div className={`field${bad ? ' err' : ''}`}><input type="password" inputMode="numeric" autoFocus value={pin} onChange={(e) => { setPin(e.target.value.replace(/\D/g, '')); setBad(false) }} onKeyDown={(e) => e.key === 'Enter' && check()} /></div>
      {bad && <span className="field-help err">Wrong PIN</span>}
    </Dialog>
  )
}

function TypingUnlock({ count, onDone, onClose }: { count: number; onDone: () => void; onClose: () => void }) {
  const words = useMemo(() => Array.from({ length: count }, () => WORDS[Math.floor(Math.random() * WORDS.length)]), [count])
  const target = words.join(' ')
  const [text, setText] = useState('')
  const okUpTo = (() => { let i = 0; while (i < text.length && text[i] === target[i]) i++; return i })()
  const done = text === target
  return (
    <Dialog title="Typing test" onClose={onClose} actions={<><Btn kind="text" onClick={onClose}>Cancel</Btn><Btn disabled={!done} onClick={onDone}>Unlock</Btn></>}>
      <span className="t-bm c-muted">Type these words exactly. Pasting is off.</span>
      <div className="typing-target">
        <span className="ok">{target.slice(0, okUpTo)}</span>
        <span>{target.slice(okUpTo)}</span>
      </div>
      <textarea
        className="typing"
        value={text}
        onPaste={(e) => e.preventDefault()}
        onChange={(e) => setText(e.target.value)}
        autoFocus
      />
    </Dialog>
  )
}
