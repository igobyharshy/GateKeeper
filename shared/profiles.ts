/**
 * Blocking profiles on the phone (Build 38): archive, the 10-second pause, and the plain lines that
 * say when a profile blocks. Pure functions, shared by the web app and its tests.
 *
 * Archive needs no new column: an archived profile is `enabled = false` with `config.archived`,
 * so every device that only reads `enabled` simply sees a profile that is off.
 */
import type { BlockSetConfig } from './model'

interface ProfileLike { enabled: boolean; config: BlockSetConfig; created_at?: string }

export const isArchived = (b: { config: BlockSetConfig }) => !!b.config?.archived

/** The row change that archives [b]: off, and remembers whether it was on. */
export function archivePatch(b: ProfileLike, now = Date.now()): { enabled: false; config: BlockSetConfig } {
  return { enabled: false, config: { ...b.config, archived: { at: now, wasOn: b.enabled } } }
}

/** The row change that restores [b] as it was before it was archived. */
export function restorePatch(b: ProfileLike): { enabled: boolean; config: BlockSetConfig } {
  const { archived, ...config } = b.config
  return { enabled: archived?.wasOn ?? false, config }
}

/** How long the pause before loosening a profile lasts. */
export const PAUSE_SECONDS = 10
/** A profile this new is still being set up: no pause. */
export const FRESH_MS = 10 * 60_000

/** Whether the 10-second pause is on (it is unless turned off; stored with the other protection settings). */
export function pauseOn(protection: { pause?: boolean } | null | undefined): boolean {
  return protection?.pause !== false
}

/**
 * Whether opening [b] (or turning it off, archiving or deleting it) waits for the pause first.
 * Never while Strict Mode is locked (Strict Mode already decides what can change), never for a
 * profile that blocks nothing right now (off or archived), never for one made in the last 10 minutes,
 * and never once the person has turned the pause off ([pauseOff]).
 */
export function pauseNeeded(b: ProfileLike, opts: { locked: boolean; now?: number; pauseOff?: boolean }): boolean {
  if (opts.pauseOff || opts.locked || !b.enabled || isArchived(b)) return false
  const made = b.created_at ? Date.parse(b.created_at) : NaN
  return !(Number.isFinite(made) && (opts.now ?? Date.now()) - made < FRESH_MS)
}

/** "9 AM", "9:30 PM". */
export function clockShort(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24
  const m = minutes % 60
  const h12 = h % 12 || 12
  return `${h12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'AM' : 'PM'}`
}

const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

/** "Every day", "Weekdays", "Weekends", "Mon, Wed, Fri", "No days". */
export function daysLine(days: boolean[]): string {
  if (days.every(Boolean)) return 'Every day'
  if (days.slice(0, 5).every(Boolean) && !days[5] && !days[6]) return 'Weekdays'
  if (!days.slice(0, 5).some(Boolean) && days[5] && days[6]) return 'Weekends'
  return days.map((on, i) => (on ? DAY_NAMES[i] : '')).filter(Boolean).join(', ') || 'No days'
}

/**
 * When a profile blocks, in a few plain words: "All day, every day", "Weekdays, 9 AM–6 PM",
 * "30 min a day · Every day".
 */
export function whenLine(c: BlockSetConfig): string {
  const days = daysLine(c.days)
  const allDay = c.from === c.to
  const lower = /^(Every day|Weekdays|Weekends)$/.test(days) ? days.toLowerCase() : days
  const time = allDay ? (c.allowanceMinutes > 0 ? days : `All day, ${lower}`) : `${days}, ${clockShort(c.from)}–${clockShort(c.to)}`
  return c.allowanceMinutes > 0 ? `${c.allowanceMinutes} min a day · ${time}` : time
}

/** "1 rule", "23 rules"; with phone sections and every website when the profile has them. */
export function contentsLine(c: BlockSetConfig): string {
  const n = c.block.length
  const sections = c.phone?.sections?.length ?? 0
  const parts: string[] = []
  if (n || (!sections && !c.phone?.allSites)) parts.push(`${n} rule${n === 1 ? '' : 's'}`)
  if (sections) parts.push(`${sections} app section${sections === 1 ? '' : 's'}`)
  if (c.phone?.allSites) parts.push('every website')
  return parts.join(' · ')
}

/** A profile's sub-line in the list: what it holds, then when it blocks (or Off / Archived). */
export function profileLine(b: ProfileLike): string {
  const what = contentsLine(b.config)
  if (isArchived(b)) return `${what} · Archived`
  return `${what} · ${b.enabled ? whenLine(b.config) : 'Off'}`
}

/** "Copy of Work hours", "Copy of Work hours 2"… not taken by [names]. */
export function copyName(name: string, names: Iterable<string>): string {
  const taken = new Set(names)
  const base = `Copy of ${name}`
  let n = base
  for (let i = 2; taken.has(n); i++) n = `${base} ${i}`
  return n
}

/**
 * A profile limited to some devices (config.devices) applies only there. [ids]: this device's id,
 * and for a browser also its computer's (a computer chosen covers the browsers on it).
 */
export const onDevice = (c: { devices?: string[] } | null | undefined, ids: (string | null | undefined)[]) =>
  !c?.devices?.length || ids.some((id) => !!id && c.devices!.includes(id))

/** The profiles as this device runs them: one meant for other devices only counts as off here. */
export function forDevice<T extends { enabled: boolean; config: BlockSetConfig }>(sets: T[], ids: (string | null | undefined)[]): (T & { elsewhere?: boolean })[] {
  return sets.map((s) => (onDevice(s.config, ids) ? s : { ...s, enabled: false, elsewhere: true }))
}
