// One vocabulary for Strict Mode on phones, used by the Blocking card, the device list and the
// device pages: Off · Locked · Unlocked · On (outside its hours) · Not set up, each with a short
// line saying what happens next ("Wait 15 min to unlock", "Locks again in 12 min").
import { strictLocked, type StrictMethod, type StrictSettings } from '../../../shared/model'
import type { IconName } from '../ui/Icon'

export type StrictState = 'off' | 'locked' | 'unlocked' | 'on' | 'unknown'

export interface StrictWords {
  state: StrictState
  /** One word for chips and the card: "Locked". */
  word: string
  /** What happens next, in a few words: "Wait 15 min to unlock". Empty when there's nothing to add. */
  line: string
  icon: IconName
}

export const METHOD_NAMES: Record<StrictMethod, string> = { cooldown: 'Wait', pin: 'PIN', typing: 'Typing test', timer: 'Timer', partner: 'A partner' }
export const METHOD_ICONS: Record<StrictMethod, IconName> = { cooldown: 'hourglass', pin: 'dialpad', typing: 'keyboard', timer: 'timer', partner: 'group' }
/** How a phone unlocks, as the end of "Unlocks with …" (the phone reports its method, not its numbers). */
const METHOD_WITH: Record<string, string> = { cooldown: 'a short wait', pin: 'a PIN', typing: 'a typing test', timer: 'a timer', partner: "a partner's OK" }

const ICON: Record<StrictState, IconName> = { off: 'shield', locked: 'lock', unlocked: 'lockOpen', on: 'lockOpen', unknown: 'shield' }
const WORD: Record<StrictState, string> = { off: 'Off', locked: 'Locked', unlocked: 'Unlocked', on: 'On', unknown: 'Not set up' }

const mins = (ms: number) => Math.max(1, Math.ceil(ms / 60_000))
/** "35 min", "1 h 35 min" */
const span = (ms: number) => { const m = mins(ms); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` }
const at = (ms: number) => new Date(ms).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })

/** How you unlock with these settings: "Wait 15 min to unlock". */
export function unlockLine(st: StrictSettings): string {
  switch (st.method) {
    case 'cooldown': return `Wait ${st.cooldownMinutes ?? 15} min to unlock`
    case 'pin': return 'Enter the PIN to unlock'
    case 'typing': return `Type ${st.typingWords ?? 30} words to unlock`
    case 'timer': return st.lockedUntil ? `Stays locked until ${at(st.lockedUntil)}` : 'Stays locked until the time you pick'
    case 'partner': return 'Ask a partner to unlock'
    default: return ''
  }
}

/** Your computers and browsers (one Strict Mode for all of them). */
export function pcWords(st: StrictSettings, now = Date.now()): StrictWords {
  const state: StrictState = !st.enabled ? 'off' : strictLocked(st, new Date(now)) ? 'locked' : (st.unlockedUntil ?? 0) > now ? 'unlocked' : 'on'
  const line = state === 'locked' ? unlockLine(st)
    : state === 'unlocked' ? `Locks again in ${mins(st.unlockedUntil! - now)} min`
    : state === 'on' ? (st.method === 'timer' ? 'The timer has ended' : 'Free outside its hours')
    : ''
  return { state, word: WORD[state], line, icon: ICON[state] }
}

/** A phone, from what it reports ([s] undefined: it never has). */
export function phoneWords(s: { on: boolean; locked: boolean; method?: string; unlockedUntil?: number | null } | undefined, now = Date.now()): StrictWords {
  const state: StrictState = !s ? 'unknown' : !s.on ? 'off' : s.locked ? 'locked' : 'unlocked'
  const left = s?.unlockedUntil && s.unlockedUntil > now ? s.unlockedUntil - now : 0
  // A phone's wait can be up to a day (Build 39), so it isn't called short there.
  const how = s?.method === 'cooldown' ? 'a wait' : s?.method ? METHOD_WITH[s.method] : undefined
  const line = state === 'locked' ? (how ? `Unlocks with ${how}` : '')
    : state === 'unlocked' ? (left ? `Locks again in ${span(left)}` : 'Unlocked for now')
    : ''
  return { state, word: WORD[state], line, icon: ICON[state] }
}

// The words for choosing how you unlock (shared with the computer's Strict Mode pane).
export const METHODS: { m: StrictMethod; title: string; line: string; icon: IconName }[] = [
  { m: 'cooldown', title: 'Wait', line: 'Wait a few minutes, then unlock', icon: 'hourglass' },
  { m: 'pin', title: 'PIN', line: 'Someone you trust keeps the PIN', icon: 'dialpad' },
  { m: 'typing', title: 'Typing test', line: 'Type out a few lines of random words', icon: 'keyboard' },
  { m: 'timer', title: 'Timer', line: 'Stays locked until a time you pick', icon: 'timer' },
  { m: 'partner', title: 'A partner', line: 'A partner says yes', icon: 'group' },
]
export const WAIT_CHOICES = [1, 5, 10, 15, 30, 60]
export const TYPING_CHOICES = [15, 30, 50, 100]
export const AFTER_UNLOCK = 'After that, you can unlock for 15 or 30 minutes, or turn Strict Mode off.'
export const PARTNER_LINE = 'You ask to unlock for 15 or 30 minutes, or to turn it off. They say yes in Gatekeeper or from their phone.'

/** What stays put while your computers' Strict Mode is locked (said as what stays, not as "you can't"). */
export const PC_KEEPS = [
  'Profiles stay on. You can still add new ones.',
  'Categories stay as they are.',
  'Devices stay on your account, and you stay signed in.',
  'These Strict Mode settings stay as they are.',
]
/** The same for a phone's own Strict Mode. */
export const PHONE_KEEPS = [
  'Profiles and rules stay on.',
  "Blocking can't be switched off in Android settings.",
  "Gatekeeper can't be uninstalled or stopped.",
  'These Strict Mode settings stay as they are.',
]

/** What turning it on means, in one sentence ("To unlock, you'll wait 15 minutes."). */
export function confirmLine(d: StrictSettings): string {
  if (d.method === 'timer') return `It stays locked until ${d.lockedUntil ? new Date(d.lockedUntil).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : 'the time you pick'}, and it can't end early.`
  const how = d.method === 'partner' ? 'ask a partner' : d.method === 'pin' ? 'enter the PIN' : d.method === 'typing' ? `type ${d.typingWords ?? 30} random words` : `wait ${d.cooldownMinutes ?? 15} minutes`
  return `To unlock, you'll ${how}.`
}

/** The device list's one line on what Strict Mode is. */
export const STRICT_INTRO = 'Strict Mode keeps your blocks in place. Turning one off takes a step you choose, like a short wait. Each phone has its own; computers and browsers share one.'
