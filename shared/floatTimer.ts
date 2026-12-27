/**
 * The float timer on a computer (Build 53): the phone's two dark pills (app/…/timer/FloatingTimerChip.kt)
 * for browsers and Windows apps. Pure logic, so the extension, the Windows app, the dashboard's preview
 * and the tests all draw the same thing.
 *
 * - The timer pill: today's time on the site or in the app ("0:08:42"), or what's left of a profile's
 *   daily limit ("21m left"). Its dot runs green → amber → red toward the limit, or toward 30 minutes.
 * - The count pill: Reels (Shorts on YouTube) while one is on screen, posts in feeds, each counted once
 *   a day after 1.5 s on screen. With a profile's limit and "Show what's left": "18 Reels left".
 *
 * Settings for browsers are the account's (settings.tracking.floatTimer, the same in every browser);
 * the Windows app keeps its own (desktop/src/flow.ts), as the phone does.
 */

export type FloatSites = 'all' | 'limited'
export type FloatTime = 'today' | 'left'
/** Which counts the second pill shows: Reels and posts, only Reels (posts where a profile limits them), or none. */
export type FloatCounts = 'always' | 'limit' | 'never'
export type FloatCorner = 'br' | 'bl' | 'tr' | 'tl'

export interface FloatPrefs {
  on: boolean
  /** Every site, or only sites with a daily limit or a Reels or posts limit. */
  sites: FloatSites
  time: FloatTime
  counts: FloatCounts
  format: 'clock' | 'words'
  /** 30–100 (%). */
  opacity: number
  /** 80–140 (%). */
  size: number
  corner: FloatCorner
  /** Minutes "Hide for a while" hides it. */
  hide: number
  /** Sites it never shows on ("Never on this site"). */
  hidden: string[]
}

export const FLOAT_DEFAULTS: FloatPrefs = { on: true, sites: 'all', time: 'left', counts: 'always', format: 'clock', opacity: 100, size: 100, corner: 'br', hide: 15, hidden: [] }

/** Settings as stored, with anything missing or out of range put right. */
export function floatPrefs(raw: unknown): FloatPrefs {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Partial<FloatPrefs>
  const pick = <T extends string>(v: unknown, ok: readonly T[], d: T): T => (ok.includes(v as T) ? (v as T) : d)
  const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : d)
  return {
    on: typeof o.on === 'boolean' ? o.on : FLOAT_DEFAULTS.on,
    sites: pick(o.sites, ['all', 'limited'] as const, FLOAT_DEFAULTS.sites),
    time: pick(o.time, ['today', 'left'] as const, FLOAT_DEFAULTS.time),
    counts: pick(o.counts, ['always', 'limit', 'never'] as const, FLOAT_DEFAULTS.counts),
    format: pick(o.format, ['clock', 'words'] as const, FLOAT_DEFAULTS.format),
    opacity: num(o.opacity, 30, 100, FLOAT_DEFAULTS.opacity),
    size: num(o.size, 80, 140, FLOAT_DEFAULTS.size),
    corner: pick(o.corner, ['br', 'bl', 'tr', 'tl'] as const, FLOAT_DEFAULTS.corner),
    hide: num(o.hide, 1, 120, FLOAT_DEFAULTS.hide),
    hidden: Array.isArray(o.hidden) ? o.hidden.filter((x): x is string => typeof x === 'string').slice(0, 500) : [],
  }
}

