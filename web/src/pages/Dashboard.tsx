// The dashboard: one place for a day, a week or a month. How much, how it went, when, and where
// the time went. Every number comes from events resolved by shared/overlap.ts, so no minute is
// counted twice: not a site and its browser window, not a phone and a computer used at once.
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { useStore } from '../store'
import { addKey, dayLabel, daysInMonth, iso, monthLabel, monthStart, onMachine, parseIso, periodOf, todayKey, useActivity, type ActDay } from '../data'
import { fmtDuration, levelFor, makeCategorizer, prettyApp, ratingOf } from '../../../shared/stats'
import { evRow } from '../../../shared/overlap'
import { Icon } from '../ui/Icon'
import { Btn, Empty, IBtn, Seg, Stars, cx } from '../ui/kit'
import { Trend, deviceIcon, machinesOf, shortDevice } from '../report/parts'
import { Timeline, appColor, itemKeyOf, type ColorBy } from '../activity/Timeline'
import { Where } from '../activity/Where'
import { DeviceMenu } from '../activity/DeviceMenu'
import { WORTH, anyRated, split, worthOf, type Worth } from '../activity/worth'

export type Span = 'day' | 'week' | 'month'
const HOUR = 3600_000

/** Routes: / and /day/:key, /week[/:last-day], /month[/:yyyy-mm]. */
export function DashboardPage({ span }: { span: Span }) {
  const { key = '' } = useParams()
  const { settings } = useStore()
  const today = todayKey(settings?.day_start_minute ?? 0)
  const k = key.length === 7 ? `${key}-01` : key || today
  if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || isNaN(parseIso(k).getTime())) return <Navigate to="/" replace />
  if (span === 'day' && (k > today || (key && k === today))) return <Navigate to="/" replace />
  // A week is the seven days ending on its date; a month is a calendar month.
  const last = span === 'week' ? (k > today ? today : k) : span === 'month' ? addKey(monthStart(k), daysInMonth(k) - 1) : k
  const start = span === 'week' ? addKey(last, -6) : span === 'month' ? monthStart(k) : k
  return <View key={`${span}${start}`} span={span} start={start} last={last} today={today} />
}

function nextMonth(start: string, n: number) {
  const d = parseIso(start)
  d.setMonth(d.getMonth() + n)
  return iso(d)
}

