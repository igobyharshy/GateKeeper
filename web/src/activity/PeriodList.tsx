// Days, weeks and months as lists (phones): one row per period with its stars, its time and the
// categories it went to, so periods can be compared without stepping through them one by one.
// The rows take plain data (PeriodSum); summarize() turns a loaded day or period into one.
import { useMemo } from 'react'
import { addKey, daysInMonth, monthLabel, monthStart, onMachine, parseIso, periodOf, iso, useActivity, type ActDay } from '../data'
import { bandOf, fmtDuration, ratingOf, UNCATEGORIZED, type CategoryIndex } from '../../../shared/stats'
import type { Device } from '../../../shared/model'
import { useLens, type Scope } from '../lens'
import { Icon } from '../ui/Icon'
import { Stars, cx } from '../ui/kit'
import { WORTH, split } from './worth'

/** Time in one top-level category (or, for a partner who hides categories, one rating bucket). */
export interface Slice { id: string; name: string; color: string; s: number }

/** One row: a day, a week or a month. */
export interface PeriodSum {
  /** What opening the row navigates to (a day key, a week's last day, a month's first day). */
  key: string
  label: string
  /** The big number: the day's total, or a week's or month's time a day. */
  value: string | null
  /** Under the value: "so far", or a week's total. */
  note?: string
  stars: number | null
  slices: Slice[]
  totalS: number
}

const DAY_FMT: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }
const DM = new Intl.DateTimeFormat([], { day: 'numeric', month: 'short' })
/** "Nov 10 – 16" (or "10–16 Nov"), as the phone's language writes a range. */
const range = (a: string, b: string) => DM.formatRange(parseIso(a), parseIso(b))

/**
 * How a period's total reads (F-005): the period it covers, not a bare "all". [span] 'calweek' is a
 * Monday-to-Sunday row, possibly cut to its month.
 */
export function totalWord(span: 'week' | 'month' | 'custom' | 'calweek', start: string, last: string, today: string): string {
  const now = start <= today && today <= last
  if (span === 'week') return now ? 'in the last 7 days' : 'in these 7 days'
  if (span === 'calweek') {
    const n = daysBetweenKeys(start, last) + 1
    return now ? 'this week' : n === 7 ? 'that week' : n === 1 ? 'that day' : `in these ${n} days`
  }
  if (span === 'month') {
    if (now) return 'this month'
    const d = parseIso(start)
    return `in ${d.toLocaleDateString([], { month: 'long', ...(d.getFullYear() !== parseIso(today).getFullYear() ? { year: 'numeric' } : {}) })}`
  }
  return 'in this period'
}
const daysBetweenKeys = (a: string, b: string) => Math.round((parseIso(b).getTime() - parseIso(a).getTime()) / 86_400_000)

/** Where a day's or period's time went, as top-level categories (largest first), or as its rating ([byWorth]). */
export function slicesOf(d: ActDay | undefined, idx: CategoryIndex, scope: Scope, byWorth = false): Slice[] {
  if (!d || !d.stats.totalS) return []
  if (byWorth || !scope.categories) {
    const p = split(d.stats)
    return (['good', 'neutral', 'wasted'] as const).map((w) => ({ id: w, name: WORTH[w].label, color: WORTH[w].color, s: p[w] })).filter((x) => x.s > 0)
  }
  const out: Slice[] = (idx.children.get(null) ?? []).map((c) => ({ id: c.id, name: c.name, color: c.color ?? bandOf(ratingOf(c.id, idx)).color, s: d.stats.byCategory.get(c.id) ?? 0 }))
  out.push({ id: UNCATEGORIZED, name: 'Not sorted', color: 'var(--outline-variant)', s: d.stats.byCategory.get(UNCATEGORIZED) ?? 0 })
  return out.filter((x) => x.s >= 60).sort((a, b) => b.s - a.s)
}

/** A day as a row. */
export function daySum(key: string, d: ActDay | undefined, today: string, idx: CategoryIndex, scope: Scope, byWorth = false): PeriodSum {
  const s = d?.stats.totalS ?? 0
  const label = key === today ? 'Today' : key === addKey(today, -1) ? 'Yesterday' : parseIso(key).toLocaleDateString([], DAY_FMT)
  return { key, label, value: s ? fmtDuration(s) : null, note: key === today && s ? 'so far' : undefined, stars: s && d?.score ? d.score.stars : null, slices: slicesOf(d, idx, scope, byWorth), totalS: s }
}

