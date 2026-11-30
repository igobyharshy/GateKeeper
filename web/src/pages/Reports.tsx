// Usage reports, Your Hour style: Daily / Weekly / Monthly lists, each with stars.
import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useStore } from '../store'
import { addKey, dayLabel, monthLabel, monthStart, parseIso, todayKey, useDays, weekLabel, weekStart, iso, type DayData } from '../data'
import { average, fmtDuration, starsFor, groupOf } from '../../../shared/stats'
import { Btn, Stars, Tabs } from '../ui/kit'
import { RatingSplit, Trend } from '../report/parts'
import { Icon } from '../ui/Icon'

type View = 'daily' | 'weekly' | 'monthly'

export default function Reports() {
  const [sp, setSp] = useSearchParams()
  const view = (sp.get('view') as View) || 'daily'
  return (
    <>
      <div className="page-head">
        <div className="title">
          <h1 className="t-hl">Usage reports</h1>
          <span className="t-bm c-muted">Every device together. Open a day, week or month for the details.</span>
        </div>
      </div>
      <Tabs<View> value={view} onChange={(v) => setSp({ view: v }, { replace: true })}
        items={[{ value: 'daily', label: 'Daily' }, { value: 'weekly', label: 'Weekly' }, { value: 'monthly', label: 'Monthly' }]} />
      {view === 'daily' && <DailyList />}
      {view === 'weekly' && <WeeklyList />}
      {view === 'monthly' && <MonthlyList />}
    </>
  )
}

function useToday() {
  const { settings } = useStore()
  return todayKey(settings?.day_start_minute ?? 0)
}

function Loading() {
  return <div className="col gap-8">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 76 }} />)}</div>
}

function DailyList() {
  const today = useToday()
  const { deviceMap } = useStore()
  const nav = useNavigate()
  const [n, setN] = useState(14)
  const { days, loading } = useDays(addKey(today, -n + 1), addKey(today, 1))
  if (loading) return <Loading />
  const list = [...days].reverse()
  // Each bar is as long as its day (longest day = full width), split by how you rated the time.
  const maxS = Math.max(1, ...list.map((d) => d.stats.totalS))
  return (
    <div className="col gap-8">
      <div className="rows">
        {list.map((d, i) => {
          const prev = list[i + 1]
          const phone = [...d.stats.byDevice.entries()].filter(([id]) => groupOf(deviceMap.get(id)?.kind) === 'phone').reduce((a, [, s]) => a + s, 0)
          return (
            <button key={d.key} className="r click" onClick={() => nav(`/reports/day/${d.key}`)} style={{ minHeight: 76 }}>
              <span className="lead-icon"><span className="t-ll">{parseIso(d.key).getDate()}</span></span>
              <span className="text">
                <span className="row gap-8"><span className="t-tm">{dayLabel(d.key, today)}</span>{d.key !== today && dayLabel(d.key, today).length < 10 && <span className="t-bs c-faint">{parseIso(d.key).toLocaleDateString([], { day: 'numeric', month: 'short' })}</span>}</span>
                <Stars n={d.score ? d.score.stars : null} size={16} />
                {d.stats.totalS > 0 && <span style={{ display: 'block', width: `${Math.max(4, (d.stats.totalS / maxS) * 100)}%` }}><RatingSplit stats={d.stats} /></span>}
              </span>
              <span className="end">
                <span className="col" style={{ alignItems: 'flex-end' }}>
                  <span className="t-hs t-num">{d.stats.totalS ? fmtDuration(d.stats.totalS) : '–'}</span>
                  <span className="row gap-6 t-bs c-muted">
                    {d.stats.totalS > 0 && <><Icon name="phone" size={14} />{fmtDuration(phone)}<Icon name="pc" size={14} />{fmtDuration(d.stats.totalS - phone)}</>}
                  </span>
                  {prev && <Trend now={d.stats.totalS} before={prev.stats.totalS} />}
                </span>
                <Icon name="chevRight" className="c-muted" />
              </span>
            </button>
          )
        })}
      </div>
      <Btn kind="text" icon="add" style={{ alignSelf: 'flex-start' }} onClick={() => setN(n + 14)}>Older days</Btn>
    </div>
  )
}

export interface PeriodSummary {
  days: DayData[]
  withData: DayData[]
  avgS: number
  totalS: number
  avgScore: number
  stars: ReturnType<typeof starsFor> | null
}

export function summarize(days: DayData[]): PeriodSummary {
  const withData = days.filter((d) => d.stats.totalS > 0)
  const totalS = withData.reduce((a, d) => a + d.stats.totalS, 0)
  const avgScore = average(withData.map((d) => d.score!.score))
  return { days, withData, totalS, avgS: withData.length ? totalS / withData.length : 0, avgScore, stars: withData.length ? starsFor(avgScore) : null }
}

