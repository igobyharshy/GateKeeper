/**
 * Turns usage rows into what the reports show: category time (ActivityWatch-style tree), time
 * per device and app with the titles inside, how well each day went (0–100, 0–5 stars) and a
 * level from the last 7 days (Your Hour's ladder).
 *
 * Categories carry a personal rating from 0 (pure brain rot) to 10 (great use of time). Time in
 * low-rated categories eats a daily budget; time rated 6+ doesn't count as screen time at all.
 */
import type { Category, Device, Goals, UsageRow } from './model'
import { ruleMatches, specificity, type Subject } from './rules'

export const UNCATEGORIZED = '__uncategorized__'
export const NEUTRAL = 5

// Browsers ------------------------------------------------------------------------------------

/** Which browser a PC window belongs to, in the same words the extension uses for `app`. */
export function browserOfWindow(app: string): string | null {
  const exe = (app.split(/[\\/]/).pop() ?? app).toLowerCase().replace(/\.exe$/, '')
  if (exe === 'chrome') return 'chrome'
  if (exe === 'msedge') return 'msedge'
  if (exe === 'firefox') return 'firefox'
  if (exe === 'brave') return 'brave'
  if (exe === 'opera' || exe === 'opera_gx') return 'opera'
  if (['vivaldi', 'arc', 'zen', 'chromium', 'thorium', 'yandex'].includes(exe)) return 'chromium'
  return null
}

export function isBrowserWindow(row: Pick<UsageRow, 'source' | 'app'>): boolean {
  return row.source === 'window' && browserOfWindow(row.app) !== null
}

/**
 * Browser windows on the PC are replaced by the extension's per-site detail for the same browser
 * and day. Older extension builds called every Chromium browser "chrome", so "chrome" covers them.
 */
export function dedupeBrowsers(rows: UsageRow[]): UsageRow[] {
  const web = new Set<string>()
  for (const r of rows) if (r.source === 'web') web.add(`${r.day ?? ''}|${r.app}`)
  if (web.size === 0) return rows
  return rows.filter((r) => {
    if (r.source !== 'window') return true
    const b = browserOfWindow(r.app)
    if (!b) return true
    const d = r.day ?? ''
    return !(web.has(`${d}|${b}`) || (b === 'chromium' && web.has(`${d}|chrome`)))
  })
}

// Categories ----------------------------------------------------------------------------------

export function subjectOf(r: UsageRow): Subject {
  return { app: r.app, appName: r.app_name, title: r.title, domain: r.domain, url: r.url ?? r.domain, page: r.title }
}

export interface CategoryIndex {
  byId: Map<string, Category>
  depth: Map<string, number>
  children: Map<string | null, Category[]>
  /** Rating for time nobody categorized. */
  uncategorizedRating: number
}

export function indexCategories(categories: Category[], uncategorizedRating = NEUTRAL): CategoryIndex {
  const byId = new Map(categories.map((c) => [c.id, c]))
  const children = new Map<string | null, Category[]>()
  for (const c of categories) {
    const k = c.parent_id && byId.has(c.parent_id) ? c.parent_id : null
    children.set(k, [...(children.get(k) ?? []), c])
  }
  for (const list of children.values()) list.sort((a, b) => a.position - b.position || a.name.localeCompare(b.name))
  const depth = new Map<string, number>()
  const walk = (parent: string | null, d: number) => {
    for (const c of children.get(parent) ?? []) {
      depth.set(c.id, d)
      walk(c.id, d + 1)
    }
  }
  walk(null, 0)
  return { byId, depth, children, uncategorizedRating }
}

/**
 * The most specific matching rule wins (a title or channel rule beats a whole site, which beats a
 * whole app). Ties go to the deeper category, then the one listed first.
 */
export function categorize(s: Subject, idx: CategoryIndex): string {
  let best: Category | null = null
  let bestKey = [-1, -1, 0]
  for (const c of idx.byId.values()) {
    let spec = -1
    for (const r of c.rules ?? []) if (ruleMatches(r, s)) spec = Math.max(spec, specificity(r))
    if (spec < 0) continue
    const key = [spec, idx.depth.get(c.id) ?? 0, -c.position]
    if (key[0] > bestKey[0] || (key[0] === bestKey[0] && (key[1] > bestKey[1] || (key[1] === bestKey[1] && key[2] > bestKey[2])))) {
      best = c
      bestKey = key
    }
  }
  return best?.id ?? UNCATEGORIZED
}

export function pathOf(categoryId: string, idx: CategoryIndex): Category[] {
  const out: Category[] = []
  let c = idx.byId.get(categoryId)
  while (c && out.length < 20) {
    out.unshift(c)
    c = c.parent_id ? idx.byId.get(c.parent_id) : undefined
  }
  return out
}

/** A category's own rating, else its nearest parent's, else neutral. */
export function ratingOf(categoryId: string, idx: CategoryIndex): number {
  if (categoryId === UNCATEGORIZED) return idx.uncategorizedRating
  const path = pathOf(categoryId, idx)
  for (let i = path.length - 1; i >= 0; i--) if (path[i].rating != null) return path[i].rating!
  return NEUTRAL
}

