/**
 * Quick blocks (settings.quick_blocks): one app or site blocked for a while, from any device, without
 * editing a profile. The database refuses taking one away or shortening it while Strict Mode is locked
 * (strict_guard_settings). Pure logic for the dashboard, the extension and the Windows app.
 */
import { isPhoneApp } from './model'
import { domainOf, type Subject } from './rules'

export interface QuickBlock {
  kind: 'app' | 'site'
  /** "reddit.com", "steam.exe" or "com.instagram.android". */
  id: string
  /** What to call it ("Steam"). */
  name: string
  /** Ends at (ms). */
  until: number
}

export const QUICK_MAX = 50

/** The ones still running. */
export const activeQuick = (list: QuickBlock[] | null | undefined, now = Date.now()) =>
  (list ?? []).filter((q) => q && q.until > now && q.id)

/** Adds (or lengthens, never shortens) a quick block; ended ones are dropped. */
export function addQuick(list: QuickBlock[] | null | undefined, q: QuickBlock, now = Date.now()): QuickBlock[] {
  const live = activeQuick(list, now)
  const same = live.find((x) => x.kind === q.kind && x.id === q.id)
  if (same) return live.map((x) => (x === same ? { ...x, until: Math.max(x.until, q.until) } : x))
  return [...live, q].slice(-QUICK_MAX)
}

/** Takes one away (the database refuses it while Strict Mode is locked). */
export const removeQuick = (list: QuickBlock[] | null | undefined, kind: QuickBlock['kind'], id: string, now = Date.now()) =>
  activeQuick(list, now).filter((x) => !(x.kind === kind && x.id === id))

/** The quick block that covers this subject: a site and its subdomains, or an app by its file (or the names a renamed exe answers to) or package. */
export function quickMatch(list: QuickBlock[] | null | undefined, s: Subject, now = Date.now()): QuickBlock | null {
  const dom = (s.domain || (s.url ? domainOf(s.url) : '') || '').toLowerCase()
  const apps = [s.app, ...(s.aka ?? [])].filter(Boolean).map((x) => x!.toLowerCase())
  for (const q of activeQuick(list, now)) {
    const id = q.id.toLowerCase()
    if (q.kind === 'site' && dom && (dom === id || dom.endsWith('.' + id))) return q
    if (q.kind === 'app' && apps.includes(id)) return q
  }
  return null
}

/** The end of "Until tomorrow": the start of the next day, at the account's day start (minutes after midnight). */
export function untilTomorrow(dayStartMinute = 0, now = Date.now()): number {
  const d = new Date(now)
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, dayStartMinute).getTime()
  return start > now ? start : start + 86_400_000
}

/** What kind a rule value is: a phone or Windows app, or a site. */
export const quickKind = (value: string): QuickBlock['kind'] => (/\.exe$/i.test(value) || isPhoneApp(value) ? 'app' : 'site')