function WeeklyList() {
  const today = useToday()
  const nav = useNavigate()
  const [weeks, setWeeks] = useState(6)
  const thisWeek = weekStart(today)
  const from = addKey(thisWeek, -7 * (weeks - 1))
  const { days, loading } = useDays(from, addKey(thisWeek, 7))
  const list = useMemo(() => {
    const out: { start: string; s: PeriodSummary }[] = []
    for (let w = 0; w < weeks; w++) {
      const start = addKey(thisWeek, -7 * w)
      out.push({ start, s: summarize(days.filter((d) => d.key >= start && d.key < addKey(start, 7))) })
    }
    return out
  }, [days, weeks, thisWeek])
  if (loading) return <Loading />
  return (
    <div className="col gap-8">
      <div className="rows">
        {list.map(({ start, s }, i) => {
          const prev = list[i + 1]?.s
          const max = Math.max(3600, ...s.days.map((d) => d.stats.totalS))
          return (
            <button key={start} className="r click" style={{ minHeight: 88 }} onClick={() => nav(`/reports/week/${start}`)}>
              <span className="lead-icon"><Icon name="week" /></span>
              <span className="text">
                <span className="t-tm">{weekLabel(start, today)}</span>
                <Stars n={s.stars} size={16} />
                <span className="t-bs c-muted">{s.withData.length ? `${s.withData.length} day${s.withData.length > 1 ? 's' : ''} tracked · ${s.days.filter((d) => (d.score?.stars ?? 0) >= 3).length} good` : 'No data'}</span>
              </span>
              <span className="rep-mini" aria-hidden>
                {Array.from({ length: 7 }, (_, k) => {
                  const d = s.days.find((x) => x.key === addKey(start, k))
                  return <i key={k} className={d?.stats.totalS ? '' : 'none'} style={{ height: `${((d?.stats.totalS ?? 0) / max) * 100}%` }} />
                })}
              </span>
              <span className="end">
                <span className="col" style={{ alignItems: 'flex-end' }}>
                  <span className="t-hs t-num">{s.avgS ? fmtDuration(s.avgS) : '–'}</span>
                  <span className="t-bs c-muted">a day</span>
                  {prev && <Trend now={s.avgS} before={prev.avgS} />}
                </span>
                <Icon name="chevRight" className="c-muted" />
              </span>
            </button>
          )
        })}
      </div>
      <Btn kind="text" icon="add" style={{ alignSelf: 'flex-start' }} onClick={() => setWeeks(weeks + 4)}>Older weeks</Btn>
    </div>
  )
}

function MonthlyList() {
  const today = useToday()
  const nav = useNavigate()
  const [months, setMonths] = useState(3)
  const first = useMemo(() => {
    const d = parseIso(monthStart(today))
    d.setMonth(d.getMonth() - (months - 1))
    return iso(d)
  }, [today, months])
  const { days, loading } = useDays(first, addKey(today, 1))
  const list = useMemo(() => {
    const out: { start: string; s: PeriodSummary }[] = []
    for (let m = 0; m < months; m++) {
      const d = parseIso(monthStart(today))
      d.setMonth(d.getMonth() - m)
      const start = iso(d)
      const next = new Date(d)
      next.setMonth(next.getMonth() + 1)
      out.push({ start, s: summarize(days.filter((x) => x.key >= start && x.key < iso(next))) })
    }
    return out
  }, [days, months, today])
  if (loading) return <Loading />
  return (
    <div className="col gap-8">
      <div className="rows">
        {list.map(({ start, s }, i) => {
          const prev = list[i + 1]?.s
          return (
            <button key={start} className="r click" style={{ minHeight: 80 }} onClick={() => nav(`/reports/month/${start}`)}>
              <span className="lead-icon"><Icon name="month" /></span>
              <span className="text">
                <span className="t-tm">{monthLabel(start, today)}</span>
                <Stars n={s.stars} size={16} />
                <span className="t-bs c-muted">{s.withData.length ? `${s.withData.length} days tracked · ${fmtDuration(s.totalS)} in total` : 'No data'}</span>
              </span>
              <span className="end">
                <span className="col" style={{ alignItems: 'flex-end' }}>
                  <span className="t-hs t-num">{s.avgS ? fmtDuration(s.avgS) : '–'}</span>
                  <span className="t-bs c-muted">a day</span>
                  {prev && <Trend now={s.avgS} before={prev.avgS} />}
                </span>
                <Icon name="chevRight" className="c-muted" />
              </span>
            </button>
          )
        })}
      </div>
      <Btn kind="text" icon="add" style={{ alignSelf: 'flex-start' }} onClick={() => setMonths(months + 3)}>Older months</Btn>
    </div>
  )
}
