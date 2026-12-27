// One vocabulary for Strict Mode on phones, used by the Blocking card, the device list and the
// device pages: Off · Locked · Unlocked · On (outside its hours) · Not set up, each with a short
// line saying what happens next ("Wait 15 min to unlock", "Locks again in 12 min").
import { strictLocked, type PhoneStrict, type StrictMethod, type StrictSettings } from '../../../shared/model'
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

/** The phone app's names for the unlock methods (a phone also has Charger; a computer has Typing test). */
export const METHOD_NAMES: Record<StrictMethod | 'charger', string> = { cooldown: 'Cooldown', timer: 'Timer', pin: 'PIN', typing: 'Typing test', charger: 'Charger', partner: 'A partner' }
export const METHOD_ICONS: Record<StrictMethod | 'charger', IconName> = { cooldown: 'hourglass', timer: 'timer', pin: 'dialpad', typing: 'keyboard', charger: 'charging', partner: 'group' }
/** How a phone unlocks, as the end of "Unlocks with …" (the phone reports its method, not its numbers). */
const METHOD_WITH: Record<string, string> = { cooldown: 'a cooldown', pin: 'a PIN', typing: 'a typing test', timer: 'a timer', charger: 'the charger', partner: "a partner’s OK" }

const ICON: Record<StrictState, IconName> = { off: 'shield', locked: 'lock', unlocked: 'lockOpen', on: 'lockOpen', unknown: 'shield' }
const WORD: Record<StrictState, string> = { off: 'Off', locked: 'Locked', unlocked: 'Unlocked', on: 'On', unknown: 'Not set up' }

