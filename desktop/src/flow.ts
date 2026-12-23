/**
 * The flow timer and the check, on Windows (the phone's, app/…/timer and focus/FlowCheck.kt, for a PC).
 * Pure logic, so it runs in tests anywhere; main.ts draws the chip and the check window.
 *
 * - Timer: a small chip over the app in front. With a daily allowance it shows what's left ("12m left");
 *   otherwise (Every app) the time in this app since you came to it. Its colour runs green → amber → red
 *   as the allowance is used, or toward the check's length.
 * - Check: after [checkMinutes] in one app, asks whether to keep going. "5 more min" / "15 more min" ask
 *   again then; "Close it" closes the app. Off by default on a PC, which is often work.
 * Browsers, Gatekeeper and the Windows shell never get either (browsers have the extension's own).
 */
import { evaluate } from '../../shared/engine'
import type { BlockSet } from '../../shared/model'
import { appSets, protectedApp, type InUse } from './blocker'

export interface FlowPrefs {
  timer: boolean
  /** Every app, or only apps with a daily allowance. */
  apps: 'all' | 'limited'
  check: boolean
  checkMinutes: number
  /** Apps the timer never shows in ("Never show in this app"). */
  hidden: string[]
}
export const FLOW_DEFAULTS: FlowPrefs = { timer: true, apps: 'limited', check: false, checkMinutes: 30, hidden: [] }
/** Apps the check never asks about: calls and meetings. */
const NO_CHECK = new Set(['teams.exe', 'ms-teams.exe', 'zoom.exe', 'skype.exe', 'webex.exe', 'slack.exe', 'discord.exe'])
/** A switch away shorter than this keeps the time in the app going (a glance at another window). */
const GLANCE_MS = 30_000

export interface FlowView {
  app: string
  appName: string
  text: string
  /** How far along: 0 green, 0.7 amber, 1 red. */
  frac: number
}
export interface FlowAsk { app: string; appName: string; minutes: number }

const words = (s: number) => { const m = Math.max(0, Math.floor(s / 60)); return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m` }

export class Flow {
  /** The app in front and since when (a glance away doesn't reset it). */
  private run: { app: string; start: number; last: number } | null = null
  /** Asked again at this time, per app (after "5 more min"). */
  private next = new Map<string, number>()
  /** Hidden everywhere until then ("Hide for a while"). */
  hiddenUntil = 0

  constructor(public prefs: FlowPrefs = FLOW_DEFAULTS) {}

  /** Minutes in the app in front. */
  minutesIn(now: number): number { return this.run ? (now - this.run.start) / 60_000 : 0 }

  step(fg: InUse | null, idle: boolean, sets: BlockSet[], usage: Record<string, number>, now: Date, fullScreen = false): { view: FlowView | null; ask: FlowAsk | null } {
    const t = now.getTime()
    if (!fg || protectedApp(fg.app)) {
      // A browser, the desktop or Gatekeeper: nothing shows, and the run pauses (a glance) or ends.
      if (this.run && t - this.run.last > GLANCE_MS) this.run = null
      return { view: null, ask: null }
    }
    if (idle) return { view: null, ask: null }
    // Another app, or back after more than a glance away: a new run.
    if (!this.run || this.run.app !== fg.app || t - this.run.last > GLANCE_MS) this.run = { app: fg.app, start: t, last: t }
    this.run.last = t
    const inS = (t - this.run.start) / 1000
    const checkS = this.prefs.checkMinutes * 60

    // The check: once per run, again after a "more minutes".
    let ask: FlowAsk | null = null
    if (this.prefs.check && !NO_CHECK.has(fg.app) && inS >= checkS) {
      const at = this.next.get(fg.app) ?? this.run.start + checkS * 1000
      if (t >= at) {
        ask = { app: fg.app, appName: fg.appName, minutes: Math.round(inS / 60) }
        this.next.set(fg.app, Number.POSITIVE_INFINITY) // asked; the answer sets the next time
      }
    }

    if (!this.prefs.timer || fullScreen || t < this.hiddenUntil || this.prefs.hidden.includes(fg.app)) return { view: null, ask }
    // The closest limit: the app's daily allowance (what's left), else the time in it toward the check.
    const v = evaluate(appSets(sets), { app: fg.app, appName: fg.appName, title: fg.title }, usage, now).filter((x) => x.allowS > 0 && !x.blocked)
    if (v.length) {
      const x = v.reduce((a, b) => (b.allowS - b.usedS < a.allowS - a.usedS ? b : a))
      const left = x.allowS - x.usedS
      return { view: { app: fg.app, appName: fg.appName, text: `${words(left)} left`, frac: Math.min(1, x.usedS / x.allowS) }, ask }
    }
    if (this.prefs.apps === 'limited') return { view: null, ask }
    return { view: { app: fg.app, appName: fg.appName, text: words(inS), frac: Math.min(1, inS / checkS) }, ask }
  }

  /** The answer to the check: keep going [minutes] more, or close (the run ends). */
  answer(app: string, minutes: number | null, now: number) {
    if (minutes) this.next.set(app, now + minutes * 60_000)
    else { this.next.delete(app); if (this.run?.app === app) this.run = null }
  }
}
