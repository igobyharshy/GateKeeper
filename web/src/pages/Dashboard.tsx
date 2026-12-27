// The dashboard: one place for a day, a week or a month. How much, how it went, when, and where
// the time went. Every number comes from events resolved by shared/overlap.ts, so no minute is
// counted twice: not a site and its browser window, not a phone and a computer used at once.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useLens, lensPath } from '../lens'
import { levelOf, scopeLabel } from '../share'
import { actDay, addKey, dayLabel, daysInMonth, iso, monthLabel, monthStart, onMachine, parseIso, periodOf, todayKey, useActivity, useSeen, type ActDay } from '../data'
import { clock, eventsInWindow, windowOf, hoursLabel, hoursParam, parseClock, parseHoursParam, windowMinutes, type Hours } from '../../../shared/hours'
import { fmtDuration, levelFor, machineOf, makeCategorizer, ratingOf, type Item } from '../../../shared/stats'
import { countOf, seenSummary, type SeenRow } from '../../../shared/seen'
import { SeenCard, SeenCtx, SeenLine, type SeenScale } from '../activity/Seen'
import { evRow } from '../../../shared/overlap'
import { Icon, type IconName } from '../ui/Icon'
import { Btn, Chip, Dialog, Empty, IBtn, PageBody, Seg, Stars, TopBar, cx, useBack, useNarrow } from '../ui/kit'
import { Trend, deviceIcon, machinesOf, shortDevice } from '../report/parts'
import { TOP_COLORS, Timeline, appColor, blockOf, type ColorBy, type Locate } from '../activity/Timeline'
import { ColCard, Columns, type Col, type ColPart } from '../activity/Columns'
import { Where } from '../activity/Where'
import { BlockedCard } from '../activity/Blocked'
import { DeviceMenu, PickRow } from '../activity/DeviceMenu'
import { PeriodList, daySum, totalWord, useDayRows, useWeekRows } from '../activity/PeriodList'
import { SealedStars, firstSeal, sealEarned } from '../activity/Reward'
import { RATING, anyRated, bandsOf, rateColor, type BandId } from '../activity/worth'
import { DashPeriod } from '../activity/period'
import { PermissionCard } from '../activity/PermissionCard'
import { usePhoneInfo } from '../phone'
import { UpdateEntry } from '../update'

export type Span = 'day' | 'week' | 'month' | 'custom'
const HOUR = 3600_000
/** The longest custom range: each day is its own request the first time it's opened. */
const MAX_RANGE = 92

/** A small choice kept between visits (in this browser). */
function useStored<T extends string>(key: string, values: readonly T[], fallback: T): [T, (v: T) => void] {
  const [v, setV] = useState<T>(() => { try { const x = localStorage.getItem(key) as T | null; return x && values.includes(x) ? x : fallback } catch { return fallback } })
  return [v, (n) => { setV(n); try { localStorage.setItem(key, n) } catch { /* storage blocked */ } }]
}
/** Phones: which tab of the period card is open: the timeline (a calendar for a month), its weeks or its days. */
type Tab = 'line' | 'weeks' | 'days'
const TABS = ['line', 'weeks', 'days'] as const
/** Computers: how a week, a month or a range is drawn: hour by hour, a column a day, a calendar, or beside the others. */
type Draw = 'line' | 'cols' | 'cal' | 'all'
const SHORT_DRAWS = ['line', 'cols', 'all'] as const
const LONG_DRAWS = ['cols', 'cal', 'all'] as const
/** Weeks and months: whether the hero's big number is the time a day or the total. */
type Measure = 'day' | 'total'
const MEASURES = ['day', 'total'] as const

const validKey = (k: string) => /^\d{4}-\d{2}-\d{2}$/.test(k) && !isNaN(parseIso(k).getTime())
const daysBetween = (a: string, b: string) => {
  const t = (k: string) => { const [y, m, d] = k.split('-').map(Number); return Date.UTC(y, m - 1, d) }
  return Math.round((t(b) - t(a)) / 86_400_000)
}

