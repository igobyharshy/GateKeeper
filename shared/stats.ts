/**
 * Turns raw usage rows into what the dashboards show: per-category time (ActivityWatch-style
 * tree), productive / neutral / distracting split, per-device totals, a 0–100 day score with
 * 0–3 stars, a 7-day level and streaks (Your Hour-style, with our own names).
 */
import type { Category, CategoryKind, Device, Goals, UsageRow } from './model'
import { ruleMatches, type Subject } from './rules'

export const UNCATEGORIZED = '__uncategorized__'

/** Browser windows on the PC are replaced by the extension's per-site detail when it exists. */
const BROWSER_APP = /(^|[\\/])(chrome|msedge|firefox|brave|opera|vivaldi|arc|zen)(\.exe)?$/i

export function isBrowserWindow(row: Pick<UsageRow, 'source' | 'app'>): boolean {
  return row.source === 'window' && BROWSER_APP.test(row.app)
}

export function subjectOf(r: UsageRow): Subject {
  return { app: r.app, appName: r.app_name, title: r.title, domain: r.domain, url: r.domain }
}

export interface CategoryIndex {
  byId: Map<string, Category>
  depth: Map<string, number>
  children: Map<string | null, Category[]>
}

export function indexCategories(categories: Category[]): CategoryIndex {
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
  return { byId, depth, children }
}

/** Deepest matching category wins (like ActivityWatch); ties go to the earlier one. */
export function categorize(s: Subject, idx: CategoryIndex): string {
  let best: Category | null = null
  let bestDepth = -1
  for (const c of idx.byId.values()) {
    if (!c.rules?.length) continue
    if (!c.rules.some((r) => ruleMatches(r, s))) continue
    const d = idx.depth.get(c.id) ?? 0
    if (d > bestDepth || (d === bestDepth && best && c.position < best.position)) {
      best = c
      bestDepth = d
    }
  }
  return best?.id ?? UNCATEGORIZED
}

/** A category's kind; children without their own rules inherit from the top-level parent. */
export function kindOf(categoryId: string, idx: CategoryIndex): CategoryKind {
  return idx.byId.get(categoryId)?.kind ?? 'neutral'
}

export function pathOf(categoryId: string, idx: CategoryIndex): Category[] {
  const out: Category[] = []
  let c = idx.byId.get(categoryId)
  while (c) {
    out.unshift(c)
    c = c.parent_id ? idx.byId.get(c.parent_id) : undefined
  }
  return out
}

export type DeviceGroup = 'phone' | 'pc'

export function groupOf(kind: string | undefined): DeviceGroup {
  return kind === 'android' ? 'phone' : 'pc'
}

export interface Item {
  key: string
  label: string
  sub: string
  source: UsageRow['source']
  app: string
  domain: string | null
  seconds: number
  categoryId: string
  deviceIds: Set<string>
}

export interface DayStats {
  totalS: number
  byKind: Record<CategoryKind, number>
  byCategory: Map<string, number>
  byGroup: Record<DeviceGroup, number>
  byDevice: Map<string, number>
  items: Item[]
}

const emptyKinds = (): Record<CategoryKind, number> => ({ productive: 0, neutral: 0, distracting: 0 })

export function prettyApp(app: string, appName: string | null): string {
  if (appName) return appName
  const base = app.split(/[\\/]/).pop() ?? app
  if (base.includes('.') && !base.toLowerCase().endsWith('.exe')) {
    // Android package: com.google.android.youtube -> Youtube
    const last = base.split('.').filter((p) => !['com', 'android', 'app', 'apps', 'google', 'org', 'www'].includes(p)).pop() ?? base
    return last.charAt(0).toUpperCase() + last.slice(1)
  }
  const name = base.replace(/\.exe$/i, '')
  return name.charAt(0).toUpperCase() + name.slice(1)
}