/**
 * Every row in a list: label and time on the first line, stars (and a total) on the second, then a
 * strip of where the time went with the largest three named. Rows with nothing tracked stay, quietly,
 * so a week always reads as seven days.
 */
export function PeriodRow({ p, on, onOpen }: { p: PeriodSum; on?: boolean; onOpen?: (key: string) => void }) {
  const empty = p.value == null
  const named = p.slices.slice(0, 3)
  return (
    <button type="button" className={cx('prow state', on && 'on', empty && 'empty')} disabled={empty || !onOpen} onClick={() => onOpen?.(p.key)} aria-current={on || undefined}>
      <span className="prow-label">{p.label}</span>
      <span className="prow-value t-num">{empty ? 'Nothing tracked' : p.value}</span>
      {!empty && (
        <>
          <span className="prow-stars">{p.stars == null ? <span className="c-muted">No stars yet</span> : <Stars n={p.stars} size={16} />}</span>
          <span className="prow-note t-num">{p.note}</span>
          <span className="prow-strip" aria-hidden>{p.slices.map((x) => <i key={x.id} style={{ flexGrow: x.s, background: x.color }} />)}</span>
          <span className="prow-names">{named.map((x, i) => <span key={x.id}>{i > 0 && ' · '}{x.name} <span className="t-num">{fmtDuration(x.s)}</span></span>)}</span>
        </>
      )}
    </button>
  )
}

/** A list of rows; [back] adds a row at the top that goes up a level ("All weeks"). */
export function PeriodList({ rows, current, onOpen, back, loading, count = 7 }: {
  rows: PeriodSum[]; current?: string; onOpen?: (key: string) => void; back?: { label: string; onClick: () => void }; loading?: boolean; count?: number
}) {
  return (
    <div className="plist2" role="list">
      {back && <button type="button" className="plist2-back state" onClick={back.onClick}><Icon name="back" size={20} />{back.label}</button>}
      {loading ? Array.from({ length: count }, (_, i) => <div key={i} className="prow skeleton" aria-hidden />)
        : quiet(rows, current).map((p) => <div key={p.key} role="listitem"><PeriodRow p={p} on={p.key === current} onOpen={onOpen} /></div>)}
    </div>
  )
}

/** Three or more empty rows in a row become one ("Thu, Oct 1 – Fri, Oct 30 · Nothing tracked"), so gaps don't bury the days that count. */
function quiet(rows: PeriodSum[], current?: string): PeriodSum[] {
  const out: PeriodSum[] = []
  let run: PeriodSum[] = []
  const flush = () => {
    if (run.length >= 3) out.push({ ...run[run.length - 1], label: `${run[run.length - 1].label} – ${run[0].label}` })
    else out.push(...run)
    run = []
  }
  for (const r of rows) {
    if (r.value == null && r.key !== current) run.push(r)
    else { flush(); out.push(r) }
  }
  flush()
  return out
}

// Loading ---------------------------------------------------------------------------------------

const narrowTo = (days: ActDay[], device: string, idx: CategoryIndex, devices: Map<string, Device>) => (device === 'all' ? days : days.map((d) => onMachine(d, device, idx, devices)))

/** The days [first, last] as rows, newest first. */
export function useDayRows(first: string, last: string, today: string, device: string, byWorth = false): { rows: PeriodSum[]; loading: boolean } {
  const { catIndex, deviceMap, scope } = useLens()
  const end = last >= today ? addKey(today, 1) : addKey(last, 1)
  const { days, loading } = useActivity(first, end)
  const rows = useMemo(() => {
    const by = new Map(narrowTo(days, device, catIndex, deviceMap).map((d) => [d.key, d]))
    const out: PeriodSum[] = []
    for (let k = last > today ? today : last; k >= first; k = addKey(k, -1)) out.push(daySum(k, by.get(k), today, catIndex, scope, byWorth))
    return out
  }, [days, first, last, today, device, catIndex, deviceMap, scope, byWorth])
  return { rows, loading }
}

function nextMonth(start: string, n: number) {
  const d = parseIso(start)
  d.setMonth(d.getMonth() + n)
  return iso(d)
}

