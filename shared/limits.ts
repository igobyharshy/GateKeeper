/**
 * Count limits outside the phone: Opens a day, Scrolls a day and Only allow this profile's apps,
 * for browsers (the extension) and, for opens, Windows apps. The phone counts the same way on its
 * own; each device keeps its own count, so a profile's 30 scrolls allow 30 on each.
 *
 * Opens a day: the next open after the limit is blocked; an app or site already open stays open.
 * Reels a day and Posts a day (Build 53, as on the phone): each Reel or Short, and each post, that
 * stays on screen 1.5 s counts once a day, each against its own limit. Scrolls a day (Build 50) counts
 * both together, for profiles that still have it. At a limit the profile's sites are blocked until
 * the reset. Pure logic, no browser or Win32 calls.
 */
import { inSchedule, nextReset, periodStart, scheduleEnds } from './engine'
import { normalizeBlockConfig, type BlockSet, type BlockSetConfig } from './model'
import { anyRuleMatches, type Subject } from './rules'

export type CountKind = 'opens' | 'scrolls' | 'reels' | 'posts'
/** What one counted item is: a Reel or Short, or a post in a feed or opened on its own. */
export type SeenKind = 'reel' | 'post'
/** The limits a seen item counts toward. */
const SEEN_KINDS: Record<SeenKind, CountKind[]> = { reel: ['reels', 'scrolls'], post: ['posts', 'scrolls'] }
const SCROLL_KINDS: CountKind[] = ['reels', 'posts', 'scrolls']

/** Back within this long counts as the same open (a quick look at another tab or window). */
export const SAME_OPEN_MS = 60_000

const DAY = 86_400_000

export function countKey(setId: string, kind: CountKind, resetMinute: number, now: Date): string {
  return `${setId}#${kind}@${periodStart(resetMinute, now)}`
}

/**
 * The profile's limit of this kind (0 = none). 'scrolls' is Reels and posts counted together: while it's
 * set, the separate Reels and posts limits are kept (turning it off brings them back) but don't apply.
 */
export function countLimit(c: BlockSetConfig, kind: CountKind): number {
  const p = c.phone
  if (!p) return 0
  if ((kind === 'reels' || kind === 'posts') && (p.scrolls ?? 0) > 0) return 0
  return Math.max(0, p[kind] ?? 0)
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
  if (h.kind === 'scrolls') return `${h.limit} Reels and posts a day, all used`
  if (h.kind === 'reels') return `${h.limit} ${h.limit === 1 ? 'Reel' : 'Reels'} a day, all used`
  if (h.kind === 'posts') return `${h.limit} ${h.limit === 1 ? 'post' : 'posts'} a day, all used`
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

/**
 * One Reel or post stayed on screen on this subject: counts it toward every matching profile's Reels,
 * posts or scrolls limit. True when any profile counted it.
 */
export function registerScroll(sets: BlockSet[], s: Subject, counts: Record<string, number>, now: Date, kind: SeenKind = 'post'): boolean {
  let any = false
  for (const { set, c } of live(sets, s, now)) {
    for (const k of SEEN_KINDS[kind]) {
      if (!countLimit(c, k)) continue
      const key = countKey(set.id, k, c.resetMinute, now)
      counts[key] = (counts[key] ?? 0) + 1
      any = true
    }
  }
  return any
}

/** Does a Reels, posts or scrolls limit apply to this subject right now? */
export function scrollsCounted(sets: BlockSet[], s: Subject, now: Date): boolean {
  return live(sets, s, now).some(({ c }) => SCROLL_KINDS.some((k) => countLimit(c, k) > 0))
}

/** Blocked because its Reels, posts or scrolls are used up. */
export function scrollsBlocked(sets: BlockSet[], s: Subject, counts: Record<string, number>, now: Date): CountHit | null {
  for (const { set, c } of live(sets, s, now)) {
    for (const kind of SCROLL_KINDS) {
      const limit = countLimit(c, kind)
      if (!limit) continue
      const used = counts[countKey(set.id, kind, c.resetMinute, now)] ?? 0
      if (used >= limit) return { set, kind, used, limit, until: until(c, now) }
    }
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
 * a Reddit post, a Threads post, a Facebook post or reel. Null for anything else (feeds count from the page, see the extension's content script).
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
  if ((host === 'threads.com' || host === 'threads.net') && (m = p.match(/^\/@[\w.]+\/post\/([\w-]+)/))) return `th:${m[1]}`
  if (host === 'facebook.com') {
    if ((m = p.match(/^\/reel\/(\d+)/))) return `fb:reel:${m[1]}`
    if ((m = p.match(/^\/[\w.]+\/posts\/([\w-]+)/))) return `fb:${m[1]}`
    const story = u.searchParams.get('story_fbid')
    if (p.startsWith('/permalink.php') && story) return `fb:${story}`
  }
  return null
}

/** What's left of a limit, for the float timer ("18 Reels left"). */
export interface CountLeft { kind: CountKind; left: number; used: number; limit: number; set: BlockSet }

/**
 * The closest limit of [kind] on this subject ("12 left"), from profiles whose "Show what's left" is
 * on; null when none. Scrolls (both together) stand in where a profile still has them.
 */
export function countLeft(sets: BlockSet[], s: Subject, counts: Record<string, number>, now: Date, kind: CountKind): CountLeft | null {
  let best: CountLeft | null = null
  for (const { set, c } of live(sets, s, now)) {
    const limit = countLimit(c, kind)
    if (!limit || c.phone?.counter === false) continue
    const used = counts[countKey(set.id, kind, c.resetMinute, now)] ?? 0
    const left = Math.max(0, limit - used)
    if (!best || left < best.left) best = { kind, left, used, limit, set }
  }
  return best
}

/** The closest scroll limit on this subject (Reels and posts together); null when none or its counter is off. */
export function scrollsLeft(sets: BlockSet[], s: Subject, counts: Record<string, number>, now: Date): { left: number; limit: number; set: BlockSet } | null {
  return countLeft(sets, s, counts, now, 'scrolls')
}

/** Whether an item counted from its address is a Reel or Short ('reel') or a post. */
export function seenKindOf(item: string, url: string): SeenKind {
  if (item.startsWith('yt:')) return 'reel'
  if (item.startsWith('ig:') && /\/reels?\//.test(url)) return 'reel'
  if (item.startsWith('fb:reel:')) return 'reel'
  return 'post'
}
