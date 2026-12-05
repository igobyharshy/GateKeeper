// Today (or any day): how much, how it went, the timeline, and where the time went.
import { useMemo, useRef, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { useStore } from '../store'
import { addKey, dayData, dayLabel, parseIso, todayKey, useDays, useEvents, type DayData } from '../data'
import { fmtDuration, machineOf } from '../../../shared/stats'
import { Icon } from '../ui/Icon'
import { Btn, Empty, IBtn, Seg, Stars, cx } from '../ui/kit'
import { Trend, deviceIcon, machinesOf, shortDevice } from '../report/parts'
import { Timeline, type ColorBy } from '../activity/Timeline'
import { Where } from '../activity/Where'
import { WORTH, anyRated, split, type Worth } from '../activity/worth'
import { DeviceMenu } from '../activity/DeviceMenu'

export function TodayPage() {
  const { key = '' } = useParams()
  const { settings } = useStore()
  const today = todayKey(settings?.day_start_minute ?? 0)
  if (!key) return <DayView dateKey={today} />
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || isNaN(parseIso(key).getTime()) || key > today) return <Navigate to="/" replace />
  if (key === today) return <Navigate to="/" replace />
  return <DayView dateKey={key} />
}

export function filterDay(d: DayData | undefined, device: string, ctx: ReturnType<typeof useStore>): DayData | undefined {
  if (!d || device === 'all') return d
  return dayData(d.key, d.rows.filter((r) => machineOf(r.device_id, ctx.deviceMap) === device), ctx.catIndex, ctx.deviceMap, ctx.goals)
}