export interface Band {
  id: 'rot' | 'bad' | 'meh' | 'neutral' | 'okay' | 'good' | 'great'
  name: string
  /** CSS colour (a variable from the theme). */
  color: string
}

const BANDS: Band[] = [
  { id: 'rot', name: 'Brain rot', color: 'var(--r-rot)' },
  { id: 'bad', name: 'Bad', color: 'var(--r-bad)' },
  { id: 'meh', name: 'Meh', color: 'var(--r-meh)' },
  { id: 'neutral', name: 'Neutral', color: 'var(--r-neutral)' },
  { id: 'okay', name: 'Okay', color: 'var(--r-okay)' },
  { id: 'good', name: 'Good', color: 'var(--r-good)' },
  { id: 'great', name: 'Great', color: 'var(--r-great)' },
]

/** 0–1 brain rot, 2–3 bad, 4 meh, 5 neutral, 6 okay, 7–8 good, 9–10 great. */
export function bandOf(rating: number): Band {
  const r = Math.round(rating)
  return BANDS[r <= 1 ? 0 : r <= 3 ? 1 : r === 4 ? 2 : r === 5 ? 3 : r === 6 ? 4 : r <= 8 ? 5 : 6]
}

export const ALL_BANDS = BANDS

// Devices and apps ----------------------------------------------------------------------------

export type DeviceGroup = 'phone' | 'pc'

export function groupOf(kind: string | undefined): DeviceGroup {
  return kind === 'android' ? 'phone' : 'pc'
}

export function prettyApp(app: string, appName: string | null | undefined): string {
  if (appName) return appName
  const base = app.split(/[\\/]/).pop() ?? app
  if (base.includes('.') && !base.toLowerCase().endsWith('.exe')) {
    const last = base.split('.').filter((p) => !['com', 'android', 'app', 'apps', 'google', 'org', 'www', 'mobile'].includes(p)).pop() ?? base
    return last.charAt(0).toUpperCase() + last.slice(1)
  }
  const name = base.replace(/\.exe$/i, '')
  return name.charAt(0).toUpperCase() + name.slice(1)
}

export function browserName(app: string): string {
  return { chrome: 'Chrome', msedge: 'Edge', firefox: 'Firefox', brave: 'Brave', opera: 'Opera', chromium: 'Chromium' }[app] ?? prettyApp(app, null)
}

// Day stats -----------------------------------------------------------------------------------

export interface Item {
  key: string
  /** App name, or the site for browser time. */
  label: string
  source: UsageRow['source']
  app: string
  domain: string | null
  seconds: number
  categoryId: string
  rating: number
  /** Seconds per device. */
  devices: Map<string, number>
  /** Seconds per window / tab title, for "what exactly". */
  titles: Map<string, number>
}

export interface CategoryTime {
  seconds: number
  rating: number
}

export interface DayStats {
  totalS: number
  /** Time in categories rated below 5, weighted by how low (0 counts fully, 4 counts a fifth). */
  lowWeightedS: number
  /** Time in categories rated below 5, unweighted. */
  lowS: number
  /** Time in categories rated 6 or more (not counted as screen time). */
  goodS: number
  /** Seconds per category, including parents (tree totals). */
  byCategory: Map<string, number>
  /** Seconds per rating 0..10. */
  byRating: number[]
  byGroup: Record<DeviceGroup, number>
  byDevice: Map<string, number>
  items: Item[]
}

export function emptyDay(): DayStats {
  return { totalS: 0, lowWeightedS: 0, lowS: 0, goodS: 0, byCategory: new Map(), byRating: Array(11).fill(0), byGroup: { phone: 0, pc: 0 }, byDevice: new Map(), items: [] }
}

/** Categorize once per distinct subject; reports run this over thousands of rows. */
export function makeCategorizer(idx: CategoryIndex) {
  const cache = new Map<string, string>()
  return (r: UsageRow): string => {
    const k = `${r.source}|${r.app}|${r.app_name}|${r.domain}|${r.title}|${r.url}`
    let c = cache.get(k)
    if (c === undefined) {
      c = categorize(subjectOf(r), idx)
      cache.set(k, c)
    }
    return c
  }
}