/**
 * The last [n] weeks (the 7 days ending on [last], and every 7 before) or months, as rows, newest
 * first. Periods older than the first one with anything tracked aren't listed.
 */
export function usePeriodRows(kind: 'week' | 'month', last: string, today: string, device: string, n = kind === 'week' ? 8 : 6): { rows: PeriodSum[]; loading: boolean } {
  const { catIndex, deviceMap, scope } = useLens()
  const periods = useMemo(() => {
    const out: { start: string; last: string; key: string }[] = []
    if (kind === 'week') {
      const end = last > today ? today : last
      for (let i = 0; i < n; i++) { const l = addKey(end, -7 * i); out.push({ start: addKey(l, -6), last: l, key: l }) }
    } else {
      for (let i = 0; i < n; i++) { const st = nextMonth(monthStart(today), -i); out.push({ start: st, last: addKey(st, daysInMonth(st) - 1), key: st }) }
    }
    return out
  }, [kind, last, today, n])
  const from = periods[periods.length - 1].start
  const to = addKey(periods[0].last > today ? today : periods[0].last, 1)
  const { days, loading } = useActivity(from, to)
  const rows = useMemo(() => {
    const all = narrowTo(days, device, catIndex, deviceMap)
    const out = periods.map((p): PeriodSum => {
      const tracked = all.filter((d) => d.key >= p.start && d.key <= p.last && d.stats.totalS > 0)
      const whole = tracked.length ? periodOf(tracked, p.start, catIndex, deviceMap) : undefined
      const total = whole?.stats.totalS ?? 0
      const label = kind === 'week' ? (p.last === today ? 'Last 7 days' : range(p.start, p.last)) : monthLabel(p.start, today)
      return {
        key: p.key, label, value: total ? `${fmtDuration(total / tracked.length)} a day` : null,
        note: total ? `${fmtDuration(total)} ${totalWord(kind, p.start, p.last, today)}` : undefined, stars: whole?.score ? whole.score.stars : null, slices: slicesOf(whole, catIndex, scope), totalS: total,
      }
    })
    // Nothing before the first period with anything in it.
    let keep = out.length
    while (keep > 1 && out[keep - 1].value == null) keep--
    return out.slice(0, keep)
  }, [periods, days, device, catIndex, deviceMap, scope, kind, today])
  return { rows, loading: loading && !days.length }
}

/**
 * The calendar weeks (Monday to Sunday) of [first, last], cut to it, newest first. A row's value is
 * its time a day and its note the total, or the other way round when [total] (the hero shows totals).
 * Its key is the week's last day, which is what a week opens on.
 */
export function useWeekRows(first: string, last: string, today: string, device: string, byWorth = false, total = false): { rows: PeriodSum[]; loading: boolean } {
  const { catIndex, deviceMap, scope } = useLens()
  const endKey = last > today ? today : last
  const { days, loading } = useActivity(first, addKey(endKey, 1))
  const rows = useMemo(() => {
    const all = narrowTo(days, device, catIndex, deviceMap)
    const out: PeriodSum[] = []
    for (let a = first; a <= endKey;) {
      let b = a
      while (b < endKey && parseIso(b).getDay() !== 0) b = addKey(b, 1)
      const tracked = all.filter((d) => d.key >= a && d.key <= b && d.stats.totalS > 0)
      const whole = tracked.length ? periodOf(tracked, a, catIndex, deviceMap) : undefined
      const sum = whole?.stats.totalS ?? 0
      const avg = sum ? `${fmtDuration(sum / tracked.length)} a day` : null
      const all_ = sum ? `${fmtDuration(sum)} ${totalWord('calweek', a, b, today)}` : null
      out.push({
        key: b, label: a === b ? parseIso(a).toLocaleDateString([], DAY_FMT) : range(a, b), value: total ? all_ : avg, note: tracked.length > 1 ? (total ? avg : all_) ?? undefined : undefined,
        stars: whole?.score ? whole.score.stars : null, slices: slicesOf(whole, catIndex, scope, byWorth), totalS: sum,
      })
      a = addKey(b, 1)
    }
    return out.reverse()
  }, [days, first, endKey, device, catIndex, deviceMap, scope, byWorth, total])
  return { rows, loading: loading && !days.length }
}