export function computeDay(rows: UsageRow[], idx: CategoryIndex, devices: Map<string, Device>): DayStats {
  const hasWeb = rows.some((r) => r.source === 'web')
  const used = hasWeb ? rows.filter((r) => !isBrowserWindow(r)) : rows
  const byKind = emptyKinds()
  const byCategory = new Map<string, number>()
  const byGroup: Record<DeviceGroup, number> = { phone: 0, pc: 0 }
  const byDevice = new Map<string, number>()
  const items = new Map<string, Item>()
  let totalS = 0

  for (const r of used) {
    const s = Number(r.seconds) || 0
    if (s <= 0) continue
    const cat = categorize(subjectOf(r), idx)
    totalS += s
    byKind[cat === UNCATEGORIZED ? 'neutral' : kindOf(cat, idx)] += s
    // Time counts for the category and all its parents (tree totals).
    if (cat === UNCATEGORIZED) byCategory.set(cat, (byCategory.get(cat) ?? 0) + s)
    else for (const c of pathOf(cat, idx)) byCategory.set(c.id, (byCategory.get(c.id) ?? 0) + s)
    byGroup[groupOf(devices.get(r.device_id)?.kind)] += s
    byDevice.set(r.device_id, (byDevice.get(r.device_id) ?? 0) + s)

    const key = r.source === 'web' ? `web:${r.domain}` : `${r.source}:${r.app}`
    const it = items.get(key) ?? {
      key,
      label: r.source === 'web' ? (r.domain ?? 'Website') : prettyApp(r.app, r.app_name),
      sub: '',
      source: r.source,
      app: r.app,
      domain: r.domain,
      seconds: 0,
      categoryId: cat,
      deviceIds: new Set<string>(),
    }
    it.seconds += s
    it.deviceIds.add(r.device_id)
    items.set(key, it)
  }
  return { totalS, byKind, byCategory, byGroup, byDevice, items: [...items.values()].sort((a, b) => b.seconds - a.seconds) }
}

// Score ---------------------------------------------------------------------------------------

export interface DayScore {
  score: number
  stars: 0 | 1 | 2 | 3
  parts: { distracting: number; screen: number; productive: number }
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x))

/**
 * 50 points for keeping distracting time within its goal (down to 0 at twice the goal),
 * 25 for total screen time within its goal, 25 for reaching the productive goal.
 */
export function scoreDay(d: Pick<DayStats, 'totalS' | 'byKind'>, g: Goals): DayScore {
  const dist = d.byKind.distracting / 60
  const total = d.totalS / 60
  const prod = d.byKind.productive / 60
  const gd = Math.max(1, g.distractingMinutes)
  const gs = Math.max(1, g.screenMinutes)
  const gp = Math.max(1, g.productiveMinutes)
  const parts = {
    distracting: 50 * clamp01(1 - Math.max(0, dist - gd) / gd),
    screen: 25 * clamp01(1 - Math.max(0, total - gs) / gs),
    productive: 25 * clamp01(prod / gp),
  }
  const score = Math.round(parts.distracting + parts.screen + parts.productive)
  const stars = score >= 85 ? 3 : score >= 65 ? 2 : score >= 40 ? 1 : 0
  return { score, stars, parts }
}

export interface Level {
  n: number
  name: string
  line: string
}

/** Six levels from the 7-day average score (Your Hour's idea, kinder names). */
export const LEVELS: Level[] = [
  { n: 1, name: 'Hooked', line: 'Screens are running the day. Small wins count.' },
  { n: 2, name: 'Distracted', line: 'A lot of time is slipping away. Pick one thing to cut.' },
  { n: 3, name: 'Balancing', line: 'Good days and bad days. Keep the good ones coming.' },
  { n: 4, name: 'Steady', line: 'You are mostly in control.' },
  { n: 5, name: 'Focused', line: 'Your time mostly goes where you want it.' },
  { n: 6, name: 'Champion', line: 'Screens work for you. Keep it up.' },
]

export function levelFor(avgScore: number): Level {
  const i = avgScore >= 90 ? 5 : avgScore >= 75 ? 4 : avgScore >= 60 ? 3 : avgScore >= 45 ? 2 : avgScore >= 30 ? 1 : 0
  return LEVELS[i]
}

/** Days in a row, ending at the last full day (or today if it already qualifies), with 2+ stars. */
export function streak(starsByDayOldestFirst: number[], includeToday: boolean): number {
  const list = includeToday ? starsByDayOldestFirst : starsByDayOldestFirst.slice(0, -1)
  let n = 0
  for (let i = list.length - 1; i >= 0; i--) {
    if (list[i] >= 2) n++
    else break
  }
  return n
}

export function fmtDuration(seconds: number): string {
  const m = Math.round(seconds / 60)
  if (m < 1) return seconds > 0 ? '<1m' : '0m'
  const h = Math.floor(m / 60)
  const r = m % 60
  return h ? (r ? `${h}h ${r}m` : `${h}h`) : `${r}m`
}