/** Routes: / and /day/:key, /week[/:last-day], /month[/:yyyy-mm], /range/:from/:to[?hours=2000-0800]. */
export function DashboardPage({ span }: { span: Span }) {
  const { key = '', from = '', to = '' } = useParams()
  const lens = useLens()
  const at = (p: string) => lensPath(lens, p)
  const today = todayKey(lens.dsm)
  const [search] = useSearchParams()
  if (span === 'custom') {
    const hours = parseHoursParam(search.get('hours'))
    const q = hours ? `?hours=${hoursParam(hours)}` : ''
    if (!validKey(from) || !validKey(to)) return <Navigate to={at('/')} replace />
    let a = from <= to ? from : to
    let b = from <= to ? to : from
    if (b > today) b = today
    if (a > b) a = b
    if (daysBetween(a, b) + 1 > MAX_RANGE) a = addKey(b, -(MAX_RANGE - 1))
    // One day is the Day view, unless only some of its hours are asked for.
    if (a === b && !hours) return <Navigate to={at(b >= today ? '/' : `/day/${b}`)} replace />
    if (a !== from || b !== to || (search.get('hours') && !hours)) return <Navigate to={at(`/range/${a}/${b}${q}`)} replace />
    return <View key={`custom${a}${b}${q}`} span="custom" start={a} last={b} today={today} hours={hours} />
  }
  const k = key.length === 7 ? `${key}-01` : key || today
  if (!validKey(k)) return <Navigate to={at('/')} replace />
  if (span === 'day' && (k > today || (key && k === today))) return <Navigate to={at('/')} replace />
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

function View({ span, start, last, today, hours = null }: { span: Span; start: string; last: string; today: string; hours?: Hours | null }) {
  const lens = useLens()
  const { catIndex, deviceMap, dsm } = lens
  const navigate = useNavigate()
  const { id: partnerId } = useParams()
  const nav = (p: string) => navigate(lensPath(lens, p))
  const [device, setDevice] = useState('all')
  const phone = useNarrow()
  // A month is read by how it went, a day or a week by what it was.
  const [colorBy, setColorBy] = useState<ColorBy>(!phone && !strips0(span, daysBetween(start, last) + 1) && span !== 'day' ? 'worth' : 'apps')
  // Ctrl+K opens the week with an app picked.
  const asked = (useLocation().state as { app?: string } | null)?.app ?? null
  const [selected, setSelected] = useState<string | null>(phone ? null : asked)
  const [worth, setWorth] = useState<BandId | null>(null)
  const [rangeOpen, setRangeOpen] = useState(false)
  // Hovering something inside an app or site shows where it was on the timeline.
  const [locate, setLocate] = useState<Locate | null>(null)
  const [hover, setHover] = useState<string | null>(null)
  const whereRef = useRef<HTMLDivElement>(null)
  const phoneInfo = usePhoneInfo()
  const toPartners = useBack('/partners')

  const n = daysBetween(start, last) + 1
  // Days (or nights) counted so far: tonight's window, not begun yet, isn't one of them (the average skips it too).
  const nowMin = new Date().getHours() * 60 + new Date().getMinutes()
  const shown = hours && last >= today && nowMin < hours.from ? n - 1 : n
  const end = addKey(last, 1)
  const prevStart = span === 'day' ? addKey(start, -1) : span === 'week' ? addKey(start, -7) : span === 'custom' ? addKey(start, -n) : nextMonth(start, -1)
  // Only some hours of each day: an overnight window ends the next morning, so one more day is read.
  const fetchEnd = hours ? addKey(end, 1) : end
  const { days: read, loading, error } = useActivity(prevStart, fetchEnd > addKey(today, 1) ? addKey(today, 1) : fetchEnd)
  // Reels and posts (Build 53): the period's and the one before, on the chosen device and in its hours.
  const { byDay: seenByDay } = useSeen(prevStart, fetchEnd > addKey(today, 1) ? addKey(today, 1) : fetchEnd)
  // Each day (or night) cut to its hours, filed under the day it starts on.
  const loaded = useMemo(() => {
    if (!hours) return read
    const byDay = new Map(read.map((d) => [d.key, d.events]))
    const out: ActDay[] = []
    for (let k = prevStart; k <= last && k <= today; k = addKey(k, 1)) out.push(actDay(k, eventsInWindow(byDay, k, hours), catIndex, deviceMap))
    return out
  }, [read, hours, prevStart, last, today, catIndex, deviceMap])
  const narrow = (d: ActDay) => onMachine(d, device, catIndex, deviceMap)
  const days = useMemo(() => loaded.filter((d) => d.key >= start).map(narrow), [loaded, start, device, catIndex, deviceMap]) // eslint-disable-line react-hooks/exhaustive-deps
  const before = useMemo(() => loaded.filter((d) => d.key < start).map(narrow), [loaded, start, device, catIndex, deviceMap]) // eslint-disable-line react-hooks/exhaustive-deps
  const whole = useMemo(() => (span === 'day' ? loaded.find((d) => d.key === start) : periodOf(loaded.filter((d) => d.key >= start), start, catIndex, deviceMap)), [loaded, start, span, catIndex, deviceMap])
  const d = useMemo(() => (span === 'day' ? days[0] : days.length ? periodOf(days, start, catIndex, deviceMap) : undefined), [days, span, start, catIndex, deviceMap])
  const tracked = days.filter((x) => x.stats.totalS > 0)
  const [seenNow, seenBefore] = useMemo(() => {
    const onDev = (r: SeenRow) => device === 'all' || machineOf(r.device_id, deviceMap) === device
    const cut = (k: string) => {
      if (!hours) return (seenByDay.get(k) ?? []).filter(onDev)
      const [a, b] = windowOf(k, hours)
      return [-1, 0, 1].flatMap((n) => seenByDay.get(addKey(k, n)) ?? []).filter((r) => onDev(r) && r.at >= a && r.at < b)
    }
    const now: SeenRow[] = [], before: SeenRow[] = []
    for (let k = prevStart; k <= last && k <= today; k = addKey(k, 1)) (k < start ? before : now).push(...cut(k))
    return [now, before]
  }, [seenByDay, device, deviceMap, hours, prevStart, start, last, today])
  const seen = useMemo(() => seenSummary(seenNow), [seenNow])
  const seenPrev = useMemo(() => countOf(seenSummary(seenBefore)), [seenBefore])
  // Counts come from phones; the card shows where one could have counted them.
  const counts = !lens.readOnly && (countOf(seen) > 0 || lens.devices.some((x) => x.kind === 'android'))
  const [seenAsk, setSeenAsk] = useState(0)
  // Computers: the pane's columns, the hours of a day or the days of the period.
  const seenScale = useMemo<SeenScale>(() => {
    const base = parseIso(start).getTime() + dsm * 60_000
    if (span === 'day') {
      const edges = Array.from({ length: 24 }, (_, i) => base + i * HOUR)
      const t = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric' })
      return { from: base, edges, labels: edges.map(t), tips: edges.map((e) => `${t(e)} – ${t(e + HOUR)}`) }
    }
    const ks = Array.from({ length: n }, (_, i) => addKey(start, i))
    const edges = ks.map((k) => (hours ? windowOf(k, hours)[0] : parseIso(k).getTime() + dsm * 60_000))
    const short = n <= 14
    return { from: base, edges, labels: ks.map((k) => parseIso(k).toLocaleDateString([], short ? { weekday: 'short' } : { day: 'numeric' })),
      tips: ks.map((k) => parseIso(k).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })) }
  }, [span, start, n, dsm, hours])
  const openApp = (pkg: string) => { const it = d?.stats.items.find((x) => x.source === 'app' && x.app === pkg); if (it) setSelected(it.key) }
  const prevTracked = before.filter((x) => x.stats.totalS > 0)
  const prevAvg = prevTracked.length ? prevTracked.reduce((a, x) => a + x.stats.totalS, 0) / prevTracked.length : 0
  const rated = !!d && (anyRated(d.stats) || days.some((x) => anyRated(x.stats)))
  const isNow = start <= today && today <= last
  // A partner's dashboard shows only what they share (Build 29).
  const { scope } = lens
  const showLine = scope.timeline || (span !== 'day' && !strips0(span, n))
  // Phones, a week or longer: the card has two tabs, the timeline (or calendar) and its days as a list.
  const [tab, setTab] = useStored<Tab>('gk-dash-tab', TABS, 'line')
  const [measure, setMeasure] = useStored<Measure>('gk-dash-measure', MEASURES, 'day')
  const [drawShort, setDrawShort] = useStored<Draw>('gk-dash-week', SHORT_DRAWS, 'line')
  const [drawLong, setDrawLong] = useStored<Draw>('gk-dash-month', LONG_DRAWS, 'cols')
  const totals = span !== 'day' && measure === 'total'
  const tabbed = phone && span !== 'day'
  const daysWord = hours && hours.to < hours.from ? 'Nights' : 'Days'
  const tabs: { value: Tab; label: string }[] = strips0(span, n) ? [{ value: 'line', label: 'Timeline' }, { value: 'days', label: daysWord }]
    : [{ value: 'line', label: 'Calendar' }, ...(hours ? [] : [{ value: 'weeks' as const, label: 'Weeks' }]), { value: 'days', label: daysWord }]
  const open: Tab = !tabbed ? 'line' : !showLine ? 'days' : tabs.some((t) => t.value === tab) ? tab : 'line'
  // Phones: one filter chip colours the timeline (and the lists' strips) by rating instead of by app;
  // a calendar is always by rating. Thumbs up/down says "worth" (F-003): not stars (the day's sit above),
  // not faces (no shaming), not the palette (that's Appearance). One chip, not "Apps | Rating": the
  // two-option control doesn't fit beside a month's three tabs on a 360 px phone.
  const byRating = rated && colorBy === 'worth'
  const ratingChip = phone && rated && scope.apps && !(open === 'line' && span !== 'day' && !strips0(span, n)) && (
    <span className="colour-by"><Chip kind="filter" icon="worth" label={`Colour by ${RATING.toLowerCase()}`} sel={byRating} onClick={() => setColorBy(byRating ? 'apps' : 'worth')}>{RATING}</Chip></span>
  )

  // Dev pages only (/dev/hero/…, /dev/app/…): another hero card to try in the real page.
  const period = useMemo(() => ({ span, start, last, today, device, goDay: (k: string) => go('day', k) }), [span, start, last, today, device]) // eslint-disable-line react-hooks/exhaustive-deps
  const reset = () => { setSelected(null); setWorth(null); setLocate(null); setHover(null) }
  const goRange = (a: string, b: string, h: Hours | null = hours) => { reset(); nav(`/range/${a}/${b}${h ? `?hours=${hoursParam(h)}` : ''}`) }
  const pathOf = (s: Span, k: string) => s === 'custom' ? `/range/${addKey(k, -13)}/${k}`
    : s === 'day' ? (k >= today ? '/' : `/day/${k}`)
      : s === 'week' ? (k >= today ? '/week' : `/week/${k}`)
        : k.slice(0, 7) >= today.slice(0, 7) ? '/month' : `/month/${k.slice(0, 7)}`
  const go = (s: Span, k: string) => { reset(); nav(pathOf(s, k)) }
  const anchor = last > today ? today : last
  const pickSpan = (s: Span) => {
    if (s === 'custom') setRangeOpen(!rangeOpen)
    else if (s === span && !isNow) go(s, today)
    else go(s, anchor)
  }
  const range = `${parseIso(start).toLocaleDateString([], { day: 'numeric', month: 'short' })} – ${parseIso(last).toLocaleDateString([], { day: 'numeric', month: 'short' })}`
  const title = span === 'day' ? dayLabel(start, today) : span === 'week' ? (last === today ? 'Last 7 days' : range) : span === 'custom' ? range : monthLabel(start, today)
  const sub = span === 'day'
    ? parseIso(start).toLocaleDateString([], start >= addKey(today, -1) ? { weekday: 'long', day: 'numeric', month: 'long' } : { day: 'numeric', month: 'long', year: 'numeric' })
    : span === 'week' ? (last === today ? range : parseIso(last).getFullYear().toString())
      : span === 'custom' ? (hours ? `${shown} ${overnightWord(hours, shown)} · ${hoursLabel(hours)}` : `${n} days`) : parseIso(start).toLocaleDateString([], { month: 'long', year: 'numeric' })
  const pick = (k: string | null) => {
    setSelected(k)
    // On a phone the item opens in a sheet right where you are.
    if (phone) return
    if (k && whereRef.current && whereRef.current.getBoundingClientRect().top > window.innerHeight - 200) whereRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }
  const level = span !== 'day' && tracked.filter((x) => x.key < today).length >= 3 ? levelFor(d?.score?.score ?? 0) : null
  // A week, or a custom range up to two weeks, is one timeline per day; anything longer is a calendar.
  const strips = span === 'week' || (span === 'custom' && n <= 14)
  // Computers: the ways to draw this period that say something (a partner may not share when things happened).
  const draws: { value: Draw; label: string }[] = span === 'day' ? (scope.timeline ? [{ value: 'line', label: 'Timeline' }] : [])
    : strips ? [...(scope.timeline ? [{ value: 'line' as const, label: 'Hour by hour' }] : []), { value: 'cols', label: 'Days' }, ...(span === 'week' ? [{ value: 'all' as const, label: 'Weeks' }] : [])]
      : [{ value: 'cols', label: 'Days' }, { value: 'cal', label: 'Calendar' }, ...(span === 'month' ? [{ value: 'all' as const, label: 'Months' }] : [])]
  const wanted = strips ? drawShort : drawLong
  const draw = draws.some((x) => x.value === wanted) ? wanted : draws[0]?.value ?? 'cols'
  const setDraw = strips ? setDrawShort : setDrawLong
  const within = useMemo<[number, number]>(() => [parseIso(start).getTime() + dsm * 60_000, parseIso(end).getTime() + dsm * 60_000], [start, end, dsm])
  const keys = useMemo(() => Array.from({ length: n }, (_, i) => addKey(start, i)), [start, n])
  const hits = useMemo(() => {
    if (!locate?.spans.length) return undefined
    const out = new Set<string>()
    for (const k of keys) {
      const base = parseIso(k).getTime() + dsm * 60_000
      if (locate.spans.some(([a, b]) => a < base + 24 * HOUR && b > base)) out.add(k)
    }
    return out
  }, [locate, keys, dsm])

  // "Today" in every span, as on the phone (owner's answer, r2); its name says where it goes.
  const nowChip = !isNow && <button type="button" className="now-chip state" onClick={() => go(span === 'custom' ? 'day' : span, today)}
    aria-label={span === 'week' ? 'Today: the last 7 days' : span === 'month' ? 'Today: this month' : undefined} data-tip="Back to today (T)">Today</button>
  // Phones (F-001, F-006): the period is named once, in the top bar. The bar's right end is one fixed
  // slot: "Today" (in every span) to come back, or on the current period its dates in grey.
  const back = () => go(span === 'custom' ? 'day' : span, today)
  const slot = (
    <span className="dash-slot">
      {isNow ? <span className="dash-date t-num">{hours ? `${shown} ${overnightWord(hours, shown)}` : phoneDates(span, start, last, today)}</span>
        : <button type="button" className="now-chip state" onClick={back} aria-label={span === 'week' ? 'Today: the last 7 days' : span === 'month' ? 'Today: this month' : undefined}>Today</button>}
    </span>
  )
  // Computers: ← and → step the period, T goes back to today (not while typing, not with a modifier).
  const keys_ = useRef({ back: () => {}, forward: () => {}, today: () => {} })
  useEffect(() => {
    if (phone) return
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.closest('[role="dialog"], [role="menu"], [role="slider"], .tl2'))) return
      if (e.key === 'ArrowLeft') keys_.current.back()
      else if (e.key === 'ArrowRight') keys_.current.forward()
      else if (e.key === 't' || e.key === 'T') keys_.current.today()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [phone])
  keys_.current.today = () => { if (!isNow) go(span === 'custom' ? 'day' : span, today) }
  const controls = (
    <div className={cx('actions', phone && 'dash-bar')}>
      <div className="pop-wrap">
        {phone ? <SpanMenu span={span} onPick={pickSpan} range={{ start: span === 'custom' ? start : addKey(today, -13), last: span === 'custom' ? last : today, today, hours }}
          onRange={(a, b, h) => { if (a === b && !h) go('day', a); else goRange(a, b, h) }} /> : (
          <Seg<Span> value={span} onChange={pickSpan} label="Period"
            items={[{ value: 'day', label: 'Day', tip: 'Day (D)', k: 'd' }, { value: 'week', label: 'Week', tip: '7 days (W)', k: 'w' }, { value: 'month', label: 'Month', tip: 'Month (M)', k: 'm' }, { value: 'custom', label: 'Custom', tip: 'Any dates (C)', k: 'c' }]} />
        )}
        {rangeOpen && !phone && <RangePicker start={span === 'custom' ? start : addKey(today, -13)} last={span === 'custom' ? last : today} today={today} hours={hours} onClose={() => setRangeOpen(false)}
          onApply={(a, b, h) => { setRangeOpen(false); if (a === b && !h) go('day', a); else goRange(a, b, h) }} />}
      </div>
      {/* While a period loads the button is already there: Day, Week and Month don't move when its times arrive. */}
      <DeviceMenu value={device} onChange={setDevice} stats={loading || !days.length ? undefined : whole?.stats} compact={phone} />
      <PeriodNav span={span} start={start} last={last} n={n} today={today} isNow={isNow}
        onGo={(k) => go(span, k)} onRange={goRange} keys={phone ? undefined : keys_.current} />
    </div>
  )
  // Phones: the period is the top bar's title (a partner's day is a sub-page named after them); S2
  // moves the controls into the bar.
  const head = phone ? (
    <>
      {lens.readOnly ? (
        <>
          <TopBar title={`${lens.name ?? 'Someone'}’s ${span === 'day' ? 'day' : 'days'}`} back={toPartners} actions={slot} />
          <div className="partner-line"><span className="t-tm c-muted">{phoneTitle(span, start, last, today, isNow)}</span>{levelOf(lens.scope) !== 'all' && <span className="t-bs c-muted">· Shares: {scopeLabel(lens.scope).toLowerCase()}</span>}</div>
        </>
      ) : <TopBar title={phoneTitle(span, start, last, today, isNow)} actions={slot} />}
      {controls}
    </>
  ) : (
    <>
      <div className="page-head v2">
        {/* A partner's days: whose they are, and the way back to them in the Partners list. */}
        {lens.readOnly && (
          <div className="partner-bar">
            <IBtn icon="back" label="Partners" className="back" onClick={() => navigate(partnerId ? `/partners/p/${partnerId}` : '/partners')} />
            <span className="pav sm">{(lens.name?.trim()[0] ?? '?').toUpperCase()}</span>
            <span className="t-ts" data-tip={levelOf(lens.scope) !== 'all' ? `Shares: ${scopeLabel(lens.scope).toLowerCase()}` : undefined}>{lens.name ?? 'Someone'}</span>
          </div>
        )}
        <div className="title">
          <h1 className="t-hl">{title}</h1>
          <span className="t-bm c-muted row gap-8">
            {sub}
            {nowChip}
          </span>
        </div>
        {controls}
      </div>
    </>
  )

  return (
    <DashPeriod.Provider value={period}>
    <SeenCtx.Provider value={seenNow}>
      {head}
      <PageBody className="dash">
      {phone && !lens.readOnly && <PermissionCard nudge={phoneInfo?.nudge} />}
      {phone && !lens.readOnly && <UpdateEntry where="dashboard" />}

      {error && <div className="notice"><Icon name="warn" /><span className="t-bm">Couldn't load your usage: {error}</span></div>}

      {lens.devices.length === 0 && !loading ? (
        <div className="card pad dash-empty">
          {lens.readOnly ? <Empty icon="devices" title="No devices yet" />
            : <Empty icon="devices" title="No devices yet" body="Install Gatekeeper on your computer, browser or phone and sign in."
              action={<Btn icon="download" onClick={() => nav('/settings/devices')} style={{ marginTop: 12 }}>Get Gatekeeper</Btn>} />}
        </div>
      ) : loading || !d ? (
        phone ? <><div className="skeleton" style={{ height: 156 }} /><div className="skeleton" style={{ height: 220 }} /></> : <DashSkeleton day={span === 'day'} />
      ) : d.stats.totalS === 0 ? (
        <div className="card pad dash-empty"><Empty icon="today" title={span === 'day' && isNow ? 'Nothing yet today' : 'Nothing tracked'} /></div>
      ) : (
        <>
          <Hero d={d} per={span === 'day' ? 1 : tracked.length}
            seal={span === 'day' && !lens.readOnly && sealEarned(start, today, d.score?.stars ?? null) ? { owner: lens.owner, key: start, when: dayLabel(start, today) } : undefined} totals={totals} onTotals={span === 'day' ? undefined : (t) => setMeasure(t ? 'total' : 'day')} prevTotal={span === 'day' ? before[0]?.stats.totalS : prevAvg} device={device}
            totalWord={span === 'day' ? '' : hours ? 'in these hours' : totalWord(span, start, last, today)} unit={hours && hours.to < hours.from ? 'night' : 'day'}
            periodWord={span === 'day' ? (isNow ? 'yesterday' : 'the day before') : span === 'week' ? 'the 7 days before' : span === 'custom' ? (hours && hours.to < hours.from ? 'the nights before' : 'the days before') : 'the month before'}
            soFar={isNow && span === 'day'} worth={worth} onWorth={(w) => { setWorth(w); }}
            levelName={level?.name}
            extra={<>
              {level && <span className="level-chip" data-tip="From the average of these days"><Icon name="trophy" size={16} />{level.name}</span>}
              {!phone && counts && <SeenLine s={seen} onOpen={() => { setSeenAsk((x) => x + 1); whereRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }) }} />}
            </>} />
          {phone ? (<>
            {counts && <SeenCard s={seen} before={span === 'day' ? seenPrev : undefined} perDay={span === 'day' ? undefined : shown}
              periodWord={span === 'day' ? (isNow ? 'yesterday' : 'the day before') : ''} emptyWord={span === 'day' ? (isNow ? 'today' : 'this day') : hours ? 'in these hours' : totalWord(span, start, last, today)} onApp={openApp} />}
            {(showLine || tabbed) && <section className={cx('card pad', tabbed && 'tabbed')}>
              {tabbed ? (
                showLine ? <CardTabs<Tab> value={open} onChange={setTab} items={tabs} trail={ratingChip} />
                  : <div className="card-head"><span className="t-tm">Days</span>{ratingChip}</div>
              ) : <div className="card-head">
                <span className="t-tm">{span === 'day' ? 'Timeline' : strips ? 'Day by day' : 'Calendar'}</span>
                {ratingChip}
              </div>}
              {open === 'days' ? (
                hours ? <WindowRows days={days} first={start} last={last} today={today} byWorth={byRating} onDay={(k) => go('day', k)} />
                  : <DayRows first={start} last={last} today={today} device={device} byWorth={byRating} onDay={(k) => go('day', k)} />
              ) : open === 'weeks' ? (
                <WeekRows first={start} last={last} today={today} device={device} byWorth={byRating} total={totals} onWeek={(k) => go('week', k)} />
              ) : span === 'day' ? (
                <Timeline act={d.act} items={d.stats.items} idx={catIndex} devices={deviceMap} dayStartMs={parseIso(start).getTime() + dsm * 60_000} isToday={isNow}
                  colorBy={rated ? colorBy : 'apps'} selected={selected?.startsWith('cat:') && scope.apps ? null : selected} onSelect={pick} locate={locate} hover={hover} />
              ) : strips ? (
                <WeekStrips days={days} keys={keys} today={today} dsm={dsm} items={d.stats.items} colorBy={rated ? colorBy : 'apps'}
                  selected={hover ?? (selected?.startsWith('cat:') ? null : selected)} locate={locate} onDay={(k) => go('day', k)} />
              ) : (
                <MonthGrid days={days} start={start} n={n} today={today} dsm={dsm} hits={hits} onDay={(k) => go('day', k)} short />
              )}
            </section>}
            <section className="card flush" ref={whereRef}>
              <Where stats={d.stats} selected={selected} onSelect={setSelected} colorBy={span === 'day' || strips ? (rated ? colorBy : 'apps') : rated ? 'worth' : 'plain'}
                period={span === 'custom' ? 'range' : span} worth={worth} onClearWorth={() => setWorth(null)} onLocate={setLocate} onHover={setHover} sheet />
            </section>
            {!hours && <BlockedCard from={parseIso(start).getTime() + dsm * 60_000} to={parseIso(addKey(last, 1)).getTime() + dsm * 60_000} multiDay={span !== 'day'} />}
          </>) : (<>
            {draws.length > 0 && (
              <section className={cx('dash-chart', `is-${span === 'day' ? 'day' : draw}`)} aria-label={span === 'day' ? 'Timeline' : 'Chart'}>
                <div className="where-h">
                  {span === 'day' ? <h2>Timeline</h2> : <Seg<Draw> value={draw} onChange={setDraw} items={draws} label="Show" />}
                  {rated && scope.apps && (span === 'day' || draw === 'line' || draw === 'cols') && <span className="row gap-8"><span className="t-bs c-muted">Colour by</span><Seg<ColorBy> value={colorBy} onChange={setColorBy} label="Colour by" items={[{ value: 'apps', label: 'App' }, { value: 'worth', label: RATING }]} /></span>}
                </div>
                {span === 'day' ? (
                  <Timeline act={d.act} items={d.stats.items} idx={catIndex} devices={deviceMap} dayStartMs={parseIso(start).getTime() + dsm * 60_000} isToday={isNow}
                    colorBy={rated ? colorBy : 'apps'} selected={selected?.startsWith('cat:') && scope.apps ? null : selected} onSelect={pick} locate={locate} hover={hover} />
                ) : (
                  <div className="dash-plot">
                    {draw === 'line' ? (
                      <WeekStrips days={days} keys={keys} today={today} dsm={dsm} items={d.stats.items} colorBy={rated ? colorBy : 'apps'}
                        selected={hover ?? (selected?.startsWith('cat:') ? null : selected)} locate={locate} onDay={(k) => go('day', k)} />
                    ) : draw === 'cols' ? (
                      <DayColumns days={days} keys={keys} today={today} items={d.stats.items} by={rated && (colorBy === 'worth' || !scope.apps) ? 'worth' : 'apps'} avg={tracked.length > 1 ? d.stats.totalS / tracked.length : undefined}
                        focus={rated && (colorBy === 'worth' || !scope.apps) ? worth : hover ?? (selected?.startsWith('cat:') ? null : selected)} onDay={(k) => go('day', k)} />
                    ) : draw === 'cal' ? (
                      <MonthGrid days={days} start={start} n={n} today={today} dsm={dsm} hits={hits} onDay={(k) => go('day', k)} />
                    ) : (span === 'week' || span === 'month') && <PeriodsTable kind={span} last={last} today={today} onPick={(k) => go(span, k)} current={start} />}
                  </div>
                )}
              </section>
            )}
            <div className="dash-where" ref={whereRef}>
              <Where stats={d.stats} selected={selected} onSelect={setSelected} colorBy={rated ? colorBy : 'apps'} period={span === 'custom' ? 'range' : span}
                worth={worth} onClearWorth={() => setWorth(null)} onLocate={setLocate} onHover={setHover} within={hours ? undefined : within}
                seen={counts ? { rows: seenNow, summary: seen, scale: seenScale, open: seenAsk } : undefined} />
            </div>
          </>)}
        </>
      )}
      </PageBody>
    </SeenCtx.Provider>
    </DashPeriod.Provider>
  )
}

