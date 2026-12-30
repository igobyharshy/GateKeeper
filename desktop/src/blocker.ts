/**
 * App blocking on Windows (Build 24). Uses the same profiles (block sets) as the browser
 * extension, but only their **App** rules: a profile "Games" with ELDEN RING and Steam and a daily
 * allowance of 1 hour counts the time those apps are in front (or counted in the background), and
 * once the hour is used, closes them: first politely, like clicking the X, then, if the app is
 * still there a few seconds later, ends it. Opening it again closes it again until the allowance
 * resets or the schedule ends.
 *
 * Only rules on the App field count here. A title or "anything contains" rule could match any
 * window (a document called "drama.txt"), and browsers are the extension's job, so neither is
 * ever closed from here. Pure logic: the Win32 calls are passed in, so it runs in tests anywhere.
 */
import { evaluate, usageKey, pruneUsage } from '../../shared/engine'
import { normalizeBlockConfig, type BlockSet } from '../../shared/model'
import { anyRuleMatches, describeRule } from '../../shared/rules'
import { browserOfWindow } from '../../shared/stats'
import { countWords, registerOpen, type CountHit } from '../../shared/limits'
import { quickMatch, type QuickBlock } from '../../shared/quickBlocks'

export interface AppWindow {
  /** Native window handle (opaque). */
  handle: unknown
  pid: number
  app: string
  appName: string
  title: string
  visible: boolean
  /** A Store app's frame (ApplicationFrameHost): close the window, never end the shared process. */
  host?: boolean
  /** The exe's full path (to tell a real Windows program from one renamed after it). */
  path?: string
  /** Other names the exe answers to, e.g. "photoshop.exe" for Photoshop renamed to notes.exe (see identity.ts). */
  aka?: string[]
}

export interface InUse { app: string; appName: string; title: string; aka?: string[] }

/** What the block window says about an app it just closed: the profile, the rule that matched, and when. */
export interface Blocked {
  app: string
  appName: string
  setName: string
  /** The App rule that matched, in the dashboard's words. */
  rule: string
  allowanceMinutes: number
  usedS: number
  /** When it opens again (ms); null = whenever the profile is on. */
  until: number | null
}

export interface Action {
  close: AppWindow[]
  end: { pid: number; app: string; appName: string }[]
  notices: { key: string; title: string; body: string }[]
  /** Apps closed in this check, one entry each (for the block window). */
  blocked: Blocked[]
}

/** Never closed, whatever a rule says. */
const KEEP = new Set(['gatekeeper.exe', 'explorer.exe', 'taskmgr.exe', 'lockapp.exe', 'searchhost.exe', 'searchapp.exe', 'shellexperiencehost.exe',
  'startmenuexperiencehost.exe', 'textinputhost.exe', 'systemsettings.exe', 'dwm.exe', 'csrss.exe', 'winlogon.exe', 'logonui.exe', 'consent.exe'])

export function protectedApp(app: string): boolean {
  return KEEP.has(app) || !!browserOfWindow(app)
}

/** Where Windows' own programs live, and Gatekeeper's own folder (set by main). */
export const trusted = { windowsDir: 'c:\\windows\\', selfDir: '' }

/**
 * Never closed: a protected app that really is one. Something renamed after one (a game called
 * explorer.exe or chrome.exe) answers to its own name too, or sits outside Windows' folder, so it
 * isn't protected.
 */
export function protectedWindow(w: { app: string; aka?: string[]; path?: string }): boolean {
  if (!protectedApp(w.app)) return false
  if (w.aka?.some((n) => !protectedApp(n))) return false
  if (w.path && KEEP.has(w.app)) {
    const p = w.path.toLowerCase()
    const inWindows = p.startsWith(trusted.windowsDir)
    const self = w.app === 'gatekeeper.exe' && !!trusted.selfDir && p.startsWith(trusted.selfDir)
    if (!inWindows && !self) return false
  }
  return true
}

/** The profiles as the Windows app sees them: on, and with at least one App rule (others dropped). */
export function appSets(sets: BlockSet[]): BlockSet[] {
  return sets
    .filter((s) => s.enabled)
    .map((s) => {
      const c = normalizeBlockConfig(s.config)
      return { ...s, config: { ...c, block: c.block.filter((r) => r.field === 'app'), allow: c.allow.filter((r) => r.field === 'app') } }
    })
    .filter((s) => s.config.block.length > 0)
}

const subject = (w: InUse) => ({ app: w.app, appName: w.appName, title: w.title, aka: w.aka })

export class Blocker {
  /** Seconds used per profile and allowance period ("id@periodStart"), like the extension's. */
  usage: Record<string, number>
  /** Processes asked to close: when, so they can be ended if they don't. */
  private asked = new Map<number, number>()
  private told = new Set<string>()
  /** Opens a day: when each profile was last in front, and apps refused an open (closed for a moment). */
  private lastIn: Record<string, number> = {}
  private refused = new Map<string, { hit: CountHit; at: number }>()

  constructor(usage: Record<string, number> = {}, private opts = { graceMs: 8000, warnS: 5 * 60 }) {
    this.usage = usage
  }

  /** Adds this poll's time (once per profile, however many of its apps were in use). */
  count(sets: BlockSet[], inUse: InUse[], seconds: number, now: Date): boolean {
    let changed = false
    for (const set of appSets(sets)) {
      if (!inUse.some((w) => !protectedWindow(w) && evaluate([set], subject(w), {}, now).length)) continue
      const key = usageKey(set.id, set.config.resetMinute, now)
      this.usage[key] = (this.usage[key] ?? 0) + seconds
      changed = true
    }
    if (changed) this.usage = pruneUsage(this.usage, now.getTime())
    return changed
  }

