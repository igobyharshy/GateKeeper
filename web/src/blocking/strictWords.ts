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
  const line = state === 'locked' ? (s?.method && METHOD_WITH[s.method] ? `Unlocks with ${METHOD_WITH[s.method]}` : '')
    : state === 'unlocked' ? (left ? `Locks again in ${mins(left)} min` : 'Unlocked for now')
    : ''
  return { state, word: WORD[state], line, icon: ICON[state] }
}
