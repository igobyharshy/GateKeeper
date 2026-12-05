/**
 * Block-set engine: schedules, allowance periods and verdicts. Pure functions, no browser APIs,
 * shared by the browser extension and the Windows app (Build 24),
 * so they can be tested in Node.
 */
import { anyRuleMatches, type Subject } from './rules'
import { normalizeBlockConfig, type BlockSet, type BlockSetConfig } from './model'

const DAY = 86_400_000

/** Monday = 0 … Sunday = 6, like the config's `days`. */
export function dayIndex(d: Date): number {
  return (d.getDay() + 6) % 7
}

export function minuteOf(d: Date): number {
  return d.getHours() * 60 + d.getMinutes()
}

function at(base: Date, minute: number, dayOffset = 0): Date {
  const d = new Date(base)
  d.setDate(d.getDate() + dayOffset)
  d.setHours(Math.floor(minute / 60), minute % 60, 0, 0)
  return d
}

/** Is the block set's schedule on right now? Overnight windows (22:00–06:00) belong to the day they start. */
export function inSchedule(c: BlockSetConfig, now: Date): boolean {
  const m = minuteOf(now)
  const today = dayIndex(now)
  if (c.from === c.to) return !!c.days[today]
  if (c.from < c.to) return c.days[today] && m >= c.from && m < c.to
  // Overnight.
  if (m >= c.from) return c.days[today]
  if (m < c.to) return c.days[(today + 6) % 7]
  return false
}

/** When the schedule turns off next (ms), or null if it's on all the time. */
export function scheduleEnds(c: BlockSetConfig, now: Date): number | null {
  if (!inSchedule(c, now)) return now.getTime()
  if (c.from === c.to) {
    // All day: runs until the first day that's off.
    for (let i = 1; i <= 7; i++) {
      const d = at(now, 0, i)
      if (!c.days[dayIndex(d)]) return d.getTime()
    }
    return null
  }
  const m = minuteOf(now)
  if (c.from < c.to) return at(now, c.to).getTime()
  return (m >= c.from ? at(now, c.to, 1) : at(now, c.to)).getTime()
}

/** Start (ms) of the allowance period that contains `now`. */
export function periodStart(resetMinute: number, now: Date): number {
  const r = at(now, resetMinute)
  return (r.getTime() <= now.getTime() ? r : at(now, resetMinute, -1)).getTime()
}

export function nextReset(resetMinute: number, now: Date): number {
  return periodStart(resetMinute, now) + DAY
}

export function usageKey(setId: string, resetMinute: number, now: Date): string {
  return `${setId}@${periodStart(resetMinute, now)}`
}

export interface Verdict {
  set: BlockSet
  config: BlockSetConfig
  usedS: number
  allowS: number
  blocked: boolean
  /** When it stops being blocked (ms); null = not until you change the set. */
  until: number | null
}

/** Does this enabled block set apply to the subject (matching, not allow-listed)? Ignores the schedule. */
export function setMatches(set: BlockSet, s: Subject): boolean {
  if (!set.enabled) return false
  const c = normalizeBlockConfig(set.config)
  return !!anyRuleMatches(c.block, s) && !anyRuleMatches(c.allow, s)
}

/** Verdicts for every block set that applies to the subject right now. */
export function evaluate(sets: BlockSet[], s: Subject, usage: Record<string, number>, now: Date): Verdict[] {
  const out: Verdict[] = []
  for (const set of sets) {
    if (!setMatches(set, s)) continue
    const c = normalizeBlockConfig(set.config)
    if (!inSchedule(c, now)) continue
    const allowS = Math.max(0, c.allowanceMinutes) * 60
    const usedS = usage[usageKey(set.id, c.resetMinute, now)] ?? 0
    const blocked = usedS >= allowS
    let until: number | null = null
    if (blocked) {
      const end = scheduleEnds(c, now)
      // With an allowance, it comes back at the next reset; the schedule may end sooner.
      const reset = allowS > 0 ? nextReset(c.resetMinute, now) : null
      until = end == null ? reset : reset == null ? end : Math.min(end, reset)
    }
    out.push({ set, config: c, usedS, allowS, blocked, until })
  }
  return out
}

/** Status of a block set for the popup, regardless of the current page. */
export function setStatus(set: BlockSet, usage: Record<string, number>, now: Date): { on: boolean; leftS: number; allowS: number } {
  const c = normalizeBlockConfig(set.config)
  const allowS = Math.max(0, c.allowanceMinutes) * 60
  const used = usage[usageKey(set.id, c.resetMinute, now)] ?? 0
  return { on: set.enabled && inSchedule(c, now), leftS: Math.max(0, allowS - used), allowS }
}

/** Drops usage counters from periods older than two days. */
export function pruneUsage(usage: Record<string, number>, now: number): Record<string, number> {
  const out: Record<string, number> = {}
  for (const [k, v] of Object.entries(usage)) {
    const start = Number(k.split('@')[1])
    if (now - start < 2 * DAY) out[k] = v
  }
  return out
}