const strips0 = (span: Span, n: number) => span === 'week' || (span === 'custom' && n <= 14)

/** Day and month, with the year only when it isn't this one ("Nov 10 – 16", "Dec 28, 2025 – Jan 3, 2026"). */
function shortRange(a: string, b: string, today: string) {
  const other = a.slice(0, 4) !== today.slice(0, 4) || b.slice(0, 4) !== today.slice(0, 4)
  return new Intl.DateTimeFormat([], { day: 'numeric', month: 'short', ...(other ? { year: 'numeric' } : {}) }).formatRange(parseIso(a), parseIso(b))
}
const otherYear = (k: string, today: string) => k.slice(0, 4) !== today.slice(0, 4)

/**
 * Phones: the period's one name, short enough to share the top bar with the "Today" chip at 130 % text
 * on a 360 px phone ("Wed, Dec 30, 2025" is the longest day).
 */
function phoneTitle(span: Span, start: string, last: string, today: string, isNow: boolean): string {
  if (span === 'day') {
    if (start === today) return 'Today'
    if (start === addKey(today, -1)) return 'Yesterday'
    return parseIso(start).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short', ...(otherYear(start, today) ? { year: 'numeric' } : {}) })
  }
  if (span === 'week') return isNow ? 'Last 7 days' : shortRange(start, last, today)
  if (span === 'month') return isNow ? 'This month' : parseIso(start).toLocaleDateString([], { month: 'long', ...(otherYear(start, today) ? { year: 'numeric' } : {}) })
  return shortRange(start, last, today)
}

