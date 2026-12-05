// Trends: a week or a month at a time. Day by day, then where the time went over the period.
import { useMemo, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { useStore } from '../store'
import { addKey, dayData, daysInMonth, iso, monthLabel, monthStart, parseIso, todayKey, useDays, type DayData } from '../data'
import { fmtDuration, levelFor, starsFor } from '../../../shared/stats'
import { Icon } from '../ui/Icon'
import { Empty, IBtn, Seg, Stars, cx } from '../ui/kit'
import { Where } from '../activity/Where'
import { DeviceMenu } from '../activity/DeviceMenu'
import { WORTH, anyRated, split, type Worth } from '../activity/worth'
import { Hero, filterDay } from './Today'

type Span = 'week' | 'month'

export function TrendsPage() {
  const { span = 'week', key = '' } = useParams()
  const { settings } = useStore()
  const today = todayKey(settings?.day_start_minute ?? 0)
  if (span !== 'week' && span !== 'month') return <Navigate to="/trends" replace />
  const k = key || today
  if (!/^\d{4}-\d{2}(-\d{2})?$/.test(k)) return <Navigate to="/trends" replace />
  const full = k.length === 7 ? `${k}-01` : k
  if (isNaN(parseIso(full).getTime())) return <Navigate to="/trends" replace />
  // A week is the seven days ending on its date (Last 7 days by default); a month is a calendar month.
  const end = span === 'week' ? (full > today ? today : full) : ''
  const start = span === 'week' ? addKey(end, -6) : monthStart(full)
  return <Period key={`${span}${start}`} span={span} start={start} />
}

function nextMonth(start: string, n: number) {
  const d = parseIso(start)
  d.setMonth(d.getMonth() + n)
  return iso(d)
}

/** One giant day for a period, rated as the average of its days. */
function merge(days: DayData[], key: string, ctx: ReturnType<typeof useStore>): DayData {
  const m = dayData(key, days.flatMap((d) => d.rows), ctx.catIndex, ctx.deviceMap, ctx.goals)
  const scored = days.filter((d) => d.score)
  const avg = scored.length ? scored.reduce((a, d) => a + d.score!.score, 0) / scored.length : 0
  return { ...m, score: scored.length ? { ...m.score!, score: Math.round(avg), stars: starsFor(avg) } : null }
}

function Period({ span, start }: { span: Span; start: string }) {
  const ctx = useStore()
  const nav = useNavigate()
  const today = todayKey(ctx.settings?.day_start_minute ?? 0)
  const [device, setDevice] = useState('all')
  const [selected, setSelected] = useState<string | null>(null)
  const end = span === 'week' ? addKey(start, 7) : nextMonth(start, 1)
  const prevStart = span === 'week' ? addKey(start, -7) : nextMonth(start, -1)
  const last = end < addKey(today, 1) ? end : addKey(today, 1)
  const { days: loaded, loading } = useDays(prevStart, last)
  const days = useMemo(() => loaded.filter((d) => d.key >= start).map((d) => filterDay(d, device, ctx)!), [loaded, start, device, ctx])
  const prevDays = useMemo(() => loaded.filter((d) => d.key < start).map((d) => filterDay(d, device, ctx)!), [loaded, start, device, ctx])
  const allMerged = useMemo(() => merge(loaded.filter((d) => d.key >= start), start, ctx), [loaded, start, ctx])
  const d = useMemo(() => merge(days, start, ctx), [days, start, ctx])
  const tracked = days.filter((x) => x.stats.totalS > 0)
  const prevTracked = prevDays.filter((x) => x.stats.totalS > 0)
  const prevAvg = prevTracked.length ? prevTracked.reduce((a, x) => a + x.stats.totalS, 0) / prevTracked.length : 0
  const level = tracked.filter((x) => x.key < today).length >= 3 ? levelFor(d.score?.score ?? 0) : null
  const isNow = start <= today && today < end
  const lastDay = addKey(end, -1)
  const range = `${parseIso(start).toLocaleDateString([], { day: 'numeric', month: 'short' })} – ${parseIso(lastDay).toLocaleDateString([], { day: 'numeric', month: 'short' })}`
  const title = span === 'week' ? (lastDay === today ? 'Last 7 days' : range) : monthLabel(start, today)
  const sub = span === 'week' ? (lastDay === today ? range : parseIso(lastDay).getFullYear().toString()) : parseIso(start).toLocaleDateString([], { month: 'long', year: 'numeric' })
  // Weeks are addressed by their last day.
  const go = (s: Span, k: string) => nav(s === 'week' ? (k >= today ? '/trends' : `/trends/week/${k}`) : `/trends/month/${k.slice(0, 7)}`)

  return (
    <>
      <div className="page-head v2">
        <div className="title">
          <h1 className="t-hl">{title}</h1>
          <span className="t-bm c-muted">{title === sub ? 'Every device together' : sub}</span>
        </div>
        <div className="actions">
          <Seg<Span> value={span} onChange={(s) => go(s, s === 'week' ? (isNow ? today : addKey(end, -1)) : monthStart(lastDay))} items={[{ value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }]} />
          <DeviceMenu value={device} onChange={setDevice} stats={allMerged.stats} />
          <div className="daynav">
            <IBtn icon="chevLeft" label={span === 'week' ? '7 days before' : 'Month before'} onClick={() => go(span, span === 'week' ? addKey(start, -1) : prevStart)} />
            {!isNow && <button type="button" className="daynav-mid state" onClick={() => go(span, today)}>{span === 'week' ? 'Last 7 days' : 'This month'}</button>}
            <IBtn icon="chevRight" label={span === 'week' ? '7 days after' : 'Month after'} onClick={() => go(span, span === 'week' ? addKey(end, 6) : end)} disabled={end > today} />
          </div>
        </div>
      </div>

      {loading ? <><div className="skeleton" style={{ height: 156 }} /><div className="skeleton" style={{ height: 240 }} /></> : !tracked.length ? (
        <div className="card pad"><Empty icon={span === 'week' ? 'week' : 'month'} title="Nothing tracked" /></div>
      ) : (
        <>
          <Hero d={d} per={tracked.length} prevTotal={prevAvg} goals={ctx.goals} device={device} periodWord={span === 'week' ? 'the 7 days before' : 'the month before'}
            extra={level && <span className="level-chip" data-tip="From the average of these days"><Icon name="trophy" size={16} />{level.name}</span>} />
          <section className="card pad">
            <div className="card-head"><span className="t-tm">{span === 'week' ? 'Day by day' : 'Calendar'}</span></div>
            {span === 'week' ? <WeekBars days={days} start={start} today={today} /> : <MonthGrid days={days} start={start} today={today} />}
          </section>
          <section className="card flush">
            <Where stats={d.stats} selected={selected} onSelect={setSelected} colorBy={anyRated(d.stats) ? 'worth' : 'plain'} period={span} />
          </section>
        </>
      )}
    </>
  )
}

function stack(x: DayData): { w: Worth; s: number }[] {
  if (!anyRated(x.stats)) return [{ w: 'neutral', s: x.stats.totalS }]
  const p = split(x.stats)
  return (['wasted', 'neutral', 'good'] as Worth[]).map((w) => ({ w, s: p[w] }))
}

function WeekBars({ days, start, today }: { days: DayData[]; start: string; today: string }) {
  const nav = useNavigate()
  const byKey = new Map(days.map((x) => [x.key, x]))
  const list = Array.from({ length: 7 }, (_, i) => addKey(start, i))
  const max = Math.max(3600, ...days.map((x) => x.stats.totalS))
  const rated = days.some((x) => anyRated(x.stats))
  return (
    <div className="wbars">
      {list.map((k) => {
        const x = byKey.get(k)
        const s = x?.stats.totalS ?? 0
        const future = k > today
        return (
          <button key={k} type="button" className={cx('wbar state', k === today && 'today')} disabled={future || !s} onClick={() => nav(k === today ? '/' : `/day/${k}`)}>
            <span className="t-num v">{s ? fmtDuration(s) : ''}</span>
            <span className="col-box">
              <span className="col-fill" style={{ height: `${(s / max) * 100}%` }}>
                {x && stack(x).map((p) => p.s > 0 && <i key={p.w} style={{ flexGrow: p.s, background: rated ? WORTH[p.w].color : 'var(--primary)' }} />)}
              </span>
            </span>
            <span className="d">{parseIso(k).toLocaleDateString([], { weekday: 'short' })}</span>
            <span className="st">{x?.score ? <Stars n={x.score.stars} size={11} label={false} /> : null}</span>
          </button>
        )
      })}
    </div>
  )
}

function MonthGrid({ days, start, today }: { days: DayData[]; start: string; today: string }) {
  const nav = useNavigate()
  const byKey = new Map(days.map((x) => [x.key, x]))
  const n = daysInMonth(start)
  const lead = (parseIso(start).getDay() + 6) % 7
  const max = Math.max(3600, ...days.map((x) => x.stats.totalS))
  return (
    <div className="mgrid">
      {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((w) => <span key={w} className="dow">{w}</span>)}
      {Array.from({ length: lead }, (_, i) => <span key={`o${i}`} />)}
      {Array.from({ length: n }, (_, i) => {
        const k = addKey(start, i)
        const x = byKey.get(k)
        const s = x?.stats.totalS ?? 0
        const parts = x && anyRated(x.stats) ? split(x.stats) : null
        return (
          <button key={k} type="button" className={cx('mcell state', k === today && 'today', !s && 'none')} disabled={!s} onClick={() => nav(k === today ? '/' : `/day/${k}`)}
            style={{ ['--a' as string]: `${Math.round(4 + (s / max) * 22)}%` }}>
            <span className="n">{i + 1}</span>
            {s > 0 && <span className="t t-num">{fmtDuration(s)}</span>}
            {parts && <span className="mini">{(['good', 'neutral', 'wasted'] as Worth[]).map((w) => parts[w] > 0 && <i key={w} style={{ flexGrow: parts[w], background: WORTH[w].color }} />)}</span>}
          </button>
        )
      })}
    </div>
  )
}
