/**
 * Count limits outside the phone: Opens a day, Scrolls a day and Only allow this profile's apps,
 * for browsers (the extension) and, for opens, Windows apps. The phone counts the same way on its
 * own; each device keeps its own count, so a profile's 30 scrolls allow 30 on each.
 *
 * Opens a day: the next open after the limit is blocked; an app or site already open stays open.
 * Scrolls a day: each post, Reel or Short that reaches the screen counts once a day; at the limit
 * the profile's sites are blocked until the reset. Pure logic, no browser or Win32 calls.
 */
import { inSchedule, nextReset, periodStart, scheduleEnds } from './engine'
import { normalizeBlockConfig, type BlockSet, type BlockSetConfig } from './model'
import { anyRuleMatches, type Subject } from './rules'

export type CountKind = 'opens' | 'scrolls'

/** Back within this long counts as the same open (a quick look at another tab or window). */
export const SAME_OPEN_MS = 60_000

const DAY = 86_400_000

export function countKey(setId: string, kind: CountKind, resetMinute: number, now: Date): string {
  return `${setId}#${kind}@${periodStart(resetMinute, now)}`
}

/** The profile's limit of this kind (0 = none). Older profiles' Reels or posts limits count as scrolls. */
export function countLimit(c: BlockSetConfig, kind: CountKind): number {
  const p = c.phone
  if (!p) return 0
  if (kind === 'opens') return Math.max(0, p.opens ?? 0)
  if ((p.scrolls ?? 0) > 0) return p.scrolls!
  const old = [p.reels ?? 0, p.posts ?? 0].filter((n) => n > 0)
  return old.length ? Math.min(...old) : 0
}

export interface CountHit {
  set: BlockSet
  kind: CountKind | 'allowOnly'
  used: number
  limit: number
  /** When it opens again (ms); null = whenever the profile is on. */
  until: number | null
}

/** The block page's "What matched" line. */
export function countWords(h: CountHit): string {
  if (h.kind === 'opens') return `${h.limit} ${h.limit === 1 ? 'open' : 'opens'} a day, all used`
  if (h.kind === 'scrolls') return `${h.limit} ${h.limit === 1 ? 'scroll' : 'scrolls'} a day, all used`
  return 'Only this profile’s sites and apps are allowed'
}

function until(c: BlockSetConfig, now: Date): number | null {
  const end = scheduleEnds(c, now)
  const reset = nextReset(c.resetMinute, now)
  return end == null ? reset : Math.min(end, reset)
}

/** Profiles on right now that this subject belongs to (matches, not allowed), with their config. */
function live(sets: BlockSet[], s: Subject, now: Date): { set: BlockSet; c: BlockSetConfig }[] {
  const out: { set: BlockSet; c: BlockSetConfig }[] = []
  for (const set of sets) {
    if (!set.enabled) continue
    const c = normalizeBlockConfig(set.config)
    if (!inSchedule(c, now) || !anyRuleMatches(c.block, s) || anyRuleMatches(c.allow, s)) continue
    out.push({ set, c })
  }
  return out
}

/**
 * An open of this subject. `lastIn` holds when each profile was last in front (ms). Returns the
 * profile that blocks it when its opens are used up; otherwise counts the open and returns null.
 * Mutates `counts` and `lastIn`.
 */
export function registerOpen(sets: BlockSet[], s: Subject, counts: Record<string, number>, lastIn: Record<string, number>, now: Date): CountHit | null {
  const t = now.getTime()
  for (const { set, c } of live(sets, s, now)) {
    const limit = countLimit(c, 'opens')
    if (!limit) continue
    const fresh = t - (lastIn[set.id] ?? 0) > SAME_OPEN_MS
    const k = countKey(set.id, 'opens', c.resetMinute, now)
    const used = counts[k] ?? 0
    if (fresh && used >= limit) return { set, kind: 'opens', used, limit, until: until(c, now) }
  }
  for (const { set, c } of live(sets, s, now)) {
    if (!countLimit(c, 'opens')) continue
    if (t - (lastIn[set.id] ?? 0) > SAME_OPEN_MS) {
      const k = countKey(set.id, 'opens', c.resetMinute, now)
      counts[k] = (counts[k] ?? 0) + 1
    }
    lastIn[set.id] = t
  }
  return null
}