/** Phones, the current period: its dates, in grey beside the title (never the title again). */
function phoneDates(span: Span, start: string, last: string, today: string): string {
  if (span === 'day') return parseIso(start).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })
  if (span === 'month') return parseIso(start).toLocaleDateString([], { month: 'long' })
  if (span === 'custom') return `${daysBetween(start, last) + 1} days`
  return shortRange(start, last > today ? today : last, today)
}

/** Two arrows, always in the same place: one period back, one forward. */
function PeriodNav({ span, start, last, n, today, isNow, onGo, onRange, keys }: {
  span: Span; start: string; last: string; n: number; today: string; isNow: boolean; onGo: (k: string) => void; onRange: (a: string, b: string) => void
  /** Computers: the ← / → keys do what the arrows do, and their tooltips say so. */
  keys?: { back: () => void; forward: () => void }
}) {
  const word = span === 'day' ? 'Day' : span === 'week' ? '7 days' : span === 'custom' ? `${n} days` : 'Month'
  const back = () => (span === 'custom' ? onRange(addKey(start, -n), addKey(start, -1)) : onGo(addKey(start, -1)))
  const forward = () => {
    if (span === 'custom') {
      let b = addKey(last, n)
      if (b > today) b = today
      onRange(addKey(b, -(n - 1)), b)
    } else onGo(span === 'day' ? addKey(start, 1) : span === 'week' ? addKey(last, 7) : addKey(last, 1))
  }
  if (keys) { keys.back = back; keys.forward = () => { if (!isNow) forward() } }
  return (
    <div className="daynav">
      <IBtn icon="chevLeft" label={`${word} before`} onClick={back} data-tip={keys ? `${word} before (←)` : `${word} before`} />
      <IBtn icon="chevRight" label={`${word} after`} onClick={forward} disabled={isNow} data-tip={keys ? `${word} after (→)` : `${word} after`} />
    </div>
  )
}

