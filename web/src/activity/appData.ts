// What the phone's app sheet shows (AppSheet.tsx), worked out on the page from the same resolved
// events as the dashboard (shared/overlap.ts). Nothing new is stored.
//
// A session is a run of this app on one device whose pieces (after overlaps are resolved) are less
// than 90 s apart: the rule the timeline uses to join blocks, so one session is one timeline block.
import { useContext, useEffect, useMemo, useState } from 'react'
import { useLens } from '../lens'
import { useStore } from '../store'
import { addKey, parseIso, useActivity, type ActDay } from '../data'
import { blockOf } from './Timeline'
import { DashPeriod } from './period'
import { evRow, pieceRow, type Activity, type Piece } from '../../../shared/overlap'
import { computeDay, makeCategorizer, machineOf, type CategoryIndex, type Item } from '../../../shared/stats'
import type { Device, UsageRow } from '../../../shared/model'
import { anyRuleMatches } from '../../../shared/rules'
import type { BlockSet } from '../../../shared/model'

export const JOIN_MS = 90_000
const HOUR = 3600_000
const DAY = 86_400_000

export interface Session { s: number; e: number; machine: string }
export interface DayUse { key: string; s: number; tracked: boolean; sessions: number }

type KeyOf = (act: Activity, p: Piece) => string

/** This app's pieces in a day, as the timeline would draw them. */
export function appPieces(act: Activity, key: string, keyOf: KeyOf): Piece[] {
  return act.pieces.filter((p) => p.e > p.s && keyOf(act, p) === key)
}

export function sessionsOf(act: Activity, pieces: Piece[]): Session[] {
  const by = new Map<string, Piece[]>()
  for (const p of pieces) {
    const m = act.machine.get(act.events[p.i].device_id) ?? act.events[p.i].device_id
    const l = by.get(m) ?? []
    l.push(p)
    by.set(m, l)
  }
  const out: Session[] = []
  for (const [machine, l] of by) {
    l.sort((a, b) => a.s - b.s)
    let cur: Session | null = null
    for (const p of l) {
      if (cur && p.s - cur.e < JOIN_MS) cur.e = Math.max(cur.e, p.e)
      else { if (cur) out.push(cur); cur = { s: p.s, e: p.e, machine } }
    }
    if (cur) out.push(cur)
  }
  return out.sort((a, b) => a.s - b.s)
}

const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); const n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2 }

export interface AppData {
  loading: boolean
  /** Every loaded day (up to 35 ending on [end]), for the Inside rows' sessions. */
  days: ActDay[]
  /** The last day shown (the period's, or today while it runs). */
  end: string
  keyOf: KeyOf
  /** The period's days (the dashboard's day, week or month). */
  period: ActDay[]
  /** The viewed day (a day's dashboard), for its timeline. */
  day: ActDay | null
  dayAct: Activity | null
  dayStartMs: number
  sessions: Session[]
  /** Up to 30 days ending on the period's last day, oldest first. */
  history: DayUse[]
  /** A usual same weekday (median of 3+ earlier ones tracked in the last 5 weeks), or null. */
  usual: { s: number; weekday: string } | null
  /** Minutes an hour, averaged over the tracked days of the last 30, from the day's start. */
  pattern: number[]
  /** The busiest three hours (index of the first, from the day's start), or null when there's too little. */
  busiest: number | null
  byMachine: [string, number][]
  limit: { set: BlockSet; usedS: number } | null
  /** Without a limit: an on profile that blocks it, if any. */
  profile: BlockSet | null
  blocks: number
  dsm: number
}

