/**
 * Usage data for the reports. Rows come from the usage_rows RPC 1000 at a time (PostgREST's cap),
 * finished days are kept in memory, and each day's summary (time, stars…) is cached in
 * localStorage so the Daily / Weekly / Monthly lists open instantly.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from './supabase'
import { useStore } from './store'
import type { Device, Goals, UsageRow } from '../../shared/model'
import { clipEvents, computeDay, machineOf, makeCategorizer, scoreDay, type CategoryIndex, type DayStats, type Stars } from '../../shared/stats'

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

/** Same day, only one device's rows. */
export function forDevice(d: DayData, deviceId: string | null, idx: CategoryIndex, devices: Map<string, Device>, goals: Goals): DayData {
  if (!deviceId) return d
  return dayData(d.key, d.rows.filter((r) => machineOf(r.device_id, devices) === deviceId), idx, devices, goals)
}

export const starsOf = (d: DayData | undefined): Stars | null => (d?.score ? d.score.stars : null)

// Raw events (timeline) -----------------------------------------------------------------------

export interface RawEvent {
  device_id: string
  source: 'app' | 'window' | 'web'
  app: string
  app_name: string | null
  title: string | null
  domain: string | null
  url: string | null
  started_at: string
  duration_s: number
}

export function useEvents(key: string): { events: RawEvent[]; loading: boolean } {
  const { session, settings, deviceMap } = useStore()
  const dsm = settings?.day_start_minute ?? 0
  const tick = useLiveTick()
  const [raw, setEvents] = useState<RawEvent[]>([])
  const events = useMemo(() => clipEvents(raw, deviceMap), [raw, deviceMap])
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    if (!session) return
    let cancelled = false
    const from = dayStartAt(key, dsm).toISOString()
    const to = dayStartAt(addKey(key, 1), dsm).toISOString()
    ;(async () => {
      const out: RawEvent[] = []
      for (let i = 0; i < 100; i++) {
        const { data, error } = await supabase
          .from('usage_events')
          .select('device_id,source,app,app_name,title,domain,url,started_at,duration_s')
          .gte('started_at', from)
          .lt('started_at', to)
          .order('started_at')
          .range(i * 1000, i * 1000 + 999)
        if (error || !data) break
        out.push(...(data as RawEvent[]))
        if (data.length < 1000) break
      }
      if (!cancelled) { setEvents(out); setLoading(false) }
    })()
    return () => { cancelled = true }
  }, [session, key, dsm, tick])
  return { events, loading }
}
