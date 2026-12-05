/**
 * Usage data for the reports. Rows come from the usage_rows RPC 1000 at a time (PostgREST's cap),
 * finished days are kept in memory, and each day's summary (time, stars…) is cached in
 * localStorage so the Daily / Weekly / Monthly lists open instantly.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from './supabase'
import { activityOf, type Activity, type Ev } from '../../shared/overlap'
import type { DayScore } from '../../shared/stats'
import { useStore } from './store'
import type { Device, Goals, UsageRow } from '../../shared/model'
import type { CategoryIndex } from '../../shared/stats'
import { computeDay, makeCategorizer, scoreDay, starsFor, type DayStats, type Stars } from '../../shared/stats'

// Dates ---------------------------------------------------------------------------------------

export function iso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function parseIso(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function addDays(d: Date, n: number): Date {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}

export function addKey(key: string, n: number): string {
  return iso(addDays(parseIso(key), n))
}

/** The local "day" happening now, honouring the start-of-day setting. */
export function todayKey(dayStartMinute = 0): string {
  return iso(new Date(Date.now() - dayStartMinute * 60_000))
}

/** Monday of the week containing `key`. */
export function weekStart(key: string): string {
  const d = parseIso(key)
  return iso(addDays(d, -((d.getDay() + 6) % 7)))
}

export function monthStart(key: string): string {
  return key.slice(0, 8) + '01'
}

export function daysInMonth(key: string): number {
  const d = parseIso(key)
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
}

export function range(from: string, toExclusive: string): string[] {
  const out: string[] = []
  for (let k = from; k < toExclusive; k = addKey(k, 1)) out.push(k)
  return out
}

/** "Today", "Yesterday", "Fri 27 Nov". */
export function dayLabel(key: string, today: string, long = false): string {
  if (key === today) return 'Today'
  if (key === addKey(today, -1)) return 'Yesterday'
  return parseIso(key).toLocaleDateString([], long ? { weekday: 'long', day: 'numeric', month: 'long' } : { weekday: 'short', day: 'numeric', month: 'short' })
}

export function weekLabel(start: string, today: string): string {
  if (start === weekStart(today)) return 'This week'
  if (start === addKey(weekStart(today), -7)) return 'Last week'
  const a = parseIso(start)
  const b = addDays(a, 6)
  const f = (d: Date) => d.toLocaleDateString([], { day: 'numeric', month: 'short' })
  return `${f(a)} – ${f(b)}`
}

export function monthLabel(start: string, today: string): string {
  if (start === monthStart(today)) return 'This month'
  return parseIso(start).toLocaleDateString([], { month: 'long', year: 'numeric' })
}

/** Start of a local day (with the day-start offset) as a Date. */
function dayStartAt(key: string, dsm: number): Date {
  return new Date(parseIso(key).getTime() + dsm * 60_000)
}

// Rows ----------------------------------------------------------------------------------------

const rowCache = new Map<string, UsageRow[]>()
let cacheUser = ''

async function fetchRows(from: string, toExclusive: string, dsm: number): Promise<UsageRow[]> {
  const out: UsageRow[] = []
  const p = { p_from: dayStartAt(from, dsm).toISOString(), p_to: dayStartAt(toExclusive, dsm).toISOString() }
  for (let i = 0; i < 200; i++) {
    const { data, error } = await supabase.rpc('usage_rows2', p).range(i * 1000, i * 1000 + 999)
    if (error) throw new Error(error.message)
    out.push(...((data ?? []) as UsageRow[]))
    if (!data || data.length < 1000) break
  }
  return out
}

/** Rows for every day in [from, to), from memory where possible. Today is always fetched fresh. */
export async function loadDays(from: string, toExclusive: string, today: string, dsm: number, userId: string, force = false): Promise<Map<string, UsageRow[]>> {
  if (cacheUser !== userId) {
    rowCache.clear()
    cacheUser = userId
  }
  const keys = range(from, toExclusive)
  const missing = keys.filter((k) => force || k >= today || !rowCache.has(k))
  if (missing.length) {
    const lo = missing[0]
    const hi = addKey(missing[missing.length - 1], 1)
    const rows = await fetchRows(lo, hi, dsm)
    const byDay = new Map<string, UsageRow[]>()
    for (const r of rows) {
      const k = String(r.day)
      let l = byDay.get(k)
      if (!l) byDay.set(k, (l = []))
      l.push(r)
    }
    for (const k of range(lo, hi)) rowCache.set(k, byDay.get(k) ?? [])
  }
  return new Map(keys.map((k) => [k, rowCache.get(k) ?? []]))
}