export function useAppData(it: Item): AppData {
  const lens = useLens()
  const { catIndex, scope, dsm, deviceMap } = lens
  const per = useContext(DashPeriod)!
  const { blockSets } = useStore()
  // A partner's profiles aren't yours to show.
  const sets = lens.readOnly ? [] : blockSets
  const end = per.last > per.today ? per.today : per.last
  const from = addKey(end, -35) < per.start ? addKey(end, -35) : per.start
  const { days, loading } = useActivity(from, addKey(end, 1))
  const cat = useMemo(() => makeCategorizer(catIndex), [catIndex])
  const keyOf = useMemo<KeyOf>(() => (act, p) => { const e = act.events[p.i]; return blockOf(e, cat(evRow(e)), catIndex, scope).key }, [cat, catIndex, scope])

  const data = useMemo(() => {
    const byKey = new Map(days.map((d) => [d.key, d]))
    const secs = (d?: ActDay) => d?.stats.items.find((x) => x.key === it.key)?.seconds ?? 0
    const period = days.filter((d) => d.key >= per.start && d.key <= end)
    const sessions = period.flatMap((d) => sessionsOf(d.act, appPieces(d.act, it.key, keyOf)))
    const history: DayUse[] = []
    for (let i = 29; i >= 0; i--) { const k = addKey(end, -i); const d = byKey.get(k); history.push({ key: k, s: secs(d), tracked: !!d && d.stats.totalS > 0, sessions: d && secs(d) > 0 ? sessionsOf(d.act, appPieces(d.act, it.key, keyOf)).length : 0 }) }
    let usual: AppData['usual'] = null
    if (per.span === 'day') {
      const same = [7, 14, 21, 28, 35].map((n) => byKey.get(addKey(end, -n))).filter((d): d is ActDay => !!d && d.stats.totalS > 0)
      // Today isn't over: compare with those days up to the same time of day.
      const upTo = end === per.today ? Date.now() - (parseIso(end).getTime() + dsm * 60_000) : DAY
      const until = (d: ActDay) => {
        const t0 = parseIso(d.key).getTime() + dsm * 60_000
        return appPieces(d.act, it.key, keyOf).reduce((a, p) => a + Math.max(0, Math.min(p.e, t0 + upTo) - p.s), 0) / 1000
      }
      if (same.length >= 3) usual = { s: median(same.map(until)), weekday: parseIso(end).toLocaleDateString([], { weekday: 'long' }) }
    }
    const pattern = Array(24).fill(0)
    const recent = history.filter((h) => h.tracked)
    for (const h of recent) {
      const d = byKey.get(h.key)!
      const t0 = parseIso(h.key).getTime() + dsm * 60_000
      for (const p of appPieces(d.act, it.key, keyOf)) {
        for (let t = p.s; t < p.e;) {
          const b = Math.min(23, Math.max(0, Math.floor((t - t0) / HOUR)))
          const next = Math.min(p.e, t0 + (b + 1) * HOUR)
          pattern[b] += (Math.max(next, t + 1) - t) / 60_000
          t = Math.max(next, t + 1)
        }
      }
    }
    const avg = pattern.map((m) => (recent.length ? m / recent.length : 0))
    let busiest: number | null = null
    if (avg.reduce((a, b) => a + b, 0) >= 5) {
      let best = -1
      for (let i = 0; i < 22; i++) { const s = avg[i] + avg[i + 1] + avg[i + 2]; if (s > best) { best = s; busiest = i } }
    }
    const machines = new Map<string, number>()
    for (const [id, s] of it.devices) { const m = machineOf(id, deviceMap); machines.set(m, (machines.get(m) ?? 0) + s) }
    const day = per.span === 'day' ? byKey.get(end) ?? null : null
    const dayAct = day ? { ...day.act, pieces: appPieces(day.act, it.key, keyOf) } : null
    // A limit: an on profile with minutes a day whose block list catches this app. Its minutes are
    // shared by everything it lists, so "used" is all of today's time in what it lists.
    let limit: AppData['limit'] = null
    let profile: BlockSet | null = null
    const today = byKey.get(per.today)
    for (const b of sets) {
      if (!b.enabled || !anyRuleMatches(b.config.block, { app: it.app, appName: it.label, domain: it.domain })) continue
      if (b.config.allowanceMinutes <= 0) { profile ??= b; continue }
      const usedS = (today?.stats.items ?? []).filter((x) => anyRuleMatches(b.config.block, { app: x.app, appName: x.label, domain: x.domain })).reduce((a, x) => a + x.seconds, 0)
      limit = { set: b, usedS }
      break
    }
    return { period, sessions, history, usual, pattern: avg, busiest, byMachine: [...machines].sort((a, b) => b[1] - a[1]), day, dayAct, limit, profile: limit ? null : profile }
  }, [days, it, per.start, per.span, per.today, end, dsm, deviceMap, sets, keyOf]) // eslint-disable-line react-hooks/exhaustive-deps

  const [blocks, setBlocks] = useState(0)
  useEffect(() => {
    let alive = true
    const to = Date.now(), fromMs = to - 7 * DAY
    lens.blocks(new Date(fromMs).toISOString(), new Date(to).toISOString()).then((l) => {
      if (alive) setBlocks(l.filter((b) => b.what === it.app || b.what === it.domain || (b.app_name && b.app_name === it.label)).length)
    }).catch(() => {})
    return () => { alive = false }
  }, [it.key]) // eslint-disable-line react-hooks/exhaustive-deps

  return { loading: loading && !days.length, days, end, keyOf, ...data, dayStartMs: parseIso(end).getTime() + dsm * 60_000, blocks, dsm }
}

/**
 * This app or site over some days ([keys]), worked out like the dashboard's own line for it: its
 * titles with when each was in front, its pages (YouTube, Reddit…). For an Inside row's sessions.
 */
export function itemOver(a: Pick<AppData, 'days' | 'keyOf'>, itKey: string, keys: string[], idx: CategoryIndex, devices: Map<string, Device>): Item | null {
  const want = new Set(keys)
  const cat = makeCategorizer(idx)
  const rows = a.days.filter((d) => want.has(d.key)).flatMap((d) => appPieces(d.act, itKey, a.keyOf).map((p) => {
    const e = d.act.events[p.i]
    return pieceRow(e, p, d.act.machine.get(e.device_id) ?? e.device_id)
  }))
  if (!rows.length) return null
  return computeDay(rows, idx, devices, cat, { resolved: true, machine: (r) => (r as UsageRow & { machine: string }).machine }).items.find((x) => x.key === itKey) ?? null
}

/** "11 PM" for hour [h] counted from the day's start. */
export function clockOf(h: number, dsm: number): string {
  const d = new Date(2000, 0, 1, 0, dsm + h * 60)
  return d.toLocaleTimeString([], { hour: 'numeric' })
}