/**
 * Phones (F-007): the period's chip opens a sheet, Day / Week / Month / Custom range. Custom range is
 * the sheet's second step (Back returns to the list), not a second sheet.
 */
function SpanMenu({ span, onPick, range, onRange }: { span: Span; onPick: (s: Span) => void; range: { start: string; last: string; today: string; hours: Hours | null }; onRange: (a: string, b: string, h: Hours | null) => void }) {
  const [open, setOpen] = useState(false)
  const [view, setView] = useState<'list' | 'range'>('list')
  const close = () => { setOpen(false); setView('list') }
  const items: [Span, string, IconName][] = [['day', 'Day', 'today'], ['week', 'Week', 'week'], ['month', 'Month', 'month'], ['custom', 'Custom range', 'tune']]
  // A range with hours says its hours on the chip: the top bar has room only for its dates.
  const label = span === 'custom' ? (range.hours ? hoursLabel(range.hours) : 'Custom') : items.find(([v]) => v === span)![1]
  return (
    <>
      <button type="button" className="menu-btn state span-btn" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={`Period: ${label}`}>
        {label}<Icon name="chevDown" size={18} />
      </button>
      {open && (
        <Dialog title={view === 'range' ? 'Custom range' : 'Period'} onClose={close} view={view} onBack={view === 'range' ? () => setView('list') : undefined}>
          {view === 'list' ? (
            <div className="pick-list" role="radiogroup" aria-label="Period">
              {items.map(([v, l, icon]) => <PickRow key={v} icon={icon} label={l} sel={span === v} onClick={() => { if (v === 'custom') setView('range'); else { close(); onPick(v) } }} />)}
            </div>
          ) : <RangeBody {...range} onApply={(a, b, h) => { close(); onRange(a, b, h) }} />}
        </Dialog>
      )}
    </>
  )
}

/** Custom range on desktop: a popover under the switcher. */
function RangePicker({ start, last, today, hours, onApply, onClose }: { start: string; last: string; today: string; hours: Hours | null; onApply: (a: string, b: string, h: Hours | null) => void; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const h = (e: MouseEvent) => { if (!ref.current?.parentElement?.contains(e.target as Node)) onClose() }
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('mousedown', h)
    document.addEventListener('keydown', k)
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k) }
  }, [onClose])
  return <div className="menu range-pop" ref={ref} role="dialog" aria-label="Custom range"><RangeBody start={start} last={last} today={today} hours={hours} onApply={onApply} /></div>
}

/** "nights" when each window runs past midnight, else "days". */
const overnightWord = (h: Hours, n: number) => (h.to < h.from ? (n === 1 ? 'night' : 'nights') : n === 1 ? 'day' : 'days')

/**
 * Custom range: a few quick ones fill the dates, or any two dates; and the hours of each day to count
 * (the same two times is the whole day). An end before the start runs into the next morning.
 */
function RangeBody({ start, last, today, hours, onApply }: { start: string; last: string; today: string; hours: Hours | null; onApply: (a: string, b: string, h: Hours | null) => void }) {
  const [a, setA] = useState(start)
  const [b, setB] = useState(last)
  const [from, setFrom] = useState(clock(hours?.from ?? 0))
  const [to, setTo] = useState(clock(hours?.to ?? 0))
  const ok = validKey(a) && validKey(b)
  const [lo, hi] = a <= b ? [a, b] : [b, a]
  const days = ok ? daysBetween(lo, hi > today ? today : hi) + 1 : 0
  const f = parseClock(from), t = parseClock(to)
  const h: Hours | null = f != null && t != null && f !== t ? { from: f, to: t } : null
  const preset = (n: number) => { setA(addKey(today, -(n - 1))); setB(today) }
  const on = (n: number) => a === addKey(today, -(n - 1)) && b === today
  const note = days > MAX_RANGE ? `Up to ${MAX_RANGE} days`
    : days > 0 ? `${days} ${h ? overnightWord(h, days) : days === 1 ? 'day' : 'days'}${h ? ` · ${fmtDuration(windowMinutes(h) * 60)} each` : ''}` : ''
  return (
    <>
      <div className="row gap-8 wrap range-quick">
        {[[7, 'Last 7 days'], [14, 'Last 14 days'], [30, 'Last 30 days'], [90, 'Last 90 days']].map(([n, l]) => <Chip key={n} kind="filter" sel={on(n as number)} onClick={() => preset(n as number)}>{l}</Chip>)}
      </div>
      <div className="range-dates">
        <label className="col gap-4 t-bs c-muted">From<input className="time-input" type="date" max={today} value={a} onChange={(e) => e.target.value && setA(e.target.value)} /></label>
        <label className="col gap-4 t-bs c-muted">To<input className="time-input" type="date" max={today} value={b} onChange={(e) => e.target.value && setB(e.target.value)} /></label>
      </div>
      <div className="range-hours" role="group" aria-label="Hours of each day">
        <div className="row gap-8">
          <span className="t-tm grow">Hours</span>
          <Chip kind="filter" sel={!h} onClick={() => { setFrom('00:00'); setTo('00:00') }}>All day</Chip>
        </div>
        <div className="range-dates">
          <label className="col gap-4 t-bs c-muted">From<input className="time-input" type="time" value={from} onChange={(e) => e.target.value && setFrom(e.target.value)} /></label>
          <label className="col gap-4 t-bs c-muted">To<input className="time-input" type="time" value={to} onChange={(e) => e.target.value && setTo(e.target.value)} /></label>
        </div>
        {h && h.to < h.from && <span className="t-bs c-muted">Until {hoursLabel(h).split(' – ')[1]} the next morning</span>}
      </div>
      <div className="row gap-8">
        <span className="t-bs c-faint grow">{note}</span>
        <Btn disabled={!ok} onClick={() => onApply(lo, hi > today ? today : hi, h)}>Apply</Btn>
      </div>
    </>
  )
}