/** Still in front: keeps each matching profile's open going. Mutates `lastIn`. */
export function stillIn(sets: BlockSet[], s: Subject, lastIn: Record<string, number>, now: Date) {
  for (const { set, c } of live(sets, s, now)) if (countLimit(c, 'opens')) lastIn[set.id] = now.getTime()
}

/** One post, Reel or Short reached the screen on this subject: counts it for every profile with a scroll limit. */
export function registerScroll(sets: BlockSet[], s: Subject, counts: Record<string, number>, now: Date): boolean {
  let any = false
  for (const { set, c } of live(sets, s, now)) {
    if (!countLimit(c, 'scrolls')) continue
    const k = countKey(set.id, 'scrolls', c.resetMinute, now)
    counts[k] = (counts[k] ?? 0) + 1
    any = true
  }
  return any
}

/** Does a scroll limit apply to this subject right now (so the page should count)? */
export function scrollsCounted(sets: BlockSet[], s: Subject, now: Date): boolean {
  return live(sets, s, now).some(({ c }) => countLimit(c, 'scrolls') > 0)
}

/** Blocked because its scrolls are used up. */
export function scrollsBlocked(sets: BlockSet[], s: Subject, counts: Record<string, number>, now: Date): CountHit | null {
  for (const { set, c } of live(sets, s, now)) {
    const limit = countLimit(c, 'scrolls')
    if (!limit) continue
    const used = counts[countKey(set.id, 'scrolls', c.resetMinute, now)] ?? 0
    if (used >= limit) return { set, kind: 'scrolls', used, limit, until: until(c, now) }
  }
  return null
}

/**
 * Only allow this profile's apps, in a browser: while a profile with it is on, any site outside that
 * profile's rules is blocked. The caller leaves out Gatekeeper itself and the browser's own pages.
 */
export function allowOnlyBlocked(sets: BlockSet[], s: Subject, now: Date): CountHit | null {
  for (const set of sets) {
    if (!set.enabled) continue
    const c = normalizeBlockConfig(set.config)
    // Only a profile with sites of its own: one with only phone apps would leave nothing open here.
    if (!c.phone?.allowOnly || !inSchedule(c, now) || !c.block.some((r) => r.field !== 'app')) continue
    if (anyRuleMatches(c.block, s) || anyRuleMatches(c.allow, s)) continue
    return { set, kind: 'allowOnly', used: 0, limit: 0, until: scheduleEnds(c, now) }
  }
  return null
}

/** Drops counts from periods older than two days. */
export function pruneCounts(counts: Record<string, number>, now: number): Record<string, number> {
  const out: Record<string, number> = {}
  for (const [k, v] of Object.entries(counts)) if (now - Number(k.split('@')[1]) < 2 * DAY) out[k] = v
  return out
}

/**
 * What counts as one scroll, from a page's address: a Short, a Reel, an Instagram post, an X post,
 * a Reddit post. Null for anything else (feeds count from the page, see the extension's content script).
 */
export function scrollItemOf(url: string): string | null {
  let u: URL
  try { u = new URL(url) } catch { return null }
  const host = u.hostname.replace(/^(www|m|mobile)\./, '')
  const p = u.pathname
  let m: RegExpMatchArray | null
  if (host === 'youtube.com' && (m = p.match(/^\/shorts\/([\w-]{6,})/))) return `yt:${m[1]}`
  if (host === 'instagram.com' && (m = p.match(/^\/(?:reels?|p)\/([\w-]+)/))) return `ig:${m[1]}`
  if ((host === 'x.com' || host === 'twitter.com') && (m = p.match(/^\/[\w]+\/status\/(\d+)/))) return `x:${m[1]}`
  if (host === 'reddit.com' && (m = p.match(/\/comments\/([a-z0-9]+)/i))) return `rd:${m[1]}`
  return null
}

/** The closest scroll limit on this subject, for the flow timer ("12 scrolls left"); null when none or its counter is off. */
export function scrollsLeft(sets: BlockSet[], s: Subject, counts: Record<string, number>, now: Date): { left: number; limit: number; set: BlockSet } | null {
  let best: { left: number; limit: number; set: BlockSet } | null = null
  for (const { set, c } of live(sets, s, now)) {
    const limit = countLimit(c, 'scrolls')
    if (!limit || c.phone?.counter === false) continue
    const left = Math.max(0, limit - (counts[countKey(set.id, 'scrolls', c.resetMinute, now)] ?? 0))
    if (!best || left < best.left) best = { left, limit, set }
  }
  return best
}