const mins = (ms: number) => Math.max(1, Math.ceil(ms / 60_000))
/** "35 min", "1 h 35 min" */
const span = (ms: number) => { const m = mins(ms); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` }
const at = (ms: number) => new Date(ms).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })

/** How you unlock with these settings: "Wait 15 min to unlock". */
export function unlockLine(st: StrictSettings): string {
  switch (st.method) {
    case 'cooldown': return `A ${st.cooldownMinutes ?? 15} min cooldown to unlock`
    case 'pin': return 'Enter the PIN to unlock'
    case 'typing': return `Type ${st.typingWords ?? 30} words to unlock`
    case 'timer': return st.lockedUntil ? `Stays locked until ${at(st.lockedUntil)}` : 'Stays locked until the time you pick'
    case 'partner': return 'Ask a partner to unlock'
    default: return ''
  }
}

/** A computer (with its browsers), or the old Strict Mode for every computer. */
export function pcWords(st: StrictSettings, now = Date.now()): StrictWords {
  const state: StrictState = strictLocked(st, new Date(now)) ? 'locked' : !st.enabled ? 'off' : (st.unlockedUntil ?? 0) > now ? 'unlocked' : 'on'
  const line = quickOn(st, now) ? `Locked until ${clockAt(st.quickUntil!)}` : state === 'locked' ? unlockLine(st)
    : state === 'unlocked' ? `Locks again in ${mins(st.unlockedUntil! - now)} min`
    : state === 'on' ? (st.method === 'timer' ? 'The timer has ended' : 'Free outside its hours')
    : ''
  return { state, word: WORD[state], line, icon: ICON[state] }
}

/** A phone, from what it reports ([s] undefined: it never has). */
export function phoneWords(s: PhoneStrict | undefined, now = Date.now()): StrictWords {
  const quick = (s?.quickUntil ?? 0) > now
  const state: StrictState = !s ? 'unknown' : s.locked || quick ? 'locked' : !s.on ? 'off' : s.free ? 'on' : 'unlocked'
  const left = s?.unlockedUntil && s.unlockedUntil > now ? s.unlockedUntil - now : 0
  const how = s?.method ? METHOD_WITH[s.method] : undefined
  const line = quick ? `Locked until ${clockAt(s!.quickUntil!)}`
    : state === 'locked' ? (how ? `Unlocks with ${how}` : '')
    : state === 'unlocked' ? (left ? `Locks again in ${span(left)}` : 'Unlocked for now')
    : state === 'on' ? 'Free outside its hours'
    : ''
  return { state, word: WORD[state], line, icon: ICON[state] }
}

/** Quick Strict is running on the computers: nothing ends it early. */
export const quickOn = (st: StrictSettings, now = Date.now()) => (st.quickUntil ?? 0) > now
const clockAt = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

/** The big status title, in the phone app's words: Off, On, Unlocked. */
export const STATUS_TITLES: Record<StrictState, string> = { off: 'Off', locked: 'On', unlocked: 'Unlocked', on: 'On', unknown: 'Not set up yet' }

/** The line under the status title, as the phone app says it. */
export function statusLine(w: StrictWords, st?: StrictSettings, now = Date.now()): string {
  if (st && quickOn(st, now)) return `Locked until ${clockAt(st.quickUntil!)}. Nothing ends it early.`
  switch (w.state) {
    case 'off': return 'Locks your profiles so they can\u2019t be changed.'
    case 'locked': return st?.method === 'timer' && st.lockedUntil ? `Locked until ${at(st.lockedUntil)}.` : w.line.startsWith('Locked until') ? `${w.line}.` : 'Your profiles are locked.'
    case 'unlocked': return w.line ? `${w.line}.` : ''
    case 'on': return 'Free outside its hours.'
    default: return 'This phone hasn\u2019t reported its Strict Mode yet.'
  }
}

// The unlock methods in the phone app's order and words. Computers have a typing test where phones have the charger.
export const METHODS: { m: StrictMethod; title: string; line: string; icon: IconName }[] = [
  { m: 'cooldown', title: 'Cooldown', line: 'Wait before it unlocks', icon: 'hourglass' },
  { m: 'timer', title: 'Timer', line: 'Locked until a set time', icon: 'timer' },
  { m: 'pin', title: 'PIN', line: 'Someone else keeps the PIN', icon: 'dialpad' },
  { m: 'typing', title: 'Typing test', line: 'Type out random words to unlock', icon: 'keyboard' },
  { m: 'partner', title: 'A partner', line: 'You ask, a partner allows it', icon: 'group' },
]
/** A phone's methods, set from a computer (a PIN is only ever chosen on the phone itself). */
export const PHONE_METHODS: { m: 'cooldown' | 'timer' | 'charger' | 'partner'; title: string; line: string; icon: IconName }[] = [
  { m: 'cooldown', title: 'Cooldown', line: 'Wait before it unlocks', icon: 'hourglass' },
  { m: 'timer', title: 'Timer', line: 'Locked for a set time', icon: 'timer' },
  { m: 'charger', title: 'Charger', line: 'Unlocks only while charging', icon: 'charging' },
  { m: 'partner', title: 'A partner', line: 'You ask, a partner allows it', icon: 'group' },
]
export const TIMER_CHOICES = [60, 120, 240, 480, 1440]
/** Quick Strict lengths, as on the phone's block screen. */
export const QUICK_CHOICES = [5, 15, 60]
/** "15 min", "1 hour", "1 h 30 min" (the phone's words). */
export function lengthWords(m: number): string {
  const h = Math.floor(m / 60), r = m % 60
  return h === 0 ? `${r} min` : r === 0 ? (h === 1 ? '1 hour' : `${h} hours`) : `${h} h ${r} min`
}
export const WAIT_CHOICES = [1, 5, 10, 15, 30, 60]
export const TYPING_CHOICES = [15, 30, 50, 100]
export const AFTER_UNLOCK = 'After that, you can unlock for 15 or 30 minutes, or turn Strict Mode off.'
export const PARTNER_LINE = 'You ask to unlock for 15 or 30 minutes, or to turn it off. They say yes in Gatekeeper or from their phone.'

/**
 * What a computer's Strict Mode stops, said like the phone app's "When it's on, you can't". Like a phone, it keeps
 * every block it has: a change made on another device can add blocks here, never take them away.
 */
export const pcKeeps = (name = 'this computer') => [
  `Let ${name} drop a rule or a profile`,
  `Quit Gatekeeper, sign out or remove ${name}`,
  'Change these settings',
]
export const PC_KEEPS = pcKeeps()
/** What the old Strict Mode for every computer stops (the database refuses these from any device). */
export const LEGACY_KEEPS = [
  'Turn off a profile or loosen its rules',
  'Change your categories',
  'Remove a device or sign out',
  'Change these settings',
]
/** The phone app's own list. */
export const PHONE_KEEPS = [
  'Let this phone drop a rule or a profile',
  'Get around blocking in Settings',
  'Change these settings',
]
export const KEEPS_TITLE = 'When it\u2019s on, you can\u2019t'

/** What turning it on means, in one sentence ("To unlock, you'll wait 15 minutes."). */
export function confirmLine(d: StrictSettings): string {
  if (d.method === 'timer') return `It stays locked until ${d.lockedUntil ? new Date(d.lockedUntil).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : 'the time you pick'}, and it can’t end early.`
  return d.method === 'partner' ? 'Unlocking will need a partner\u2019s OK.' : d.method === 'pin' ? 'Unlocking will need the PIN.'
    : d.method === 'typing' ? `Unlocking will take typing ${d.typingWords ?? 30} random words.` : `Unlocking will take a wait of ${d.cooldownMinutes ?? 15} minutes.`
}

/** The device list's one line on what Strict Mode is. */
export const STRICT_INTRO = 'Strict Mode keeps your blocks in place. Turning it off takes a step you choose, like a cooldown. Each device has its own, and a browser goes with the computer it\u2019s on.'