/** "0:08:42" or "8m 42s"; an hour and more: "1:08:42" or "1h 8m". */
export function clockText(seconds: number, format: FloatPrefs['format']): string {
  const s = Math.max(0, Math.floor(seconds))
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60
  if (format === 'clock') return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`
  if (h) return m ? `${h}h ${m}m` : `${h}h`
  return m ? `${m}m ${r}s` : `${r}s`
}

/** "21 minutes", "1 hour 5 minutes", for screen readers. */
export function spokenTime(seconds: number): string {
  const m = Math.max(0, Math.round(seconds / 60)), h = Math.floor(m / 60), r = m % 60
  const mins = `${r} ${r === 1 ? 'minute' : 'minutes'}`
  if (!h) return m < 1 ? 'less than a minute' : mins
  return `${h} ${h === 1 ? 'hour' : 'hours'}${r ? ` ${mins}` : ''}`
}

/** Without a limit, the dot is red after this long on a site today (as the phone's 30-minute check). */
export const FLOAT_RED_S = 30 * 60

export type CountWhat = 'reels' | 'posts' | 'scrolls'

/** A limit's state, as shared/limits.ts countLeft gives it. */
export interface LimitLeft { left: number; limit: number; set: string }

export interface FloatInput {
  prefs: FloatPrefs
  /** The site ("reddit.com") or the app's name. */
  where: string
  /** Seconds on it today, up to now. */
  todayS: number
  /** The closest daily allowance on it: seconds allowed and used today, and its profile. */
  allowance: { allowS: number; usedS: number; set: string } | null
  /** A Reel or Short is on screen now. */
  reelHere: boolean
  /** Posts are counted here (a feed or a post page on a site whose posts count). */
  postsHere: boolean
  /** Today's counts on this site. */
  seen: { reels: number; posts: number }
  /** What's left of the closest Reels, posts and scrolls limits whose counter is on. */
  left: Partial<Record<CountWhat, LimitLeft>>
  /** Hidden for a while, or in full screen: nothing shows. */
  paused?: boolean
  /** YouTube calls its Reels Shorts. */
  reelWord?: { one: string; many: string }
}

/** The time in big figures, and "left" beside it, softer, when it counts down. */
export interface TimerFace { text: string; word: string; frac: number; seconds: number }
export interface CountFace { number: string; word: string; icon: 'reels' | 'posts'; frac: number | null }
export interface FloatView { timer: TimerFace | null; count: CountFace | null; spoken: string; set: string | null }

const REELS = { one: 'Reel', many: 'Reels' }

/** What the pills show on this site now; null when nothing shows. */
export function floatView(i: FloatInput): FloatView | null {
  const p = i.prefs
  if (!p.on || i.paused || p.hidden.includes(i.where)) return null
  const reel = i.reelWord ?? REELS
  const word = (what: CountWhat, n: number) => (what === 'reels' ? (n === 1 ? reel.one : reel.many) : what === 'posts' ? (n === 1 ? 'post' : 'posts') : n === 1 ? 'Reel or post' : 'Reels and posts')

  // The count: Reels while one is on screen; a scrolls limit; posts in feeds.
  let count: CountFace | null = null
  let countSpoken = ''
  let countSet: string | null = null
  const face = (what: CountWhat, n: number) => {
    const l = i.left[what]
    if (l) {
      count = { number: String(l.left), word: what === 'scrolls' ? 'left' : `${word(what, l.left)} left`, icon: what === 'reels' ? 'reels' : 'posts', frac: (l.limit - l.left) / l.limit }
      countSpoken = `${l.left} ${word(what, l.left)} left today`
      countSet = l.set
    } else {
      count = { number: String(n), word: word(what, n), icon: what === 'reels' ? 'reels' : 'posts', frac: null }
      countSpoken = `${n} ${word(what, n)} today`
    }
  }
  if (p.counts !== 'never') {
    if (i.reelHere) face(i.left.reels || !i.left.scrolls ? 'reels' : 'scrolls', i.seen.reels)
    else if (i.left.scrolls) face('scrolls', i.seen.reels + i.seen.posts)
    else if (i.postsHere && (p.counts === 'always' || i.left.posts)) face('posts', i.seen.posts)
  }

  // The time: what's left of a limit, or today's time here.
  const a = i.allowance
  const limited = !!a || !!i.left.reels || !!i.left.posts || !!i.left.scrolls
  if (p.sites === 'limited' && !limited) return null
  let timer: TimerFace | null
  let timeSpoken: string
  if (a && p.time === 'left') {
    const left = Math.max(0, a.allowS - a.usedS)
    timer = { text: clockText(left, p.format), word: 'left', frac: Math.min(1, a.usedS / a.allowS), seconds: left }
    timeSpoken = `${spokenTime(left)} left on ${i.where} today`
  } else {
    timer = { text: clockText(i.todayS, p.format), word: '', frac: Math.min(1, a ? a.usedS / a.allowS : i.todayS / FLOAT_RED_S), seconds: Math.max(0, Math.floor(i.todayS)) }
    timeSpoken = `${spokenTime(i.todayS)} on ${i.where} today${a ? `, ${spokenTime(Math.max(0, a.allowS - a.usedS))} left` : ''}`
  }
  return { timer, count, spoken: [timeSpoken, countSpoken].filter(Boolean).join('. '), set: a?.set ?? countSet }
}