/** The period in one card: total (or a day's average), change, stars, and how it splits. */
function Hero({ d, prevTotal, soFar, device, per = 1, unit = 'day', totals, onTotals, seal, periodWord, totalWord, extra, levelName, worth, onWorth }: {
  d: ActDay; prevTotal?: number; soFar?: boolean; device: string; per?: number; periodWord: string; extra?: ReactNode; levelName?: string
  /** What the average is per: a day, or a night when the hours run past midnight. */
  unit?: 'day' | 'night'
  /** What the total covers, e.g. "this month" or "in October" (F-005: says what it covers). */
  totalWord: string
  /** Weeks and months: show the total instead of the time a day; [onTotals] swaps them. */
  totals?: boolean; onTotals?: (t: boolean) => void
  /** Your own finished day with 3+ stars: the first time it's seen, its stars fill (activity/Reward.tsx). */
  seal?: { owner: string; key: string; when: string }
  worth: BandId | null; onWorth: (w: BandId | null) => void
}) {
  const { devices } = useLens()
  const phone = useNarrow()
  const [sealPlays] = useState(() => !!seal && firstSeal(seal.owner, seal.key))
  const all = !!totals && per > 1
  const k = all ? 1 : 1 / Math.max(1, per)
  const total = d.stats.totalS * k
  // The other measure, always on show under the number: tap either to swap them.
  const other = per > 1 && onTotals ? (all ? `${fmtDuration(d.stats.totalS / per)} a ${unit}` : `${fmtDuration(d.stats.totalS)} ${totalWord}`) : null
  const rated = anyRated(d.stats)
  const machines = machinesOf(devices).map((m) => ({ d: m.machine, s: (d.stats.byMachine.get(m.machine.id) ?? 0) * k })).filter((m) => m.s >= 60).sort((a, b) => b.s - a.s)
  const same = (d.stats.sameTimeS ?? 0) * k
  const bar = rated
    // Only the rating steps that have time (at least a minute), best first: Great, Good … Brain rot.
    ? bandsOf(d.stats).map((b) => ({ key: b.band.id as string, s: b.s * k, color: b.band.color, label: b.band.name })).filter((b) => b.s >= 60)
    : machines.map((m, i) => ({ key: m.d.id, s: m.s, color: m.d.kind === 'android' ? 'var(--phone)' : i === 0 ? 'var(--pc)' : 'var(--tl-3)', label: shortDevice(m.d) }))
  const barTotal = bar.reduce((a, b) => a + b.s, 0) || 1
  if (!phone) return (
    <section className="hero sum" aria-label="Summary">
      <div className="sum-num" data-stars={d.score ? d.score.stars : 0}>
        <div className="sum-line">
          <span className="hero-num t-num">{fmtDuration(total)}</span>
          {per > 1 ? <span className="t-bm c-muted">{all ? totalWord : `a ${unit} on average`}</span> : soFar && <span className="t-bm c-muted">so far</span>}
        </div>
        <div className="hero-sub t-bm c-muted">
          {!!prevTotal && !all && <span className="row gap-4"><Trend now={total} before={prevTotal} />vs {periodWord}</span>}
          {other && <button type="button" className="sum-swap state" onClick={() => onTotals!(!all)} data-tip={all ? 'Show the time a day' : 'Show the total'} aria-label={`Show ${other}`}><span className="t-num">{all ? other : `${fmtDuration(d.stats.totalS)} in total`}</span><Icon name="reorder" size={14} /></button>}
        </div>
        {levelName && <span className="num-level"><Icon name="trophy" size={16} />{levelName}</span>}
        <span className="num-stars" role="img" aria-label={d.score ? `${d.score.stars} of 5 stars, from how your time was rated` : 'No stars yet: rate your categories to earn them'}>
          <Stars n={d.score ? d.score.stars : null} size={20} label={false} />
        </span>
      </div>
      <div className="sum-split">
        <div className="hero-bar">
          {bar.filter((b) => b.s > 0).map((b) => <i key={b.key} className={cx(worth && worth !== b.key && 'dim')} style={{ flexGrow: b.s / barTotal, background: b.color }} data-tip={`${b.label} ${fmtDuration(b.s)} · ${Math.round((b.s / barTotal) * 100)}%`} />)}
        </div>
        <div className="hero-legend">
          <span className="sum-chips">{bar.map((b) => {
            const w = rated ? (b.key as BandId) : null
            const inner = <><i style={{ background: b.color }} /><span className="c-muted">{b.label}</span><b className="t-num">{fmtDuration(b.s)}</b></>
            return w ? (
              <button key={b.key} type="button" className={cx('cell state', worth === w && 'on')} aria-pressed={worth === w} onClick={() => onWorth(worth === w ? null : w)}
                data-tip={worth === w ? 'Show everything' : `Show only what’s ${b.label.toLowerCase()}`}>{inner}</button>
            ) : <span key={b.key} className="cell">{inner}</span>
          })}</span>
          {device === 'all' && (rated ? machines.length > 1 : false) && (
            <span className="hero-devs">
              {machines.slice(0, 3).map((m) => <span key={m.d.id} className="t-num" data-tip={shortDevice(m.d)}><Icon name={deviceIcon(m.d.kind)} size={16} />{fmtDuration(m.s)}</span>)}
              {machines.length > 3 && <span className="t-num" tabIndex={0} data-tip={machines.slice(3).map((m) => `${shortDevice(m.d)} ${fmtDuration(m.s)}`).join(' · ')}>+{machines.length - 3}</span>}
              {same >= 60 && <span className="t-num" tabIndex={0} data-tip={`${fmtDuration(same)} on more than one device at once, counted once in the total`}><Icon name="devices" size={16} />{fmtDuration(same)}</span>}
            </span>
          )}
        </div>
      </div>
      <div className="hero-score" data-tip={d.score ? `${d.score.score}/100 · the greener your time, the more stars` : 'Rate your categories to earn stars'}>
        <span className="score-big t-num" aria-hidden>{d.score ? d.score.stars : '–'}</span>
        {sealPlays && seal && d.score ? <SealedStars stars={d.score.stars} wellS={d.stats.goodS} when={seal.when} play /> : (
          <span role="img" aria-label={d.score ? `${d.score.stars} of 5 stars, from how your time was rated` : 'No stars yet: rate your categories to earn them'}>
            <Stars n={d.score ? d.score.stars : null} size={18} label={false} />
          </span>
        )}
        {extra}
      </div>
    </section>
  )
  return (
    <section className="hero card">
      <div className="hero-top">
        <div className="col">
          {other ? (
            <button type="button" className="hero-num hero-swap t-num" onClick={() => onTotals!(!all)} aria-label={`${fmtDuration(total)} ${all ? totalWord : `a ${unit} on average`}. Show ${other}`}>{fmtDuration(total)}</button>
          ) : <span className="hero-num t-num">{fmtDuration(total)}</span>}
          <span className="hero-sub t-bm c-muted">
            {per > 1 && <span>{all ? totalWord : `a ${unit} on average`}</span>}
            {!!prevTotal && !all && <><Trend now={total} before={prevTotal} /><span>vs {periodWord}</span></>}
            {soFar && <span className="c-faint">· so far</span>}
          </span>
          {other && (
            <button type="button" className="hero-other state" onClick={() => onTotals!(!all)}>
              <span className="t-num">{other}</span><Icon name="reorder" size={16} />
            </button>
          )}
        </div>
        <div className="hero-score" data-tip={d.score ? `${d.score.score}/100 · the greener your time, the more stars` : 'Rate your categories to earn stars'}>
          {sealPlays && seal && d.score ? <SealedStars stars={d.score.stars} wellS={d.stats.goodS} when={seal.when} play /> : (
            <span role="img" aria-label={d.score ? `${d.score.stars} of 5 stars, from how your time was rated` : 'No stars yet: rate your categories to earn them'}>
              <Stars n={d.score ? d.score.stars : null} size={22} label={false} />
            </span>
          )}
          {extra}
        </div>
      </div>
      <div className="hero-bar" aria-hidden>
        {bar.filter((b) => b.s > 0).map((b) => <i key={b.key} className={cx(worth && worth !== b.key && 'dim')} style={{ flexGrow: b.s / barTotal, background: b.color }} />)}
      </div>
      <div className="hero-legend">
        {bar.map((b) => {
          const w = rated ? (b.key as BandId) : null
          const inner = (
            <>
              <i style={{ background: b.color }} />
              <span className="c-muted">{b.label}</span>
              <b className="t-num">{fmtDuration(b.s)}</b>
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
          <span className={cx('same t-bs c-faint', !(rated && machines.length > 1) && 'push')} data-tip="On more than one device at the same time. Counted once in the total.">{fmtDuration(same)} overlapping, counted once</span>
        )}
      </div>
    </section>
  )
}

interface Strip { key: string; s: number; e: number; label: string; title: string; color: string }

/** A week as seven timelines, one per day: what had your attention, hour by hour. */
function WeekStrips({ days, keys, today, dsm, items, colorBy, selected, locate, onDay }: {
  days: ActDay[]; keys: string[]; today: string; dsm: number; items: { key: string }[]; colorBy: ColorBy; selected: string | null; locate: Locate | null; onDay: (k: string) => void
}) {
  const { catIndex, scope } = useLens()
  const [tip, setTip] = useState<{ b: Strip; x: number; y: number } | null>(null)
  const rank = useMemo(() => new Map(items.map((it, i) => [it.key, i])), [items])
  const byKey = new Map(days.map((x) => [x.key, x]))
  const start = keys[0]
  const { rows, from, to } = useMemo(() => {
    const cat = makeCategorizer(catIndex)
    let lo = Infinity, hi = -Infinity
    const rows = keys.map((k) => {
      const d = byKey.get(k)
      const base = parseIso(k).getTime() + dsm * 60_000
      const out: Strip[] = []
      for (const p of d?.act.across ?? []) {
        const e = d!.act.events[p.i]
        const c = cat(evRow(e))
        const { key, label } = blockOf(e, c, catIndex, scope)
        const color = colorBy === 'worth' || !scope.apps ? rateColor(ratingOf(c, catIndex)) : appColor(rank.get(key) ?? -1)
        const last = out[out.length - 1]
        if (last && last.key === key && p.s - base - last.e < 120_000) { last.e = p.e - base; continue }
        out.push({ key, s: p.s - base, e: p.e - base, label, title: (e.title ?? '').trim(), color })
        lo = Math.min(lo, p.s - base)
        hi = Math.max(hi, p.e - base)
      }
      return { k, d, base, strips: out }
    })
    if (!isFinite(lo)) return { rows, from: 0, to: 24 * HOUR }
    let from = Math.floor(lo / HOUR) * HOUR, to = Math.ceil(hi / HOUR) * HOUR
    while (to - from < 8 * HOUR) { if (to < 24 * HOUR) to += HOUR; if (to - from < 8 * HOUR && from > 0) from -= HOUR; if (from <= 0 && to >= 24 * HOUR) break }
    return { rows, from, to }
  }, [days, keys, dsm, colorBy, rank, catIndex, scope]) // eslint-disable-line react-hooks/exhaustive-deps
  const span = to - from
  const pct = (t: number) => ((t - from) / span) * 100
  const step = span / HOUR <= 12 ? 2 : 3
  const ticks: number[] = []
  for (let t = from; t <= to; t += step * HOUR) ticks.push(t)
  const max = Math.max(1, ...days.map((x) => x.stats.totalS))
  const hourLabel = (t: number) => new Date(parseIso(start).getTime() + dsm * 60_000 + t).toLocaleTimeString([], { hour: 'numeric' })
  const clockLabel = (t: number) => new Date(parseIso(start).getTime() + dsm * 60_000 + t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  return (
    <div className="wk" onMouseLeave={() => setTip(null)}>
      <div className="wk-row axis">
        <span />
        <div className="ticks">{ticks.map((t) => <span key={t} style={{ left: `${pct(t)}%` }}>{hourLabel(t)}</span>)}</div>
        <span />
      </div>
      {rows.map(({ k, d, base, strips }) => {
        const s = d?.stats.totalS ?? 0
        const focus = locate?.key ?? selected
        return (
          <button key={k} type="button" className={cx('wk-row state', k === today && 'today', !s && 'none')} disabled={!s} onClick={() => onDay(k)}>
            <span className="when"><b>{parseIso(k).toLocaleDateString([], { weekday: 'short' })}</b><span>{parseIso(k).getDate()}</span></span>
            <span className="track">
              {ticks.map((t) => <i key={t} className="grid" style={{ left: `${pct(t)}%` }} />)}
              {strips.map((b, i) => (
                <i key={i} className={cx('blk', focus && b.key !== focus && 'dim')} style={{ left: `${pct(b.s)}%`, width: `${((b.e - b.s) / span) * 100}%`, background: b.color }}
                  onMouseMove={(e) => setTip({ b, x: e.clientX, y: e.clientY })} />
              ))}
              {locate?.spans.map(([a, z], i) => {
                const lo = Math.max(a - base, from), hi = Math.min(z - base, to)
                return hi > lo ? <i key={`l${i}`} className="loc" style={{ left: `${pct(lo)}%`, width: `max(4px, ${((hi - lo) / span) * 100}%)` }} /> : null
              })}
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
          <div className="meta">{clockLabel(tip.b.s)} – {clockLabel(tip.b.e)}</div>
        </div>,
        document.body,
      )}
    </div>
  )
}

const longDate = (k: string) => parseIso(k).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })

/** Computers: a column a day, stacked by rating (the best at the bottom) or by app (as coloured in the list). */
function DayColumns({ days, keys, today, items, by, avg, focus, onDay }: {
  days: ActDay[]; keys: string[]; today: string; items: Item[]; by: 'apps' | 'worth'; avg?: number; focus: string | null; onDay: (k: string) => void
}) {
  const { catIndex, scope } = useLens()
  const cols = useMemo(() => {
    const cat = makeCategorizer(catIndex)
    const top = items.slice(0, TOP_COLORS)
    const byKey = new Map(days.map((x) => [x.key, x]))
    return keys.map((k): Col => {
      const x = byKey.get(k)
      const total = x?.stats.totalS ?? 0
      let parts: ColPart[] = []
      if (x && total && by === 'worth') parts = bandsOf(x.stats).map((b) => ({ key: b.band.id, label: b.band.name, s: b.s, color: b.band.color }))
      else if (x && total) {
        // The same once-counted pieces as the timeline, so a column is as tall as the day was long.
        const sums = new Map<string, number>()
        for (const p of x.act.across) { const e = x.act.events[p.i]; const id = blockOf(e, cat(evRow(e)), catIndex, scope).key; sums.set(id, (sums.get(id) ?? 0) + (p.e - p.s) / 1000) }
        let rest = 0
        for (const [id, s] of sums) if (!top.some((t) => t.key === id)) rest += s
        parts = top.flatMap((t, i) => (sums.get(t.key) ? [{ key: t.key, label: t.label, s: sums.get(t.key)!, color: appColor(i) }] : []))
        if (rest > 0) parts.push({ key: '…', label: 'Everything else', s: rest, color: 'var(--tl-other)' })
      }
      const d = parseIso(k)
      const n = keys.length
      const label = n <= 14 ? <>{d.toLocaleDateString([], { weekday: 'short' })} <i>{d.getDate()}</i></> : n <= 31 ? d.getDate() : d.getDay() === 1 ? d.toLocaleDateString([], { day: 'numeric', month: 'short' }) : ''
      return { key: k, name: longDate(k), total, parts, mark: k === today, label, note: k === today ? 'So far' : undefined }
    })
  }, [days, keys, items, by, today, catIndex, scope])
  return <Columns cols={cols} avg={avg} onOpen={onDay} focus={focus && cols.some((c) => c.parts.some((p) => p.key === focus)) ? focus : null} label="Time each day" className="big" />
}

/** Computers: the page's parts, empty, in their places, so nothing jumps when the numbers arrive. */
function DashSkeleton({ day }: { day: boolean }) {
  return (
    <>
      <section className="hero sum" aria-hidden><div className="skeleton" style={{ width: 200, height: 48 }} /><div className="skeleton" style={{ height: 32 }} /><div className="skeleton" style={{ width: 100, height: 20 }} /></section>
      <section className="dash-chart" aria-hidden><div className="where-h" /><div className={cx('skeleton', !day && 'dash-plot')} style={day ? { height: 128 } : undefined} /></section>
      <div className="dash-where" aria-hidden><div className="where" /></div>
    </>
  )
}

/** A month, or any longer range, as a calendar of days. */
/** Phones: a cell is ~48 px wide, so its time is whole hours ("11h") or minutes; the exact time is in its name. */
const shortTime = (s: number) => (s >= 3600 ? `${Math.round(s / 3600)}h` : `${Math.max(1, Math.round(s / 60))}m`)

function MonthGrid({ days, start, n, today, hits, onDay, short }: { days: ActDay[]; start: string; n: number; today: string; dsm: number; hits?: Set<string>; onDay: (k: string) => void; short?: boolean }) {
  const byKey = new Map(days.map((x) => [x.key, x]))
  const lead = (parseIso(start).getDay() + 6) % 7
  const max = Math.max(3600, ...days.map((x) => x.stats.totalS))
  // Computers: a day pointed at says how it went.
  const [at, setAt] = useState<{ k: string; el: HTMLElement } | null>(null)
  const over = at ? byKey.get(at.k) : undefined
  return (
    <div className="mgrid" onPointerLeave={() => setAt(null)}>
      {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((w) => <span key={w} className="dow">{w}</span>)}
      {Array.from({ length: lead }, (_, i) => <span key={`o${i}`} />)}
      {Array.from({ length: n }, (_, i) => {
        const k = addKey(start, i)
        const x = byKey.get(k)
        const s = x?.stats.totalS ?? 0
        const parts = x && anyRated(x.stats) ? bandsOf(x.stats) : null
        return (
          <button key={k} type="button" className={cx('mcell state', k === today && 'today', !s && 'none', hits?.has(k) && 'hit')} disabled={!s} onClick={() => onDay(k)}
            {...(short ? {} : { onPointerEnter: (e: React.PointerEvent<HTMLElement>) => setAt({ k, el: e.currentTarget }) })}
            aria-label={s ? `${longDate(k)}: ${fmtDuration(s)}` : undefined}
            style={{ ['--a' as string]: `${Math.round(4 + (s / max) * 22)}%` }}>
            <span className="n">{n > 31 && (i === 0 || parseIso(k).getDate() === 1) ? parseIso(k).toLocaleDateString([], { month: 'short', day: 'numeric' }) : parseIso(k).getDate()}</span>
            {s > 0 && <span className="t t-num">{short ? shortTime(s) : fmtDuration(s)}</span>}
            {parts && <span className="mini">{parts.map((b) => <i key={b.band.id} style={{ flexGrow: b.s, background: b.band.color }} />)}</span>}
          </button>
        )
      })}
      {at && over && over.stats.totalS > 0 && <ColCard el={at.el} open c={{ name: longDate(at.k), total: over.stats.totalS, note: over.score ? `${over.score.stars} of 5 stars` : undefined, parts: anyRated(over.stats) ? [...bandsOf(over.stats)].reverse().map((b) => ({ key: b.band.id, label: b.band.name, s: b.s, color: b.band.color })) : [] }} />}
    </div>
  )
}

/**
 * Computers: every week (or month) in a table: stars, time a day, how it split, so you can compare them
 * without stepping through one by one. A row opens its week.
 */
function PeriodsTable({ kind, last, today, current, onPick }: { kind: 'week' | 'month'; last: string; today: string; current: string; onPick: (k: string) => void }) {
  const { catIndex, deviceMap } = useLens()
  const n = kind === 'week' ? 7 : 6
  // Weeks are the 7 days ending on a date; the list ends with the newest one you can open.
  const end = kind === 'week' ? (last > today ? today : last) : addKey(monthStart(today), daysInMonth(today) - 1)
  const periods = useMemo(() => {
    const out: { start: string; last: string; key: string }[] = []
    if (kind === 'week') {
      for (let i = 0; i < n; i++) { const l = addKey(end, -7 * i); out.push({ start: addKey(l, -6), last: l, key: l }) }
    } else {
      for (let i = 0; i < n; i++) { const st = nextMonth(monthStart(today), -i); out.push({ start: st, last: addKey(st, daysInMonth(st) - 1), key: st }) }
    }
    return out
  }, [kind, end, today, n])
  const from = periods[periods.length - 1].start
  const to = addKey(periods[0].last > today ? today : periods[0].last, 1)
  const { days, loading } = useActivity(from, to)
  const rows = useMemo(() => periods.map((p) => {
    const ds = days.filter((d) => d.key >= p.start && d.key <= p.last)
    const tracked = ds.filter((d) => d.stats.totalS > 0)
    const whole = tracked.length ? periodOf(tracked, p.start, catIndex, deviceMap) : null
    const parts = whole && anyRated(whole.stats) ? bandsOf(whole.stats) : null
    const finished = tracked.filter((d) => d.key < today).length
    return { ...p, whole, parts, per: tracked.length ? (whole?.stats.totalS ?? 0) / tracked.length : 0, level: finished >= 3 && whole?.score ? levelFor(whole.score.score) : null }
  }), [periods, days, catIndex, deviceMap, today])
  const max = Math.max(1, ...rows.map((r) => r.per))
  const fmtRange = (a: string, b: string) => `${parseIso(a).toLocaleDateString([], { day: 'numeric', month: 'short' })} – ${parseIso(b).toLocaleDateString([], { day: 'numeric', month: 'short' })}`
  if (loading && !days.length) return <div className="skeleton" style={{ height: '100%' }} />
  return (
    <div className="plist" role="table" aria-label={kind === 'week' ? 'Weeks' : 'Months'}>
      <div className="plist-row head" role="row">
        <span role="columnheader">{kind === 'week' ? 'Week' : 'Month'}</span><span role="columnheader">Stars</span><span role="columnheader">Level</span>
        <span role="columnheader">Time a day</span><span role="columnheader" className="num">Average</span><span role="columnheader" className="num">Total</span>
      </div>
      {rows.map((r) => (
        <button key={r.key} type="button" role="row" className={cx('plist-row', r.start === current && 'on')} disabled={!r.whole} onClick={() => onPick(r.key)}>
          <span role="cell" className="ellipsis">{kind === 'week' ? (r.last === end && end === today ? 'Last 7 days' : fmtRange(r.start, r.last)) : monthLabel(r.start, today)}</span>
          <span role="cell">{r.whole && <Stars n={r.whole.score ? r.whole.score.stars : null} size={14} />}</span>
          <span role="cell" className="c-muted ellipsis">{r.level?.name}</span>
          <span role="cell" className="mini-bar">
            {r.whole && <span className="fill" style={{ width: `${(r.per / max) * 100}%` }}>
              {r.parts ? r.parts.map((b) => <i key={b.band.id} style={{ flexGrow: b.s, background: b.band.color }} data-tip={`${b.band.name} ${Math.round((b.s / (r.whole!.stats.totalS || 1)) * 100)}%`} />) : <i style={{ flexGrow: 1, background: 'var(--primary)' }} />}
            </span>}
          </span>
          <span role="cell" className="num t-num">{r.whole ? fmtDuration(r.per) : '–'}</span>
          <span role="cell" className="num t-num c-muted">{r.whole ? fmtDuration(r.whole.stats.totalS) : 'Nothing tracked'}</span>
        </button>
      ))}
    </div>
  )
}

/** Flat tabs across the top of a card: the label, and a line under the open one. */
function CardTabs<T extends string>({ value, onChange, items, trail }: { value: T; onChange: (v: T) => void; items: { value: T; label: string }[]; trail?: ReactNode }) {
  return (
    <div className="ctabs">
      <div className="ctabs-list" role="tablist">
        {items.map((it) => (
          <button key={it.value} type="button" role="tab" aria-selected={it.value === value} className={cx('ctab state', it.value === value && 'on')} onClick={() => onChange(it.value)}>
            <span>{it.label}</span>
          </button>
        ))}
      </div>
      {trail}
    </div>
  )
}

/** The days [first, last], newest first, one row each. */
/** Phones, a range with hours: its days (or nights) as rows, from the days already cut to those hours. */
function WindowRows({ days, first, last, today, byWorth, onDay }: { days: ActDay[]; first: string; last: string; today: string; byWorth: boolean; onDay: (k: string) => void }) {
  const { catIndex, scope } = useLens()
  const rows = useMemo(() => {
    const by = new Map(days.map((d) => [d.key, d]))
    const out = []
    for (let k = last > today ? today : last; k >= first; k = addKey(k, -1)) out.push(daySum(k, by.get(k), today, catIndex, scope, byWorth))
    return out
  }, [days, first, last, today, catIndex, scope, byWorth])
  return <PeriodList rows={rows} onOpen={onDay} count={Math.min(7, daysBetween(first, last) + 1)} />
}

function DayRows({ first, last, today, device, byWorth, onDay }: { first: string; last: string; today: string; device: string; byWorth: boolean; onDay: (k: string) => void }) {
  const { rows, loading } = useDayRows(first, last, today, device, byWorth)
  return <PeriodList rows={rows} onOpen={onDay} loading={loading} count={Math.min(7, daysBetween(first, last) + 1)} />
}

/** The calendar weeks of [first, last], newest first, one row each; a row opens that week. */
function WeekRows({ first, last, today, device, byWorth, total, onWeek }: { first: string; last: string; today: string; device: string; byWorth: boolean; total: boolean; onWeek: (k: string) => void }) {
  const { rows, loading } = useWeekRows(first, last, today, device, byWorth, total)
  return <PeriodList rows={rows} onOpen={onWeek} loading={loading} count={5} />
}
