import { useEffect, useMemo, useState } from 'react'
import { supabase } from './supabase'
import { useStore } from './store'
import type { UsageRow } from '../../shared/model'
import { computeDay, levelFor, scoreDay, streak, type DayScore, type DayStats } from '../../shared/stats'

export function iso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function addDays(d: Date, n: number): Date {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}

/** The local "day" that's happening now, honouring the user's start-of-day. */
export function today(dayStartMinute = 0): Date {
  const d = new Date(Date.now() - dayStartMinute * 60_000)
  d.setHours(0, 0, 0, 0)
  return d
}

export interface DayInfo {
  date: Date
  key: string
  stats: DayStats
  score: DayScore
}

export interface Usage {
  loading: boolean
  error: string | null
  week: DayInfo[]
  day: DayInfo
  hours: { hour: number; rows: UsageRow[] }[]
  rows: UsageRow[]
  level: ReturnType<typeof levelFor>
  avgScore: number
  streak: number
  reload: () => void
}

/** Loads the selected day plus the 6 before it, and that day's hours. */
export function useUsage(date: Date): Usage {
  const { session, settings, catIndex, devices, goals } = useStore()
  const [rows, setRows] = useState<UsageRow[]>([])
  const [hourRows, setHourRows] = useState<UsageRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [n, setN] = useState(0)
  const dsm = settings?.day_start_minute ?? 0
  const key = iso(date)

  useEffect(() => {
    if (!session) return
    let cancelled = false
    setLoading(true)
    const from = addDays(date, -7)
    const to = addDays(date, 2)
    const dayStart = new Date(date.getTime() + dsm * 60_000)
    const dayEnd = addDays(dayStart, 1)
    Promise.all([
      supabase.rpc('usage_rollup', { p_from: from.toISOString(), p_to: to.toISOString() }),
      supabase.rpc('usage_hours', { p_from: dayStart.toISOString(), p_to: dayEnd.toISOString() }),
    ]).then(([r, h]) => {
      if (cancelled) return
      setError(r.error?.message ?? h.error?.message ?? null)
      setRows((r.data ?? []) as UsageRow[])
      setHourRows((h.data ?? []) as UsageRow[])
      setLoading(false)
    })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, key, dsm, n])

  // Refresh every minute while open, so the PC and phone show up live, and right after the
  // Windows or Android app has synced.
  useEffect(() => {
    const bump = () => setN((x) => x + 1)
    const t = window.setInterval(bump, 60_000)
    window.addEventListener('gatekeeper:synced', bump)
    return () => {
      window.clearInterval(t)
      window.removeEventListener('gatekeeper:synced', bump)
    }
  }, [])

  return useMemo(() => {
    const devMap = new Map(devices.map((d) => [d.id, d]))
    const week: DayInfo[] = []
    for (let i = 6; i >= 0; i--) {
      const d = addDays(date, -i)
      const k = iso(d)
      const dayRows = rows.filter((r) => r.day === k)
      const stats = computeDay(dayRows, catIndex, devMap)
      week.push({ date: d, key: k, stats, score: scoreDay(stats, goals) })
    }
    const day = week[week.length - 1]
    const hours = Array.from({ length: 24 }, (_, h) => ({ hour: h, rows: [] as UsageRow[] }))
    for (const r of hourRows) {
      const local = new Date(new Date(r.hour as string).getTime() - dsm * 60_000).getHours()
      hours[local].rows.push(r)
    }
    const active = week.filter((w) => w.stats.totalS > 0)
    const avgScore = active.length ? active.reduce((a, w) => a + w.score.score, 0) / active.length : 0
    const isToday = iso(today(dsm)) === key
    return {
      loading,
      error,
      week,
      day,
      hours,
      rows: rows.filter((r) => r.day === key),
      level: levelFor(avgScore),
      avgScore: Math.round(avgScore),
      streak: streak(week.map((w) => w.score.stars), !isToday || day.score.stars >= 2),
      reload: () => setN((x) => x + 1),
    }
  }, [rows, hourRows, loading, error, catIndex, devices, goals, date, key, dsm])
}