export function computeDay(rows: UsageRow[], idx: CategoryIndex, devices: Map<string, Device>, cat = makeCategorizer(idx)): DayStats {
  const d = emptyDay()
  const items = new Map<string, Item>()
  for (const r of dedupeBrowsers(rows)) {
    const s = Number(r.seconds) || 0
    if (s <= 0) continue
    const c = cat(r)
    const rating = ratingOf(c, idx)
    d.totalS += s
    d.byRating[Math.max(0, Math.min(10, Math.round(rating)))] += s
    if (rating < NEUTRAL) {
      d.lowS += s
      d.lowWeightedS += (s * (NEUTRAL - rating)) / NEUTRAL
    } else if (rating > NEUTRAL) d.goodS += s
    if (c === UNCATEGORIZED) d.byCategory.set(c, (d.byCategory.get(c) ?? 0) + s)
    else for (const p of pathOf(c, idx)) d.byCategory.set(p.id, (d.byCategory.get(p.id) ?? 0) + s)
    d.byGroup[groupOf(devices.get(r.device_id)?.kind)] += s
    d.byDevice.set(r.device_id, (d.byDevice.get(r.device_id) ?? 0) + s)

    // The same app on the phone and the PC (WhatsApp, Spotify…) is one line with both device tags.
    const label = r.source === 'web' ? (r.domain || 'Website') : prettyApp(r.app, r.app_name)
    const key = r.source === 'web' ? `web:${r.domain}` : `app:${label.toLowerCase()}`
    let it = items.get(key)
    if (!it) {
      it = {
        key,
        label,
        source: r.source,
        app: r.app,
        domain: r.domain,
        seconds: 0,
        categoryId: c,
        rating,
        devices: new Map(),
        titles: new Map(),
      }
      items.set(key, it)
    }
    it.seconds += s
    it.devices.set(r.device_id, (it.devices.get(r.device_id) ?? 0) + s)
    const t = (r.title ?? '').trim()
    if (t) it.titles.set(t, (it.titles.get(t) ?? 0) + s)
  }
  // An item's category is the one most of its time went to.
  d.items = [...items.values()].sort((a, b) => b.seconds - a.seconds)
  return d
}

/** Splits rows by day (rows carry `day`). */
export function byDay(rows: UsageRow[]): Map<string, UsageRow[]> {
  const m = new Map<string, UsageRow[]>()
  for (const r of rows) {
    const k = r.day ?? ''
    let l = m.get(k)
    if (!l) m.set(k, (l = []))
    l.push(r)
  }
  return m
}

// Score, stars, levels ------------------------------------------------------------------------

export type Stars = 0 | 1 | 2 | 3 | 4 | 5

export interface DayScore {
  score: number
  stars: Stars
  /** Minutes of weighted low-rated time and of counted screen time. */
  lowMin: number
  screenMin: number
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x))

/**
 * 50 points for low-rated time: full up to half the budget, about three quarters at the budget,
 * none at 2.5× the budget. 50 points for screen time (minus time rated 6+): full within the goal,
 * none at twice the goal.
 */
export function scoreDay(d: Pick<DayStats, 'totalS' | 'lowWeightedS' | 'goodS'>, g: Goals): DayScore {
  const budget = Math.max(5, g.distractingMinutes || 60)
  const goal = Math.max(15, g.screenMinutes || 300)
  const lowMin = d.lowWeightedS / 60
  const screenMin = Math.max(0, d.totalS - d.goodS) / 60
  const a = 50 * clamp01((2.5 * budget - lowMin) / (2 * budget))
  const b = 50 * clamp01((2 * goal - screenMin) / goal)
  const score = Math.round(a + b)
  return { score, stars: starsFor(score), lowMin, screenMin }
}

export function starsFor(score: number): Stars {
  return score >= 90 ? 5 : score >= 75 ? 4 : score >= 58 ? 3 : score >= 40 ? 2 : score >= 20 ? 1 : 0
}

export interface Level {
  n: number
  name: string
  line: string
}

/** Your Hour's ladder, from the last 7 days' average score. */
export const LEVELS: Level[] = [
  { n: 1, name: 'Addicted', line: 'Screens decide most of your day right now. Every hour you win back counts.' },
  { n: 2, name: 'Obsessed', line: 'Better than before, but your screens are still on your mind most of the time.' },
  { n: 3, name: 'Dependent', line: 'You lean on your screens for lots of little things. Pick one habit to drop.' },
  { n: 4, name: 'Habitual', line: 'Screens are part of every day. You are close to taking charge.' },
  { n: 5, name: 'Achiever', line: 'You are mostly in control. One step from the top.' },
  { n: 6, name: 'Champion', line: 'Your time goes where you want it. Stay watchful, old habits creep back.' },
]

export function levelFor(avgScore: number): Level {
  const i = avgScore >= 80 ? 5 : avgScore >= 65 ? 4 : avgScore >= 50 ? 3 : avgScore >= 35 ? 2 : avgScore >= 20 ? 1 : 0
  return LEVELS[i]
}

/** Days in a row with 3+ stars, ending yesterday (or today if today already has them). */
export function streak(starsByDayOldestFirst: (number | null)[], includeToday: boolean): number {
  const list = includeToday ? starsByDayOldestFirst : starsByDayOldestFirst.slice(0, -1)
  let n = 0
  for (let i = list.length - 1; i >= 0; i--) {
    if ((list[i] ?? 0) >= 3) n++
    else break
  }
  return n
}

export function average(nums: number[]): number {
  return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0
}

export function fmtDuration(seconds: number): string {
  const m = Math.round(seconds / 60)
  if (m < 1) return seconds > 0 ? '<1m' : '0m'
  const h = Math.floor(m / 60)
  const r = m % 60
  return h ? (r ? `${h}h ${r}m` : `${h}h`) : `${r}m`
}