function DayView({ dateKey: key }: { dateKey: string }) {
  const ctx = useStore()
  const { settings, catIndex, deviceMap, devices, goals } = ctx
  const nav = useNavigate()
  const dsm = settings?.day_start_minute ?? 0
  const today = todayKey(dsm)
  const isToday = key === today
  const [device, setDevice] = useState('all')
  const [colorBy, setColorBy] = useState<ColorBy>('apps')
  const [selected, setSelected] = useState<string | null>(null)
  const whereRef = useRef<HTMLDivElement>(null)
  const { days, loading, error } = useDays(addKey(key, -1), addKey(key, 1))
  const { events } = useEvents(key)
  const all = days.find((d) => d.key === key)
  const d = useMemo(() => filterDay(all, device, ctx), [all, device, ctx])
  const prev = useMemo(() => filterDay(days.find((x) => x.key === addKey(key, -1)), device, ctx), [days, key, device, ctx])
  const evs = useMemo(() => (device === 'all' ? events : events.filter((e) => machineOf(e.device_id, deviceMap) === device)), [events, device, deviceMap])
  const dayStartMs = parseIso(key).getTime() + dsm * 60_000
  const go = (k: string) => { setSelected(null); nav(k === today ? '/' : `/day/${k}`) }
  const pick = (k: string | null) => {
    setSelected(k)
    if (k && whereRef.current && whereRef.current.getBoundingClientRect().top > window.innerHeight - 120) whereRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  const nothingAnywhere = !loading && !error && devices.length === 0

  return (
    <>
      <div className="page-head v2">
        <div className="title">
          <h1 className="t-hl">{dayLabel(key, today)}</h1>
          <span className="t-bm c-muted">{parseIso(key).toLocaleDateString([], isToday || key === addKey(today, -1) ? { weekday: 'long', day: 'numeric', month: 'long' } : { day: 'numeric', month: 'long', year: 'numeric' })}</span>
        </div>
        <div className="actions">
          <DeviceMenu value={device} onChange={setDevice} stats={all?.stats} />
          <DayNav value={key} today={today} onGo={go} />
        </div>
      </div>

      {error && <div className="notice"><Icon name="warn" /><span className="t-bm">Couldn't load your usage: {error}</span></div>}

      {nothingAnywhere ? (
        <div className="card pad">
          <Empty icon="devices" title="No devices yet" body="Install Gatekeeper on your computer, browser or phone and sign in."
            action={<Btn icon="download" onClick={() => nav('/settings/devices')} style={{ marginTop: 12 }}>Get Gatekeeper</Btn>} />
        </div>
      ) : loading || !d ? (
        <><div className="skeleton" style={{ height: 156 }} /><div className="skeleton" style={{ height: 200 }} /></>
      ) : d.stats.totalS === 0 ? (
        <div className="card pad"><Empty icon="today" title={isToday ? 'Nothing yet today' : 'Nothing tracked'} /></div>
      ) : (
        <>
          <Hero d={d} prevTotal={prev?.stats.totalS} isToday={isToday} periodWord={isToday ? 'yesterday' : 'the day before'} goals={goals} device={device} />
          <section className="card pad">
            <div className="card-head">
              <span className="t-tm">Timeline</span>
              {anyRated(d.stats) && <Seg<ColorBy> value={colorBy} onChange={setColorBy} items={[{ value: 'apps', label: 'Apps' }, { value: 'worth', label: 'Worth' }]} />}
            </div>
            <Timeline events={evs} items={d.stats.items} idx={catIndex} devices={deviceMap} dayStartMs={dayStartMs} isToday={isToday}
              colorBy={anyRated(d.stats) ? colorBy : 'apps'} selected={selected?.startsWith('cat:') ? null : selected} onSelect={pick} />
            {colorBy === 'worth' && <WorthLegend />}
          </section>
          <section className="card flush" ref={whereRef}>
            <Where stats={d.stats} selected={selected} onSelect={setSelected} colorBy={anyRated(d.stats) ? colorBy : 'apps'} />
          </section>
        </>
      )}
    </>
  )
}

export function WorthLegend() {
  return (
    <div className="legend2">
      {(['good', 'neutral', 'wasted'] as Worth[]).map((w) => <span key={w}><i style={{ background: WORTH[w].color }} />{WORTH[w].label}</span>)}
    </div>
  )
}

function DayNav({ value, today, onGo }: { value: string; today: string; onGo: (k: string) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <div className="daynav">
      <IBtn icon="chevLeft" label="Day before" onClick={() => onGo(addKey(value, -1))} />
      <button type="button" className={cx('daynav-mid state', value === today && 'cur')} onClick={() => (value === today ? ref.current?.showPicker?.() : onGo(today))}>
        {value === today ? <><Icon name="today" size={18} />Pick a day</> : 'Back to today'}
      </button>
      <input ref={ref} type="date" className="sr-only" tabIndex={-1} max={today} value={value} onChange={(e) => e.target.value && onGo(e.target.value)} aria-label="Pick a day" />
      <IBtn icon="chevRight" label="Day after" onClick={() => onGo(addKey(value, 1))} disabled={value >= today} />
    </div>
  )
}

/** The day in one card: total, change, rating, and how it splits. */
export function Hero({ d, prevTotal, isToday, goals, device, per = 1, periodWord = 'yesterday', extra }: {
  d: DayData; prevTotal?: number; isToday?: boolean; goals: { screenMinutes: number; distractingMinutes: number }; device: string; per?: number; periodWord?: string; extra?: React.ReactNode
}) {
  const { devices } = useStore()
  const k = 1 / Math.max(1, per)
  const total = d.stats.totalS * k
  const rated = anyRated(d.stats)
  const parts = split(d.stats)
  const machines = machinesOf(devices).map((m) => ({ d: m.machine, s: (d.stats.byMachine.get(m.machine.id) ?? 0) * k })).filter((m) => m.s >= 60).sort((a, b) => b.s - a.s)
  const wastedOver = parts.wasted * k > goals.distractingMinutes * 60
  const bar = rated
    ? (['good', 'neutral', 'wasted'] as Worth[]).map((w) => ({ key: w, s: parts[w], color: WORTH[w].color, label: WORTH[w].label }))
    : machines.map((m, i) => ({ key: m.d.id, s: m.s, color: m.d.kind === 'android' ? 'var(--phone)' : i === 0 ? 'var(--pc)' : 'var(--tl-3)', label: shortDevice(m.d) }))
  const barTotal = bar.reduce((a, b) => a + b.s, 0) || 1
  return (
    <section className="hero card">
      <div className="hero-top">
        <div className="col">
          <span className="hero-num t-num">{fmtDuration(total)}</span>
          <span className="row gap-6 t-bm c-muted">
            {per > 1 && <span>a day</span>}
            {!!prevTotal && <><Trend now={total} before={prevTotal} /><span>vs {periodWord}</span></>}
            {isToday && <span className="c-faint">· so far</span>}
          </span>
        </div>
        <div className="hero-score" data-tip={d.score ? `${d.score.score}/100 · from your screen time and wasted time against your limits` : undefined}>
          <Stars n={d.score ? d.score.stars : null} size={22} />
          {extra}
        </div>
      </div>
      <div className="hero-bar" aria-hidden>
        {bar.filter((b) => b.s > 0).map((b) => <i key={b.key} style={{ flexGrow: b.s / barTotal, background: b.color }} />)}
      </div>
      <div className="hero-legend">
        {bar.map((b) => (
          <span key={b.key} className="cell">
            <i style={{ background: b.color }} />
            <span className="c-muted">{b.label}</span>
            <b className="t-num">{fmtDuration(b.s * (rated ? k : 1))}</b>
            {rated && b.key === 'wasted' && <span className={cx('t-bs', wastedOver ? 'over' : 'c-faint')}>/ {fmtDuration(goals.distractingMinutes * 60)}</span>}
          </span>
        ))}
        {rated && device === 'all' && machines.length > 1 && (
          <span className="hero-devs">
            {machines.map((m) => <span key={m.d.id} className="row gap-4 c-muted" title={shortDevice(m.d)}><Icon name={deviceIcon(m.d.kind)} size={16} />{fmtDuration(m.s)}</span>)}
          </span>
        )}
      </div>
    </section>
  )
}
