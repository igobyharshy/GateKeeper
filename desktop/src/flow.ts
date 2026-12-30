/**
 * The flow timer and the check, on Windows (the phone's, app/…/timer and focus/FlowCheck.kt, for a PC).
 * Pure logic, so it runs in tests anywhere; main.ts draws the chip and the check window.
 *
 * - Timer (Build 53, the phone's dark pill, shared/floatTimer.ts): over the app in front. With a daily
 *   allowance it shows what's left ("0:21:18 left"); otherwise (Every app) today's time in the app. Its dot
 *   runs green → amber → red as the allowance is used, or toward the check's length. The chip ticks the
 *   seconds on by itself between the 20-second looks at the screen.
 * - Check: after [checkMinutes] in one app, asks whether to keep going. "5 more min" / "15 more min" ask
 *   again then; "Close it" closes the app. Off by default on a PC, which is often work.
 * Browsers, Gatekeeper and the Windows shell never get either (browsers have the extension's own).
 */
import { evaluate } from '../../shared/engine'
import type { BlockSet } from '../../shared/model'
import { appSets, protectedWindow, type InUse } from './blocker'
import { clockText, FLOAT_RED_S, spokenTime, type TimerFace } from '../../shared/floatTimer'

export interface FlowPrefs {
  timer: boolean
  /** Every app, or only apps with a daily allowance. */
  apps: 'all' | 'limited'
  check: boolean
  checkMinutes: number
  /** Apps the timer never shows in ("Never show in this app"). */
  hidden: string[]
  /** With a daily limit: what's left, or today's time counting up. */
  time: 'left' | 'today'
  format: 'clock' | 'words'
}
export const FLOW_DEFAULTS: FlowPrefs = { timer: true, apps: 'limited', check: false, checkMinutes: 30, hidden: [], time: 'left', format: 'clock' }
/** A gap between two looks at the screen longer than this isn't counted as time in the app (sleep, a lock). */
const MAX_STEP_MS = 60_000
/** Apps the check never asks about: calls and meetings. */
const NO_CHECK = new Set(['teams.exe', 'ms-teams.exe', 'zoom.exe', 'skype.exe', 'webex.exe', 'slack.exe', 'discord.exe'])
/** A switch away shorter than this keeps the time in the app going (a glance at another window). */
const GLANCE_MS = 30_000

export interface FlowView {
  app: string
  appName: string
  /** The time as text, for screen readers and tests ("0:21:18 left"). */
  text: string
  /** How far along: 0 green, 0.7 amber, 1 red. */
  frac: number
  /** What the pill draws: the time, "left" beside it, and the seconds it ticks on from. */
  timer: TimerFace
  format: FlowPrefs['format']
  spoken: string
}
export interface FlowAsk { app: string; appName: string; minutes: number }


export class Flow {
  /** The app in front and since when (a glance away doesn't reset it). */
  private run: { app: string; start: number; last: number } | null = null
  /** Asked again at this time, per app (after "5 more min"). */
  private next = new Map<string, number>()
  /** Hidden everywhere until then ("Hide for a while"). */
  hiddenUntil = 0
  /** Today's seconds in each app, from the looks at the screen (kept in the app's config across restarts). */
  today: { day: string; apps: Record<string, number> } = { day: '', apps: {} }
  private lastLook: { app: string; at: number } | null = null

  constructor(public prefs: FlowPrefs = FLOW_DEFAULTS) {}

  /** Minutes in the app in front. */
  minutesIn(now: number): number { return this.run ? (now - this.run.start) / 60_000 : 0 }

  step(fg: InUse | null, idle: boolean, sets: BlockSet[], usage: Record<string, number>, now: Date, fullScreen = false): { view: FlowView | null; ask: FlowAsk | null } {
    const t = now.getTime()
    // Today's time in the app in front: the time since the last look, if it was the same app.
    const day = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`
    if (this.today.day !== day) this.today = { day, apps: {} }
    if (fg && !idle && this.lastLook?.app === fg.app && t > this.lastLook.at && t - this.lastLook.at <= MAX_STEP_MS) {
      this.today.apps[fg.app] = (this.today.apps[fg.app] ?? 0) + (t - this.lastLook.at) / 1000
    }
    this.lastLook = fg && !idle ? { app: fg.app, at: t } : null
    if (!fg || protectedWindow(fg)) {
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
    const todayS = Math.floor(this.today.apps[fg.app] ?? 0)
    const f = this.prefs.format
    const view = (timer: TimerFace, spoken: string): FlowView => ({ app: fg.app, appName: fg.appName, text: `${timer.text}${timer.word ? ` ${timer.word}` : ''}`, frac: timer.frac, timer, format: f, spoken })
    if (v.length) {
      const x = v.reduce((a, b) => (b.allowS - b.usedS < a.allowS - a.usedS ? b : a))
      const left = Math.max(0, x.allowS - x.usedS)
      const frac = Math.min(1, x.usedS / x.allowS)
      if (this.prefs.time === 'today') return { view: view({ text: clockText(todayS, f), word: '', frac, seconds: todayS }, `${spokenTime(todayS)} in ${fg.appName} today, ${spokenTime(left)} left`), ask }
      return { view: view({ text: clockText(left, f), word: 'left', frac, seconds: left }, `${spokenTime(left)} left in ${fg.appName} today`), ask }
    }
    if (this.prefs.apps === 'limited') return { view: null, ask }
    // Without a limit: today's time in it, red after the check's length (30 minutes unless set).
    const red = this.prefs.check ? checkS : FLOAT_RED_S
    return { view: view({ text: clockText(todayS, f), word: '', frac: Math.min(1, inS / red), seconds: todayS }, `${spokenTime(todayS)} in ${fg.appName} today`), ask }
  }

  /** The answer to the check: keep going [minutes] more, or close (the run ends). */
  answer(app: string, minutes: number | null, now: number) {
    if (minutes) this.next.set(app, now + minutes * 60_000)
    else { this.next.delete(app); if (this.run?.app === app) this.run = null }
  }
}