export function clearRowCache() {
  rowCache.clear()
}

/** Re-render when a native app finished syncing, and every minute while the page is open. */
export function useLiveTick(): number {
  const [n, setN] = useState(0)
  useEffect(() => {
    const bump = () => setN((x) => x + 1)
    const t = window.setInterval(bump, 60_000)
    window.addEventListener('gatekeeper:synced', bump)
    const vis = () => document.visibilityState === 'visible' && bump()
    document.addEventListener('visibilitychange', vis)
    return () => {
      window.clearInterval(t)
      window.removeEventListener('gatekeeper:synced', bump)
      document.removeEventListener('visibilitychange', vis)
    }
  }, [])
  return n
}

export interface DayData {
  key: string
  rows: UsageRow[]
  stats: DayStats
  score: ReturnType<typeof scoreDay> | null
}

/** Day stats for every day in [from, to). */
export function useDays(from: string, toExclusive: string): { days: DayData[]; loading: boolean; error: string | null; reload: () => void } {
  const { session, settings, catIndex, deviceMap, goals } = useStore()
  const [rowsByDay, setRowsByDay] = useState<Map<string, UsageRow[]> | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [force, setForce] = useState(0)
  const tick = useLiveTick()
  const dsm = settings?.day_start_minute ?? 0
  const today = todayKey(dsm)
  const uid = session?.user.id ?? ''

  useEffect(() => {
    if (!uid) return
    let cancelled = false
    setLoading(true)
    loadDays(from, toExclusive, today, dsm, uid, force > 0)
      .then((m) => { if (!cancelled) { setRowsByDay(m); setError(null) } })
      .catch((e) => { if (!cancelled) setError(String(e.message ?? e)) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [uid, from, toExclusive, today, dsm, tick, force])

  const days = useMemo(() => {
    if (!rowsByDay) return []
    const cat = makeCategorizer(catIndex)
    return [...rowsByDay.entries()].map(([key, rows]) => dayData(key, rows, catIndex, deviceMap, goals, cat))
  }, [rowsByDay, catIndex, deviceMap, goals])

  const reload = useCallback(() => setForce((x) => x + 1), [])
  return { days, loading: loading && !rowsByDay, error, reload }
}

export function dayData(key: string, rows: UsageRow[], idx: CategoryIndex, devices: Map<string, Device>, goals: Goals, cat = makeCategorizer(idx)): DayData {
  const stats = computeDay(rows, idx, devices, cat)
  return { key, rows, stats, score: stats.totalS > 0 ? scoreDay(stats, goals) : null }
}

export const starsOf = (d: DayData | undefined): Stars | null => (d?.score ? d.score.stars : null)

// Raw events (timeline) -----------------------------------------------------------------------

export interface RawEvent {
  device_id: string
  source: 'app' | 'window' | 'web' | 'background'
  app: string
  app_name: string | null
  title: string | null
  domain: string | null
  url: string | null
  started_at: string
  duration_s: number
}

// Activity (Build 23): every view is built from events, resolved so no minute counts twice. ------


export interface ActDay {
  key: string
  events: Ev[]
  act: Activity
  stats: DayStats
  score: DayScore | null
}

const evCache = new Map<string, Ev[]>()
let evUser = ''
const EV_COLS = 'device_id,source,app,app_name,title,domain,url,yt_channel,yt_category,started_at,duration_s'

/** One day's events, cut to the day (a session running past midnight counts on both sides). */
async function fetchDayEvents(key: string, dsm: number): Promise<Ev[]> {
  const a = dayStartAt(key, dsm).getTime()
  const b = dayStartAt(addKey(key, 1), dsm).getTime()
  const out: Ev[] = []
  for (let i = 0; i < 100; i++) {
    const { data, error } = await supabase.from('usage_events').select(EV_COLS)
      .gte('started_at', new Date(a - 3 * 3600_000).toISOString()).lt('started_at', new Date(b).toISOString())
      .order('started_at').range(i * 1000, i * 1000 + 999)
    if (error) throw new Error(error.message)
    for (const r of (data ?? []) as (RawEvent & { yt_channel: string | null; yt_category: string | null })[]) {
      const s0 = Date.parse(r.started_at)
      const s = Math.max(a, s0), e = Math.min(b, s0 + r.duration_s * 1000)
      if (e > s) out.push({ device_id: r.device_id, source: r.source, app: r.app, app_name: r.app_name, title: r.title, domain: r.domain, url: r.url, yt_channel: r.yt_channel, yt_category: r.yt_category, s, e })
    }
    if (!data || data.length < 1000) break
  }
  return out
}

async function pool<T>(items: T[], n: number, fn: (t: T) => Promise<void>) {
  const q = [...items]
  await Promise.all(Array.from({ length: Math.min(n, q.length) }, async () => { while (q.length) await fn(q.shift()!) }))
}

/** Days in [from, to): events, resolved activity, stats and stars. Finished days are fetched once. */
export function useActivity(from: string, toExclusive: string): { days: ActDay[]; loading: boolean; error: string | null } {
  const { session, settings, catIndex, deviceMap, goals, aliases } = useStore()
  const [evs, setEvs] = useState<Map<string, Ev[]> | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const tick = useLiveTick()
  const dsm = settings?.day_start_minute ?? 0
  const today = todayKey(dsm)
  const uid = session?.user.id ?? ''
  useEffect(() => {
    if (!uid) return
    if (evUser !== uid) { evCache.clear(); evUser = uid }
    let cancelled = false
    setLoading(true)
    const keys = range(from, toExclusive).filter((k) => k <= today)
    const missing = keys.filter((k) => k >= today || !evCache.has(`${dsm}|${k}`))
    pool(missing, 6, async (k) => { evCache.set(`${dsm}|${k}`, await fetchDayEvents(k, dsm)) })
      .then(() => { if (!cancelled) { setEvs(new Map(keys.map((k) => [k, evCache.get(`${dsm}|${k}`) ?? []]))); setError(null) } })
      .catch((e) => { if (!cancelled) setError(String(e.message ?? e)) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [uid, from, toExclusive, today, dsm, tick])
  const days = useMemo(() => {
    if (!evs) return []
    const cat = makeCategorizer(catIndex)
    // Events of an older install of a browser belong to the one it was folded into.
    const fold = (l: Ev[]) => (aliases.size ? l.map((e) => (aliases.has(e.device_id) ? { ...e, device_id: aliases.get(e.device_id)! } : e)) : l)
    return [...evs.entries()].map(([key, events]) => actDay(key, fold(events), catIndex, deviceMap, goals, cat))
  }, [evs, catIndex, deviceMap, goals, aliases])
  return { days, loading: loading && !evs, error }
}

export function actDay(key: string, events: Ev[], idx: CategoryIndex, devices: Map<string, Device>, goals: Goals, cat = makeCategorizer(idx)): ActDay {
  const act = activityOf(events, idx, devices, cat)
  return { key, events, act, stats: act.stats, score: act.stats.totalS > 0 ? scoreDay(act.stats, goals) : null }
}

/** The same day on one computer or phone only. */
export function onMachine(d: ActDay, machine: string, idx: CategoryIndex, devices: Map<string, Device>, goals: Goals): ActDay {
  if (machine === 'all') return d
  return actDay(d.key, d.events.filter((e) => (d.act.machine.get(e.device_id) ?? e.device_id) === machine), idx, devices, goals)
}

/** A week or month as one: apps and the split over all its days; stars are the average of its days. */
export function periodOf(days: ActDay[], key: string, idx: CategoryIndex, devices: Map<string, Device>, goals: Goals): ActDay {
  const p = actDay(key, days.flatMap((d) => d.events), idx, devices, goals)
  const scored = days.filter((d) => d.score)
  const avg = scored.length ? scored.reduce((a, d) => a + d.score!.score, 0) / scored.length : 0
  return { ...p, score: scored.length ? { ...p.score!, score: Math.round(avg), stars: starsFor(avg) } : null }
}