  /**
   * Opens a day: the app in front this poll. Coming to a profile's app after more than a minute away
   * is an open; once the profile's opens are used, that open is refused (the app closes, the block
   * window says why). Counts live in [usage] as "id#opens@start". True when something was counted.
   */
  opened(sets: BlockSet[], fg: InUse | null, now: Date): boolean {
    if (!fg || protectedWindow(fg)) return false
    const live = appSets(sets).filter((s) => (s.config.phone?.opens ?? 0) > 0)
    if (!live.length) return false
    const before = JSON.stringify(this.usage)
    const hit = registerOpen(live, subject(fg), this.usage, this.lastIn, now)
    if (hit) this.refused.set(fg.app, { hit, at: now.getTime() })
    return JSON.stringify(this.usage) !== before
  }

  /** What to do about the windows open right now. */
  check(sets: BlockSet[], wins: AppWindow[], now: Date, quick: QuickBlock[] = []): Action {
    const act: Action = { close: [], end: [], notices: [], blocked: [] }
    const live = appSets(sets)
    if (!live.length && !quick.some((x) => x.kind === 'app' && x.until > now.getTime())) return act
    const t = now.getTime()
    const blockedApps = new Map<string, string>()
    for (const [app, r] of [...this.refused]) if (t - r.at > 15_000) this.refused.delete(app)
    for (const w of wins) {
      if (protectedWindow(w)) continue
      // Blocked for now (a quick block from any device).
      const qb = quickMatch(quick, { app: w.app, aka: w.aka }, t)
      if (qb) {
        blockedApps.set(w.app, 'Blocked for now')
        if (w.visible && !act.blocked.some((b) => b.app === w.app)) {
          act.blocked.push({ app: w.app, appName: w.appName, setName: 'Blocked for now', rule: 'You chose to block it for a while', allowanceMinutes: 0, usedS: 0, until: qb.until })
        }
        if (w.visible) act.close.push(w)
        if (!w.host && !this.asked.has(w.pid) && w.visible) this.asked.set(w.pid, t)
        continue
      }
      const r = this.refused.get(w.app)
      if (r) {
        blockedApps.set(w.app, r.hit.set.name)
        if (w.visible && !act.blocked.some((b) => b.app === w.app)) {
          act.blocked.push({ app: w.app, appName: w.appName, setName: r.hit.set.name, rule: countWords(r.hit), allowanceMinutes: 0, usedS: 0, until: r.hit.until })
        }
        if (w.visible) act.close.push(w)
        if (!w.host && !this.asked.has(w.pid) && w.visible) this.asked.set(w.pid, t)
        continue
      }
      const v = evaluate(live, subject(w), this.usage, now)
      const hit = v.find((x) => x.blocked)
      if (hit) {
        blockedApps.set(w.app, hit.set.name)
        if (w.visible && !act.blocked.some((b) => b.app === w.app)) {
          const rule = anyRuleMatches(hit.config.block, subject(w))
          // An app rule names the app ("ELDEN RING"), not only its file, as the dashboard does.
          const named = rule && rule.field === 'app' && !rule.label && w.appName ? { ...rule, label: w.appName } : rule
          act.blocked.push({ app: w.app, appName: w.appName, setName: hit.set.name, rule: named ? describeRule(named) : '', allowanceMinutes: hit.config.allowanceMinutes, usedS: hit.usedS, until: hit.until })
        }
        if (w.visible) act.close.push(w)
        if (!w.host && !this.asked.has(w.pid) && w.visible) this.asked.set(w.pid, t)
        continue
      }
      // A few minutes left: say so once per profile and period.
      for (const x of v) {
        const left = x.allowS - x.usedS
        const key = `warn:${usageKey(x.set.id, x.config.resetMinute, now)}`
        if (x.allowS > 0 && left > 0 && left <= this.opts.warnS && !this.told.has(key)) {
          this.told.add(key)
          act.notices.push({ key, title: `${Math.ceil(left / 60)} min left`, body: `${x.set.name}: ${w.appName} closes when the time is up.` })
        }
      }
    }
    // Still there after the grace period: end it.
    for (const [pid, at] of [...this.asked]) {
      const still = wins.filter((w) => w.pid === pid && !w.host)
      if (!still.length) { this.asked.delete(pid); continue }
      if (t - at >= this.opts.graceMs && still.some((w) => blockedApps.has(w.app))) {
        act.end.push({ pid, app: still[0].app, appName: still[0].appName })
        this.asked.delete(pid)
      }
    }
    for (const [app, setName] of blockedApps) {
      const w = wins.find((x) => x.app === app)!
      const key = `closed:${app}:${new Date(t).toDateString()}:${setName}`
      if (!this.told.has(key) && w.visible) {
        this.told.add(key)
        act.notices.push({ key, title: `${w.appName} is blocked`, body: `${setName}: ${allowanceLine(live.find((s) => s.name === setName))}` })
      }
    }
    return act
  }
}

function allowanceLine(set: BlockSet | undefined): string {
  const m = set?.config.allowanceMinutes ?? 0
  return m > 0 ? `today’s ${m >= 60 && m % 60 === 0 ? `${m / 60} h` : `${m} min`} are used.` : 'blocked right now.'
}
