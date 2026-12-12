// One app or site over time, for its detail (F-009). Everything comes from days already loaded
// through shared/overlap.ts, so a minute is counted once whatever else ran at the same time.
//
// Definitions (stated in docs/work/dashboard-r2/report.md):
// - A session is a run of the app's pieces (one thing at a time per machine, overlaps resolved) with
//   gaps under 90 seconds, on any device: the same rule the timeline uses to draw one block.
// - "Usual" is the average of the same weekday over earlier weeks that have data; it needs three.
// - The pattern is minutes per hour of the day over the last 30 days; its busiest two-hour stretch is named.
import { addKey, parseIso, type ActDay } from '../data'
import { evRow, type Activity } from '../../../shared/overlap'
import { lineOf, machineOf, makeCategorizer, type CategoryIndex } from '../../../shared/stats'
import type { Device } from '../../../shared/model'

const GAP = 90_000

export interface Session { s: number; e: number }

/** The app's pieces in a day: [start, end] in ms, in order. */
export function piecesOf(act: Activity, key: string, idx: CategoryIndex, cat = makeCategorizer(idx)): { s: number; e: number; device: string }[] {
  return act.pieces.filter((p) => lineOf(evRow(act.events[p.i]), cat(evRow(act.events[p.i]))).key === key)
    .map((p) => ({ s: p.s, e: p.e, device: act.events[p.i].device_id })).sort((a, b) => a.s - b.s)
}

/** The same day's activity, with only this app's pieces (the dashboard's timeline, filtered). */
export function onlyApp(act: Activity, key: string, idx: CategoryIndex): Activity {
  const cat = makeCategorizer(idx)
  return { ...act, pieces: act.pieces.filter((p) => lineOf(evRow(act.events[p.i]), cat(evRow(act.events[p.i]))).key === key) }
}

export function sessionsOf(pieces: { s: number; e: number }[]): Session[] {
  const out: Session[] = []
  for (const p of [...pieces].sort((a, b) => a.s - b.s)) {
    const last = out[out.length - 1]
    if (last && p.s - last.e < GAP) last.e = Math.max(last.e, p.e)
    else out.push({ s: p.s, e: p.e })
  }
  return out
}

export interface DayTime { key: string; s: number }

export interface AppFacts {
  /** Seconds in the day shown. */
  seconds: number
  sessions: Session[]
  /** Average and longest session (seconds), first and last use (ms). */
  avgS: number; longestS: number; first: number | null; last: number | null
  /** Seconds a day, oldest first: the 30 days ending on the day shown. */
  days: DayTime[]
  /** The usual for this weekday (seconds), or null with fewer than three earlier weeks of data. */
  usual: number | null
  weekday: string
  /** Seconds per hour of the day over those 30 days (24 numbers, hour 0 = midnight). */
  hours: number[]
  /** The busiest two hours, as [start hour, end hour], or null when the app was barely used. */
  peak: [number, number] | null
  /** Seconds per computer or phone in the day shown. */
  byDevice: { id: string; s: number }[]
}

/** [days] are loaded days ending on [key] (35 or so); the day shown is [key]. */
export function appFacts(itemKey: string, key: string, days: ActDay[], idx: CategoryIndex, devices: Map<string, Device>): AppFacts {
  const cat = makeCategorizer(idx)
  const by = new Map(days.map((d) => [d.key, d]))
  const secsOn = (k: string) => by.get(k)?.stats.items.find((it) => it.key === itemKey)?.seconds ?? 0
  const today = by.get(key)
  const pieces = today ? piecesOf(today.act, itemKey, idx, cat) : []
  const sessions = sessionsOf(pieces)
  const lens = sessions.map((x) => (x.e - x.s) / 1000)
  const daysOut: DayTime[] = Array.from({ length: 30 }, (_, i) => { const k = addKey(key, i - 29); return { key: k, s: secsOn(k) } })
  // The same weekday in earlier weeks that have any data at all (not only this app's).
  const earlier = [7, 14, 21, 28].map((n) => addKey(key, -n)).filter((k) => (by.get(k)?.stats.totalS ?? 0) > 0)
  const usual = earlier.length >= 3 ? earlier.reduce((a, k) => a + secsOn(k), 0) / earlier.length : null
  const hours = new Array<number>(24).fill(0)
  for (const { key: k } of daysOut) {
    const d = by.get(k)
    if (!d) continue
    for (const p of piecesOf(d.act, itemKey, idx, cat)) {
      for (let t = p.s; t < p.e;) {
        const h = new Date(t)
        const next = new Date(h); next.setMinutes(60, 0, 0)
        const end = Math.min(p.e, next.getTime())
        hours[h.getHours()] += (end - t) / 1000
        t = end
      }
    }
  }
  let peak: [number, number] | null = null
  let best = 0
  for (let h = 0; h < 24; h++) { const v = hours[h] + hours[(h + 1) % 24]; if (v > best) { best = v; peak = [h, (h + 2) % 24] } }
  if (best < 15 * 60) peak = null
  const dev = new Map<string, number>()
  for (const p of pieces) { const m = machineOf(p.device, devices); dev.set(m, (dev.get(m) ?? 0) + (p.e - p.s) / 1000) }
  return {
    seconds: secsOn(key), sessions,
    avgS: lens.length ? lens.reduce((a, b) => a + b, 0) / lens.length : 0, longestS: lens.length ? Math.max(...lens) : 0,
    first: sessions[0]?.s ?? null, last: sessions.length ? sessions[sessions.length - 1].e : null,
    days: daysOut, usual, weekday: parseIso(key).toLocaleDateString([], { weekday: 'long' }), hours, peak,
    byDevice: [...dev.entries()].map(([id, s]) => ({ id, s })).sort((a, b) => b.s - a.s),
  }
}

/** "11 PM – 1 AM", as the phone writes hours. */
export function hourRange([a, b]: [number, number]): string {
  const f = (h: number) => new Date(2000, 0, 1, h).toLocaleTimeString([], { hour: 'numeric' })
  return `${f(a)} – ${f(b)}`
}

/** "20m more than a usual Saturday" / "about your usual Saturday" / "15m less than …". */
export function vsUsual(seconds: number, usual: number, weekday: string, fmt: (s: number) => string): string {
  const d = seconds - usual
  if (Math.abs(d) < Math.max(5 * 60, usual * 0.1)) return `About a usual ${weekday}`
  return `${fmt(Math.abs(d))} ${d > 0 ? 'more' : 'less'} than a usual ${weekday}`
}
