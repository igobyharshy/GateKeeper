// One day / week / month: device tabs, stars, top apps and titles, categories, hours, timeline.
import { useMemo, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { useStore } from '../store'
import { addKey, dayData, dayLabel, daysInMonth, monthLabel, monthStart, parseIso, todayKey, useDays, useEvents, weekLabel, weekStart, iso, type DayData } from '../data'
import { fmtDuration, groupOf, machineOf, starsFor } from '../../../shared/stats'
import { Icon } from '../ui/Icon'
import { IBtn, Stars, cx } from '../ui/kit'
import { HourChart, Sunburst, Timeline } from '../report/charts'
import { CategoryBreakdown, DeviceTabs, RatingSplit, TopTitles, Trend, UsageList } from '../report/parts'
import { summarize } from './Reports'

function Head({ title, sub, back, prev, next }: { title: string; sub?: string; back: string; prev?: string; next?: string }) {
  const nav = useNavigate()
  return (
    <div className="page-head" style={{ alignItems: 'center' }}>
      <IBtn icon="back" label="Back to reports" onClick={() => nav(back)} />
      <div className="title">
        <h1 className="t-hl">{title}</h1>
        {sub && <span className="t-bm c-muted">{sub}</span>}
      </div>
      <div className="actions">
        <IBtn icon="chevLeft" label="Previous" kind="tonal" onClick={() => prev && nav(prev)} disabled={!prev} />
        <IBtn icon="chevRight" label="Next" kind="tonal" onClick={() => next && nav(next)} disabled={!next} />
      </div>
    </div>
  )
}

function useDevice(): [string, (v: string) => void] {
  return useState('all')
}

function filterDay(d: DayData | undefined, device: string, ctx: ReturnType<typeof useStore>): DayData | undefined {
  if (!d || device === 'all') return d
  return dayData(d.key, d.rows.filter((r) => machineOf(r.device_id, ctx.deviceMap) === device), ctx.catIndex, ctx.deviceMap, ctx.goals)
}

function SummaryStats({ d, prevTotal, showSplit, periodNote, per = 1 }: { d: DayData; prevTotal?: number; showSplit: boolean; periodNote?: string; per?: number }) {
  const { deviceMap } = useStore()
  const k = 1 / Math.max(1, per)
  const phone = k * [...d.stats.byDevice.entries()].filter(([id]) => groupOf(deviceMap.get(id)?.kind) === 'phone').reduce((a, [, s]) => a + s, 0)
  d = { ...d, stats: { ...d.stats, totalS: d.stats.totalS * k, lowS: d.stats.lowS * k, goodS: d.stats.goodS * k } }
  return (
    <div className="grid stats">
      <div className="stat">
        <span className="t-bs">{periodNote ?? 'Total'}</span>
        <span className="big">{fmtDuration(d.stats.totalS)}</span>
        {prevTotal != null && <span className="row gap-6 t-bs"><Trend now={d.stats.totalS} before={prevTotal} /><span>vs before</span></span>}
      </div>
      <div className="stat">
        <span className="t-bs">Rating</span>
        <span style={{ padding: '6px 0' }}><Stars n={d.score ? d.score.stars : null} size={24} /></span>
        <span className="t-bs">{d.score ? `${d.score.score} of 100` : 'No data'}</span>
      </div>
      <div className="stat">
        <span className="t-bs">Low-rated time</span>
        <span className="big" style={{ color: d.stats.lowS ? 'var(--r-bad)' : undefined }}>{fmtDuration(d.stats.lowS)}</span>
        <span className="t-bs">Categories rated below 5</span>
      </div>
      <div className="stat">
        <span className="t-bs">Well spent</span>
        <span className="big" style={{ color: d.stats.goodS ? 'var(--r-good)' : undefined }}>{fmtDuration(d.stats.goodS)}</span>
        <span className="t-bs">Rated 6 or more</span>
      </div>
      {showSplit && (
        <div className="stat">
          <span className="t-bs">Phone · PC</span>
          <span className="big" style={{ fontSize: 22 }}>{fmtDuration(phone)} · {fmtDuration(d.stats.totalS - phone)}</span>
          <div className="split" style={{ height: 6 }}><i style={{ width: `${(phone / (d.stats.totalS || 1)) * 100}%`, background: 'var(--phone)' }} /><i style={{ flex: 1, background: 'var(--pc)' }} /></div>
        </div>
      )}
    </div>
  )
}

function Body({ d, device }: { d: DayData; device: string }) {
  const { catIndex, deviceMap } = useStore()
  return (
    <div className="grid report">
      <div className="col gap-16">
        <div className="card pad">
          <div className="card-head"><span className="t-tm">Top apps and sites</span><span className="t-bs c-muted">Bars: share of all time · colour: your rating</span></div>
          <UsageList items={d.stats.items} total={d.stats.totalS} devices={deviceMap} idx={catIndex} limit={12} showDevices={device === 'all'} />
        </div>
        <div className="card pad">
          <div className="card-head"><span className="t-tm">Top window and tab titles</span><span className="t-bs c-muted">What exactly you watched, read or worked on</span></div>
          <TopTitles stats={d.stats} idx={catIndex} />
        </div>
      </div>
      <div className="col gap-16">
        <div className="card pad">
          <div className="card-head"><span className="t-tm">Categories</span></div>
          {d.stats.totalS > 0 ? (
            <>
              <div className="sunburst" style={{ justifyContent: 'center' }}><Sunburst stats={d.stats} idx={catIndex} /></div>
              <RatingSplit stats={d.stats} />
              <CategoryBreakdown stats={d.stats} idx={catIndex} />
            </>
          ) : <div className="t-bm c-muted">No time here.</div>}
        </div>
      </div>
    </div>
  )
}

function DayReportBody({ dateKey: key }: { dateKey: string }) {
  const ctx = useStore()
  const { settings, catIndex, deviceMap, devices } = ctx
  const dsm = settings?.day_start_minute ?? 0
  const today = todayKey(dsm)
  const [device, setDevice] = useDevice()
  const { days, loading } = useDays(addKey(key, -1), addKey(key, 1))
  const { events } = useEvents(key)
  const all = days.find((d) => d.key === key)
  const prevAll = days.find((d) => d.key === addKey(key, -1))
  const d = useMemo(() => filterDay(all, device, ctx), [all, device, ctx])
  const prev = useMemo(() => filterDay(prevAll, device, ctx), [prevAll, device, ctx])
  const evs = device === 'all' ? events : events.filter((e) => machineOf(e.device_id, deviceMap) === device)
  const dayStartMs = parseIso(key).getTime() + dsm * 60_000

  return (
    <>
      <Head title={dayLabel(key, today, true)} sub={key === today ? 'So far today' : parseIso(key).toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' })}
        back="/reports" prev={`/reports/day/${addKey(key, -1)}`} next={key < today ? `/reports/day/${addKey(key, 1)}` : undefined} />
      <DeviceTabs devices={devices} value={device} onChange={setDevice} stats={all?.stats} />
      {loading || !d ? <div className="skeleton" style={{ height: 240 }} /> : d.stats.totalS === 0 ? (
        <div className="card pad"><div className="empty"><Icon name="today" /><div className="t-tm">Nothing tracked{device === 'all' ? ' this day' : ' on this device'}</div></div></div>
      ) : (
        <>
          <SummaryStats d={d} prevTotal={prev?.stats.totalS} showSplit={device === 'all'} />
          <div className="card pad">
            <div className="card-head"><span className="t-tm">Hour by hour</span><span className="t-bs c-muted">Coloured by your category ratings</span></div>
            <HourChart events={evs} idx={catIndex} devices={deviceMap} dayStart={dsm} />
          </div>
          <Body d={d} device={device} />
          <div className="card pad">
            <div className="card-head"><span className="t-tm">Timeline</span><span className="t-bs c-muted">Every app and tab in order, one row per device. Point at a block for details.</span></div>
            <Timeline events={evs} idx={catIndex} devices={deviceMap} dayStartMs={dayStartMs} />
          </div>
        </>
      )}
    </>
  )
}

function merge(days: DayData[], key: string, ctx: ReturnType<typeof useStore>, device: string): DayData {
  const rows = days.flatMap((d) => d.rows).filter((r) => device === 'all' || machineOf(r.device_id, ctx.deviceMap) === device)
  const m = dayData(key, rows, ctx.catIndex, ctx.deviceMap, ctx.goals)
  // A period's rating is the average of its days, not one giant day.
  const per = days.map((d) => (device === 'all' ? d : filterDay(d, device, ctx)!)).filter((d) => d.score)
  const avg = per.length ? per.reduce((a, d) => a + d.score!.score, 0) / per.length : 0
  return { ...m, score: per.length ? { ...m.score!, score: Math.round(avg), stars: starsFor(avg) } : null }
}

function WeekReportBody({ dateKey: key }: { dateKey: string }) {
  const ctx = useStore()
  const nav = useNavigate()
  const today = todayKey(ctx.settings?.day_start_minute ?? 0)
  const start = weekStart(key)
  const [device, setDevice] = useDevice()
  const { days, loading } = useDays(start, addKey(start, 7))
  const s = summarize(days)
  const all = useMemo(() => merge(days, start, ctx, 'all'), [days, start, ctx])
  const d = useMemo(() => merge(days, start, ctx, device), [days, start, ctx, device])
  const perDay = days.map((x) => filterDay(x, device, ctx)!)
  const max = Math.max(3600, ...perDay.map((x) => x.stats.totalS))
  const tracked = perDay.filter((x) => x.stats.totalS)
  const best = [...tracked].sort((a, b) => (b.score?.score ?? 0) - (a.score?.score ?? 0))[0]
  return (
    <>
      <Head title={weekLabel(start, today)} sub={`${parseIso(start).toLocaleDateString([], { day: 'numeric', month: 'short' })} – ${parseIso(addKey(start, 6)).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })}`}
        back="/reports?view=weekly" prev={`/reports/week/${addKey(start, -7)}`} next={addKey(start, 7) <= today ? `/reports/week/${addKey(start, 7)}` : undefined} />
      <DeviceTabs devices={ctx.devices} value={device} onChange={setDevice} stats={all.stats} />
      {loading ? <div className="skeleton" style={{ height: 240 }} /> : !s.withData.length ? (
        <div className="card pad"><div className="empty"><Icon name="week" /><div className="t-tm">Nothing tracked this week</div></div></div>
      ) : (
        <>
          <SummaryStats d={d} per={tracked.length} showSplit={device === 'all'} periodNote="Average a day" />
          <div className="card pad">
            <div className="card-head"><span className="t-tm">Day by day</span>{best && <span className="t-bs c-muted">Best day: {dayLabel(best.key, today)}</span>}</div>
            <div className="days7">
              {perDay.map((x) => (
                <button key={x.key} className={cx('day7 click', x.key === today && 'sel')} onClick={() => nav(`/reports/day/${x.key}`)}>
                  <span className="t-bs c-muted">{parseIso(x.key).toLocaleDateString([], { weekday: 'short' })}</span>
                  <span className="barbox" style={{ height: 140 }}><i className={x.stats.totalS ? '' : 'none'} style={{ height: `${(x.stats.totalS / max) * 100}%` }} /></span>
                  <span className="t-ll t-num">{x.stats.totalS ? fmtDuration(x.stats.totalS) : '–'}</span>
                  {x.score ? (
                    <>
                      <span className="stars-full"><Stars n={x.score.stars} size={12} label={false} /></span>
                      <span className="stars-short t-bs">{x.score.stars}<Icon name="star" size={12} /></span>
                    </>
                  ) : <span className="t-bs c-faint">–</span>}
                </button>
              ))}
            </div>
          </div>
          <Body d={d} device={device} />
        </>
      )}
    </>
  )
}

function MonthReportBody({ dateKey: key }: { dateKey: string }) {
  const ctx = useStore()
  const nav = useNavigate()
  const today = todayKey(ctx.settings?.day_start_minute ?? 0)
  const start = monthStart(key)
  const n = daysInMonth(start)
  const end = addKey(start, n)
  const [device, setDevice] = useDevice()
  const { days, loading } = useDays(start, end < addKey(today, 1) ? end : addKey(today, 1))
  const s = summarize(days)
  const all = useMemo(() => merge(days, start, ctx, 'all'), [days, start, ctx])
  const d = useMemo(() => merge(days, start, ctx, device), [days, start, ctx, device])
  const perDay = new Map(days.map((x) => [x.key, filterDay(x, device, ctx)!]))
  const tracked = [...perDay.values()].filter((x) => x.stats.totalS)
  const lead = (parseIso(start).getDay() + 6) % 7
  const prevMonth = (() => { const x = parseIso(start); x.setMonth(x.getMonth() - 1); return iso(x) })()
  return (
    <>
      <Head title={monthLabel(start, today)} sub={parseIso(start).toLocaleDateString([], { month: 'long', year: 'numeric' })}
        back="/reports?view=monthly" prev={`/reports/month/${prevMonth}`} next={end <= today ? `/reports/month/${end}` : undefined} />
      <DeviceTabs devices={ctx.devices} value={device} onChange={setDevice} stats={all.stats} />
      {loading ? <div className="skeleton" style={{ height: 240 }} /> : !s.withData.length ? (
        <div className="card pad"><div className="empty"><Icon name="month" /><div className="t-tm">Nothing tracked this month</div></div></div>
      ) : (
        <>
          <SummaryStats d={d} per={tracked.length} showSplit={device === 'all'} periodNote="Average a day" />
          <div className="card pad">
            <div className="card-head"><span className="t-tm">Calendar</span><span className="t-bs c-muted">{tracked.filter((x) => (x.score?.stars ?? 0) >= 3).length} of {tracked.length} days with 3+ stars</span></div>
            <div className="mcal">
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((w) => <span key={w} className="dow">{w}</span>)}
              {Array.from({ length: lead }, (_, i) => <span key={`o${i}`} className="d out" />)}
              {Array.from({ length: n }, (_, i) => {
                const k = addKey(start, i)
                const x = perDay.get(k)
                const has = !!x?.stats.totalS
                return (
                  <button key={k} className={cx('d', has && 'click', k === today && 'today')} disabled={!has} onClick={() => nav(`/reports/day/${k}`)}>
                    <span className="n">{i + 1}</span>
                    {has && <><span className="t">{fmtDuration(x!.stats.totalS)}</span><Stars n={x!.score?.stars ?? 0} size={10} label={false} /></>}
                  </button>
                )
              })}
            </div>
          </div>
          <Body d={d} device={device} />
        </>
      )}
    </>
  )
}


/** A report address with a broken date goes back to the list instead of showing "Invalid Date". */
function useReportKey(month = false): string | null {
  const { key: raw = '' } = useParams()
  const key = month && /^\d{4}-\d{2}$/.test(raw) ? `${raw}-01` : raw
  const [y, m, d] = key.split('-').map(Number)
  const ok = /^\d{4}-\d{2}-\d{2}$/.test(key) && m >= 1 && m <= 12 && d >= 1 && d <= new Date(y, m, 0).getDate()
  return ok ? key : null
}

export function DayReport() {
  const key = useReportKey()
  return key ? <DayReportBody dateKey={key} /> : <Navigate to="/reports" replace />
}

export function WeekReport() {
  const key = useReportKey()
  return key ? <WeekReportBody dateKey={key} /> : <Navigate to="/reports?view=weekly" replace />
}

export function MonthReport() {
  const key = useReportKey(true)
  return key ? <MonthReportBody dateKey={key} /> : <Navigate to="/reports?view=monthly" replace />
}