function View({ span, start, last, today }: { span: Span; start: string; last: string; today: string }) {
  const ctx = useStore()
  const { settings, catIndex, deviceMap, goals } = ctx
  const nav = useNavigate()
  const dsm = settings?.day_start_minute ?? 0
  const [device, setDevice] = useState('all')
  const [colorBy, setColorBy] = useState<ColorBy>('apps')
  const [selected, setSelected] = useState<string | null>(null)
  const [worth, setWorth] = useState<Worth | null>(null)
  const whereRef = useRef<HTMLDivElement>(null)

  const end = addKey(last, 1)
  const prevStart = span === 'day' ? addKey(start, -1) : span === 'week' ? addKey(start, -7) : nextMonth(start, -1)
  const { days: loaded, loading, error } = useActivity(prevStart, end > addKey(today, 1) ? addKey(today, 1) : end)
  const narrow = (d: ActDay) => onMachine(d, device, catIndex, deviceMap, goals)
  const days = useMemo(() => loaded.filter((d) => d.key >= start).map(narrow), [loaded, start, device, catIndex, deviceMap, goals]) // eslint-disable-line react-hooks/exhaustive-deps
  const before = useMemo(() => loaded.filter((d) => d.key < start).map(narrow), [loaded, start, device, catIndex, deviceMap, goals]) // eslint-disable-line react-hooks/exhaustive-deps
  const whole = useMemo(() => (span === 'day' ? loaded.find((d) => d.key === start) : periodOf(loaded.filter((d) => d.key >= start), start, catIndex, deviceMap, goals)), [loaded, start, span, catIndex, deviceMap, goals])
  const d = useMemo(() => (span === 'day' ? days[0] : days.length ? periodOf(days, start, catIndex, deviceMap, goals) : undefined), [days, span, start, catIndex, deviceMap, goals])
  const tracked = days.filter((x) => x.stats.totalS > 0)
  const prevTracked = before.filter((x) => x.stats.totalS > 0)
  const prevAvg = prevTracked.length ? prevTracked.reduce((a, x) => a + x.stats.totalS, 0) / prevTracked.length : 0
  const rated = !!d && (anyRated(d.stats) || days.some((x) => anyRated(x.stats)))
  const isNow = start <= today && today <= last

  const go = (s: Span, k: string) => {
    setSelected(null)
    setWorth(null)
    if (s === 'day') nav(k >= today ? '/' : `/day/${k}`)
    else if (s === 'week') nav(k >= today ? '/week' : `/week/${k}`)
    else nav(k.slice(0, 7) >= today.slice(0, 7) ? '/month' : `/month/${k.slice(0, 7)}`)
  }
  const anchor = last > today ? today : last
  const range = `${parseIso(start).toLocaleDateString([], { day: 'numeric', month: 'short' })} – ${parseIso(last).toLocaleDateString([], { day: 'numeric', month: 'short' })}`
  const title = span === 'day' ? dayLabel(start, today) : span === 'week' ? (last === today ? 'Last 7 days' : range) : monthLabel(start, today)
  const sub = span === 'day'
    ? parseIso(start).toLocaleDateString([], start >= addKey(today, -1) ? { weekday: 'long', day: 'numeric', month: 'long' } : { day: 'numeric', month: 'long', year: 'numeric' })
    : span === 'week' ? (last === today ? range : parseIso(last).getFullYear().toString()) : parseIso(start).toLocaleDateString([], { month: 'long', year: 'numeric' })
  const pick = (k: string | null) => {
    setSelected(k)
    if (k && whereRef.current && whereRef.current.getBoundingClientRect().top > window.innerHeight - 120) whereRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  const level = span !== 'day' && tracked.filter((x) => x.key < today).length >= 3 ? levelFor(d?.score?.score ?? 0) : null

  return (
    <>
      <div className="page-head v2">
        <div className="title">
          <h1 className="t-hl">{title}</h1>
          <span className="t-bm c-muted">{sub}</span>
        </div>
        <div className="actions">
          <Seg<Span> value={span} onChange={(s) => go(s, s === 'month' ? anchor : anchor)}
            items={[{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }]} />
          <DeviceMenu value={device} onChange={setDevice} stats={whole?.stats} />
          <PeriodNav span={span} start={start} last={last} today={today} isNow={isNow} onGo={(k) => go(span, k)} />
        </div>
      </div>

      {error && <div className="notice"><Icon name="warn" /><span className="t-bm">Couldn't load your usage: {error}</span></div>}

      {ctx.devices.length === 0 && !loading ? (
        <div className="card pad">
          <Empty icon="devices" title="No devices yet" body="Install Gatekeeper on your computer, browser or phone and sign in."
            action={<Btn icon="download" onClick={() => nav('/settings/devices')} style={{ marginTop: 12 }}>Get Gatekeeper</Btn>} />
        </div>
      ) : loading || !d ? (
        <><div className="skeleton" style={{ height: 156 }} /><div className="skeleton" style={{ height: 220 }} /></>
      ) : d.stats.totalS === 0 ? (
        <div className="card pad"><Empty icon="today" title={span === 'day' && isNow ? 'Nothing yet today' : 'Nothing tracked'} /></div>
      ) : (
        <>
          <Hero d={d} per={span === 'day' ? 1 : tracked.length} prevTotal={span === 'day' ? before[0]?.stats.totalS : prevAvg} device={device}
            periodWord={span === 'day' ? (isNow ? 'yesterday' : 'the day before') : span === 'week' ? 'the 7 days before' : 'the month before'}
            soFar={isNow && span === 'day'} worth={worth} onWorth={(w) => { setWorth(w); if (w) whereRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }}
            extra={level && <span className="level-chip" data-tip="From the average of these days"><Icon name="trophy" size={16} />{level.name}</span>} />
          <section className="card pad">
            <div className="card-head">
              <span className="t-tm">{span === 'day' ? 'Timeline' : span === 'week' ? 'Day by day' : 'Calendar'}</span>
              {rated && span !== 'month' && <Seg<ColorBy> value={colorBy} onChange={setColorBy} items={[{ value: 'apps', label: 'Apps' }, { value: 'worth', label: 'Worth' }]} />}
            </div>
            {span === 'day' ? (
              <Timeline act={d.act} items={d.stats.items} idx={catIndex} devices={deviceMap} dayStartMs={parseIso(start).getTime() + dsm * 60_000} isToday={isNow}
                colorBy={rated ? colorBy : 'apps'} selected={selected?.startsWith('cat:') ? null : selected} onSelect={pick} />
            ) : span === 'week' ? (
              <WeekStrips days={days} start={start} today={today} dsm={dsm} items={d.stats.items} colorBy={rated ? colorBy : 'apps'}
                selected={selected?.startsWith('cat:') ? null : selected} onDay={(k) => go('day', k)} />
            ) : (
              <MonthGrid days={days} start={start} today={today} onDay={(k) => go('day', k)} />
            )}
          </section>
          <section className="card flush" ref={whereRef}>
            <Where stats={d.stats} selected={selected} onSelect={setSelected} colorBy={span === 'day' || span === 'week' ? (rated ? colorBy : 'apps') : rated ? 'worth' : 'plain'}
              period={span} worth={worth} onClearWorth={() => setWorth(null)} />
          </section>
        </>
      )}
    </>
  )
}

function PeriodNav({ span, start, last, today, isNow, onGo }: { span: Span; start: string; last: string; today: string; isNow: boolean; onGo: (k: string) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  const prev = span === 'day' ? addKey(start, -1) : span === 'week' ? addKey(start, -1) : addKey(start, -1)
  const next = span === 'day' ? addKey(start, 1) : span === 'week' ? addKey(last, 7) : addKey(last, 1)
  const word = span === 'day' ? 'Day' : span === 'week' ? '7 days' : 'Month'
  return (
    <div className="daynav">
      <IBtn icon="chevLeft" label={`${word} before`} onClick={() => onGo(prev)} />
      {span === 'day' && isNow ? (
        <button type="button" className="daynav-mid state cur" onClick={() => ref.current?.showPicker?.()}><Icon name="today" size={18} />Pick a day</button>
      ) : !isNow ? (
        <button type="button" className="daynav-mid state" onClick={() => onGo(today)}>{span === 'day' ? 'Today' : span === 'week' ? 'Last 7 days' : 'This month'}</button>
      ) : null}
      <input ref={ref} type="date" className="sr-only" tabIndex={-1} max={today} value={start} onChange={(e) => e.target.value && onGo(e.target.value)} aria-label="Pick a day" />
      <IBtn icon="chevRight" label={`${word} after`} onClick={() => onGo(next)} disabled={isNow} />
    </div>
  )
}

/** The period in one card: total (or a day's average), change, stars, and how it splits. */
function Hero({ d, prevTotal, soFar, device, per = 1, periodWord, extra, worth, onWorth }: {
  d: ActDay; prevTotal?: number; soFar?: boolean; device: string; per?: number; periodWord: string; extra?: ReactNode
  worth: Worth | null; onWorth: (w: Worth | null) => void
}) {
  const { devices, goals } = useStore()
  const k = 1 / Math.max(1, per)
  const total = d.stats.totalS * k
  const rated = anyRated(d.stats)
  const parts = split(d.stats)
  const machines = machinesOf(devices).map((m) => ({ d: m.machine, s: (d.stats.byMachine.get(m.machine.id) ?? 0) * k })).filter((m) => m.s >= 60).sort((a, b) => b.s - a.s)
  const same = (d.stats.sameTimeS ?? 0) * k
  const wastedOver = parts.wasted * k > goals.distractingMinutes * 60
  const bar = rated
    ? (['good', 'neutral', 'wasted'] as Worth[]).map((w) => ({ key: w, s: parts[w] * k, color: WORTH[w].color, label: WORTH[w].label }))
    : machines.map((m, i) => ({ key: m.d.id, s: m.s, color: m.d.kind === 'android' ? 'var(--phone)' : i === 0 ? 'var(--pc)' : 'var(--tl-3)', label: shortDevice(m.d) }))
  const barTotal = bar.reduce((a, b) => a + b.s, 0) || 1
  return (
    <section className="hero card">
      <div className="hero-top">
        <div className="col">
          <span className="hero-num t-num">{fmtDuration(total)}</span>
          <span className="hero-sub t-bm c-muted">
            {per > 1 && <span>a day</span>}
            {!!prevTotal && <><Trend now={total} before={prevTotal} /><span>vs {periodWord}</span></>}
            {soFar && <span className="c-faint">· so far</span>}
          </span>
        </div>
        <div className="hero-score" data-tip={d.score ? `${d.score.score}/100 · wasted time and screen time against your limits` : undefined}>
          <Stars n={d.score ? d.score.stars : null} size={22} />
          {extra}
        </div>
      </div>
      <div className="hero-bar" aria-hidden>
        {bar.filter((b) => b.s > 0).map((b) => <i key={b.key} className={cx(worth && worth !== b.key && 'dim')} style={{ flexGrow: b.s / barTotal, background: b.color }} />)}
      </div>
      <div className="hero-legend">
        {bar.map((b) => {
          const w = rated ? (b.key as Worth) : null
          const inner = (
            <>
              <i style={{ background: b.color }} />
              <span className="c-muted">{b.label}</span>
              <b className="t-num">{fmtDuration(b.s)}</b>
              {w === 'wasted' && <span className={cx('t-bs', wastedOver ? 'over' : 'c-faint')}>/ {fmtDuration(goals.distractingMinutes * 60)}</span>}
            </>
          )
          return w ? (
            <button key={b.key} type="button" className={cx('cell state', worth === w && 'on')} aria-pressed={worth === w} onClick={() => onWorth(worth === w ? null : w)}
              data-tip={worth === w ? 'Show everything' : 'From your category ratings. Click to see what’s in it.'}>{inner}</button>
          ) : <span key={b.key} className="cell">{inner}</span>
        })}
        {device === 'all' && (rated ? machines.length > 1 : false) && (
          <span className="hero-devs">
            {machines.map((m) => <span key={m.d.id} className="row gap-4 c-muted" title={shortDevice(m.d)}><Icon name={deviceIcon(m.d.kind)} size={16} />{fmtDuration(m.s)}</span>)}
          </span>
        )}
        {device === 'all' && same >= 60 && (
          <span className={cx('same t-bs c-faint', !(rated && machines.length > 1) && 'push')} data-tip="On more than one device at the same time. Counted once in the total.">{fmtDuration(same)} at the same time</span>
        )}
      </div>
    </section>
  )
}

interface Strip { key: string; s: number; e: number; label: string; title: string; color: string }

/** A week as seven timelines, one per day: what had your attention, hour by hour. */
function WeekStrips({ days, start, today, dsm, items, colorBy, selected, onDay }: {
  days: ActDay[]; start: string; today: string; dsm: number; items: { key: string }[]; colorBy: ColorBy; selected: string | null; onDay: (k: string) => void
}) {
  const { catIndex } = useStore()
  const [tip, setTip] = useState<{ b: Strip; x: number; y: number } | null>(null)
  const rank = useMemo(() => new Map(items.map((it, i) => [it.key, i])), [items])
  const byKey = new Map(days.map((x) => [x.key, x]))
  const keys = Array.from({ length: 7 }, (_, i) => addKey(start, i))
  const { rows, from, to } = useMemo(() => {
    const cat = makeCategorizer(catIndex)
    let lo = Infinity, hi = -Infinity
    const rows = keys.map((k) => {
      const d = byKey.get(k)
      const base = parseIso(k).getTime() + dsm * 60_000
      const out: Strip[] = []
      for (const p of d?.act.across ?? []) {
        const e = d!.act.events[p.i]
        const key = itemKeyOf(e)
        const color = colorBy === 'worth' ? WORTH[worthOf(ratingOf(cat(evRow(e)), catIndex))].color : appColor(rank.get(key) ?? -1)
        const last = out[out.length - 1]
        if (last && last.key === key && p.s - base - last.e < 120_000) { last.e = p.e - base; continue }
        out.push({ key, s: p.s - base, e: p.e - base, label: e.source === 'web' ? e.domain || 'Website' : prettyApp(e.app, e.app_name), title: (e.title ?? '').trim(), color })
        lo = Math.min(lo, p.s - base)
        hi = Math.max(hi, p.e - base)
      }
      return { k, d, base, strips: out }
    })
    if (!isFinite(lo)) return { rows, from: 0, to: 24 * HOUR }
    let from = Math.floor(lo / HOUR) * HOUR, to = Math.ceil(hi / HOUR) * HOUR
    while (to - from < 8 * HOUR) { if (to < 24 * HOUR) to += HOUR; if (to - from < 8 * HOUR && from > 0) from -= HOUR; if (from <= 0 && to >= 24 * HOUR) break }
    return { rows, from, to }
  }, [days, start, dsm, colorBy, rank, catIndex]) // eslint-disable-line react-hooks/exhaustive-deps
  const span = to - from
  const pct = (t: number) => ((t - from) / span) * 100
  const step = span / HOUR <= 12 ? 2 : 3
  const ticks: number[] = []
  for (let t = from; t <= to; t += step * HOUR) ticks.push(t)
  const max = Math.max(1, ...days.map((x) => x.stats.totalS))
  const hourLabel = (t: number) => new Date(parseIso(start).getTime() + dsm * 60_000 + t).toLocaleTimeString([], { hour: 'numeric' })
  return (
    <div className="wk" onMouseLeave={() => setTip(null)}>
      <div className="wk-row axis">
        <span />
        <div className="ticks">{ticks.map((t) => <span key={t} style={{ left: `${pct(t)}%` }}>{hourLabel(t)}</span>)}</div>
        <span />
      </div>
      {rows.map(({ k, d, strips }) => {
        const s = d?.stats.totalS ?? 0
        return (
          <button key={k} type="button" className={cx('wk-row state', k === today && 'today', !s && 'none')} disabled={!s} onClick={() => onDay(k)}>
            <span className="when"><b>{parseIso(k).toLocaleDateString([], { weekday: 'short' })}</b><span>{parseIso(k).getDate()}</span></span>
            <span className="track">
              {ticks.map((t) => <i key={t} className="grid" style={{ left: `${pct(t)}%` }} />)}
              {strips.map((b, i) => (
                <i key={i} className={cx('blk', selected && b.key !== selected && 'dim')} style={{ left: `${pct(b.s)}%`, width: `${((b.e - b.s) / span) * 100}%`, background: b.color }}
                  onMouseMove={(e) => setTip({ b, x: e.clientX, y: e.clientY })} />
              ))}
            </span>
            <span className="tot">
              <span className="t-num">{s ? fmtDuration(s) : ''}</span>
              <span className="mini"><i style={{ width: `${(s / max) * 100}%` }} /></span>
            </span>
          </button>
        )
      })}
      {tip && createPortal(
        <div className="tl2-tip" style={{ left: Math.min(tip.x + 14, window.innerWidth - 336), top: tip.y + 16 }}>
          <div className="row gap-8"><i className="sw" style={{ background: tip.b.color }} /><b className="ellipsis">{tip.b.label}</b><span className="spacer" /><span className="t-num">{fmtDuration((tip.b.e - tip.b.s) / 1000)}</span></div>
          {tip.b.title && tip.b.title !== tip.b.label && <div className="ttl">{tip.b.title}</div>}
          <div className="meta">{hourLabel(tip.b.s)} – {hourLabel(tip.b.e)}</div>
        </div>,
        document.body,
      )}
    </div>
  )
}

function MonthGrid({ days, start, today, onDay }: { days: ActDay[]; start: string; today: string; onDay: (k: string) => void }) {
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
          <button key={k} type="button" className={cx('mcell state', k === today && 'today', !s && 'none')} disabled={!s} onClick={() => onDay(k)}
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
