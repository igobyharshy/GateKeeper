// When you used something inside an app or site: tap an Inside row (a window title, a video, a
// channel, a feed) and this shows it over the sheet's range (That day / 7 days / 30 days / Pattern):
// its full title and where it was, its time in that range, a small timeline with each session on
// it, and the sessions one by one ("Mon 14 Dec · 9:12 PM – 9:48 PM · 36m").
//
// Phones: a step inside the app sheet (Back returns), never a second sheet. Computers: a dialog
// over the dashboard. Nothing new is stored: the dashboard's events already say when everything
// was in front; a session joins moments less than 90 s apart, like the timeline's blocks.
import { useContext, useMemo, useState } from 'react'
import { useLens } from '../lens'
import { addKey, parseIso } from '../data'
import { siteBreakdown, type BNode, type SocialSite } from '../../../shared/breakdown'
import { byDay, hourly, joinSpans, type Session } from '../../../shared/sessions'
import { fmtDuration, type Item } from '../../../shared/stats'
import { useYtGuesses } from '../report/breakdown'
import { Icon } from '../ui/Icon'
import { Dialog, Seg, cx } from '../ui/kit'
import { clockOf, itemOver, type AppData } from './appData'
import { DashPeriod } from './period'

/** Which Inside row: a title, or a node of a site's breakdown (a feed, a channel, or a video in one). */
export type InsideRef =
  | { kind: 'title'; title: string }
  | { kind: 'node'; site: SocialSite; where: 'pages' | 'groups' | 'unknown'; key: string; child?: string }

export interface InsideOpen {
  ref: InsideRef
  /** The row's own words, in full. */
  label: string
  /** Where it was: the channel, the community, the site. */
  sub?: string
  href?: string
}

export type WhenView = 'day' | 'week' | 'month' | 'pattern'

const DAY = 86_400_000
const dateOf = (k: string) => parseIso(k).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })
const timeOf = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

/** Every moment of a node and what's inside it. */
const allSpans = (n: BNode): [number, number][] => [...(n.spans ?? []), ...n.children.flatMap(allSpans)]

function spansOf(it: Item | null, ref: InsideRef, guess: Parameters<typeof siteBreakdown>[2]): [number, number][] {
  if (!it) return []
  if (ref.kind === 'title') return it.spans?.get(ref.title) ?? []
  const b = siteBreakdown(ref.site, it.pages ?? [], guess)
  const list = ref.where === 'pages' ? b.pages : ref.where === 'unknown' ? (b.unknown ? [b.unknown] : []) : b.groups
  const n = list.find((x) => x.key === ref.key)
  if (ref.child == null) return n ? allSpans(n) : []
  // A video keeps its key wherever its channel was found later (a guessed channel moves it out of "unknown").
  const kids = [...b.groups, ...b.pages, ...(b.unknown ? [b.unknown] : [])].flatMap((g) => g.children.filter((c) => c.key === ref.child))
  return kids.flatMap(allSpans)
}

/** The days a view covers, oldest first, ending on [end]. */
export function keysFor(view: WhenView, end: string): string[] {
  const n = view === 'day' ? 1 : view === 'week' ? 7 : 30
  return Array.from({ length: n }, (_, i) => addKey(end, i - n + 1))
}

/** The sessions and the small timeline: the same in the phone's step and the computer's dialog. */
export function InsideWhen({ it, open, a, view: view0, canDay }: { it: Item; open: InsideOpen; a: AppData; view: WhenView
  /** "That day" is offered when the dashboard shows one day. */
  canDay: boolean }) {
  const per = useContext(DashPeriod)!
  const { catIndex, deviceMap, dsm } = useLens()
  const [view, setView] = useState<WhenView>(view0 === 'day' && !canDay ? 'week' : view0)
  const end = a.end
  const keys = useMemo(() => keysFor(view, end), [view, end])
  const ranged = useMemo(() => itemOver(a, it.key, keys, catIndex, deviceMap), [a, it.key, keys, catIndex, deviceMap])
  const guess = useYtGuesses(ranged?.pages, open.ref.kind === 'node' && open.ref.site === 'youtube')
  const spans = spansOf(ranged, open.ref, guess)
  const sessions = joinSpans(spans)
  const totalS = sessions.reduce((x, y) => x + y.ms, 0) / 1000
  const dayStart = (k: string) => parseIso(k).getTime() + dsm * 60_000
  const dayOf = (ms: number) => keys.find((k) => ms >= dayStart(k) && ms < dayStart(k) + DAY) ?? keys[keys.length - 1]
  const views: { value: WhenView; label: string }[] = [
    ...(canDay ? [{ value: 'day' as const, label: per.start === per.today ? 'Today' : 'That day' }] : []),
    { value: 'week', label: '7 days' }, { value: 'month', label: '30 days' }, { value: 'pattern', label: 'Pattern' },
  ]
  const phrase = view === 'day' ? (per.start === per.today ? 'today' : `on ${dateOf(end)}`) : view === 'week' ? 'in the last 7 days' : 'in the last 30 days'
  const loading = a.loading
  return (
    <div className="iw">
      <div className="iw-head">
        <span className="iw-title">{open.label}</span>
        {open.sub && <span className="iw-sub">{open.sub}</span>}
        {open.href && <a className="iw-link" href={open.href} target="_blank" rel="noreferrer"><Icon name="open" size={18} />Open</a>}
      </div>
      <Seg<WhenView> full value={view} onChange={setView} items={views} />
      <div className="iw-total" aria-live="polite">
        <span className="iw-big t-num">{loading ? '–' : fmtDuration(totalS)}</span>
        <span className="iw-phrase">{phrase}{!loading && sessions.length > 0 && ` · ${sessions.length} ${sessions.length === 1 ? 'session' : 'sessions'}`}</span>
      </div>
      <section className="iw-chart" aria-label={view === 'pattern' ? 'When in the day, on average' : 'When, on a timeline'}>
        {view === 'pattern'
          ? <Hours spans={spans} dayStartOf={(ms) => dayStart(dayOf(ms))} dsm={dsm} />
          : <Strips keys={keys} sessions={sessions} dayStart={dayStart} dsm={dsm} dense={view === 'month'} />}
      </section>
      {loading ? <div className="skeleton iw-skel" aria-hidden />
        : sessions.length === 0 ? (
          <p className="iw-empty"><Icon name="clock" size={20} />Not used {phrase}.{view !== 'month' && view !== 'pattern' ? ' Try a longer range.' : ''}</p>
        ) : <SessionList sessions={sessions} dayOf={dayOf} multi={view !== 'day'} />}
    </div>
  )
}

/** One 24-hour strip per day, sessions marked on it; a single day gets the hours under it. */
function Strips({ keys, sessions, dayStart, dsm, dense }: { keys: string[]; sessions: Session[]; dayStart: (k: string) => number; dsm: number; dense: boolean }) {
  const one = keys.length === 1
  return (
    <div className={cx('iw-strips', one && 'one', dense && 'dense')}>
      {keys.map((k, i) => {
        const d0 = dayStart(k)
        const mine = sessions.filter((x) => x.e > d0 && x.s < d0 + DAY)
        const label = one ? '' : dense ? ((keys.length - 1 - i) % 7 === 0 ? String(parseIso(k).getDate()) : '') : parseIso(k).toLocaleDateString([], { weekday: 'short' })
        return (
          <div key={k} className="iw-strip-row">
            {!one && <span className="iw-day" aria-hidden>{label}</span>}
            <span className="iw-track" role="img" aria-label={`${dateOf(k)}: ${mine.length ? mine.map((x) => `${timeOf(x.s)} to ${timeOf(x.e)}`).join(', ') : 'not used'}`}>
              {mine.map((x) => {
                const s = Math.max(x.s, d0), e = Math.min(x.e, d0 + DAY)
                return <i key={x.s} style={{ left: `${((s - d0) / DAY) * 100}%`, width: `${((e - s) / DAY) * 100}%` }} />
              })}
            </span>
          </div>
        )
      })}
      <div className="iw-strip-row axis" aria-hidden>
        {!one && <span className="iw-day" />}
        <span className="iw-axis">{[0, 6, 12, 18].map((h) => <span key={h} style={{ left: `${(h / 24) * 100}%` }}>{clockOf(h, dsm)}</span>)}</span>
      </div>
    </div>
  )
}

/** Minutes in each hour on an average day of the last 30, its busiest three hours stronger. */
function Hours({ spans, dayStartOf, dsm }: { spans: [number, number][]; dayStartOf: (ms: number) => number; dsm: number }) {
  const h = hourly(spans, 30, dayStartOf)
  const max = Math.max(...h)
  let best: number | null = null
  if (h.reduce((x, y) => x + y, 0) * 30 >= 5) {
    let top = -1
    for (let i = 0; i < 22; i++) { const s = h[i] + h[i + 1] + h[i + 2]; if (s > top) { top = s; best = i } }
  }
  const line = best == null ? 'Too little in the last 30 days to see a pattern' : `Mostly ${clockOf(best, dsm)} – ${clockOf(best + 3, dsm)}`
  return (
    <div className="apd-pattern">
      <span className="apd-pattern-line">{line}</span>
      <div className="apd-hours" role="img" aria-label={`${line}. Minutes an hour on an average day of the last 30.`}>
        {h.map((m, i) => <i key={i} className={cx(best != null && i >= best && i < best + 3 && 'on')} style={{ height: `${max > 0 ? Math.max(m > 0 ? 3 : 0, (m / max) * 100) : 0}%` }} />)}
      </div>
      <div className="apd-hours-axis" aria-hidden>{[0, 6, 12, 18].map((x) => <span key={x}>{clockOf(x, dsm)}</span>)}</div>
    </div>
  )
}

const LIMIT = 40

/** The sessions in the order they happened, under their day when the range has more than one. Long
 *  lists show the latest ones, with the earlier ones a tap away above them. */
function SessionList({ sessions, dayOf, multi }: { sessions: Session[]; dayOf: (ms: number) => string; multi: boolean }) {
  const [all, setAll] = useState(false)
  const hidden = all ? 0 : Math.max(0, sessions.length - LIMIT)
  const totals = new Map(byDay(sessions, dayOf).map(([k, l]) => [k, l.reduce((x, y) => x + y.ms, 0) / 1000]))
  return (
    <div className="iw-list">
      {sessions.length > LIMIT && <button type="button" className="wl-more" onClick={() => setAll(!all)}>{all ? 'Only the latest' : `${hidden} earlier`}</button>}
      {byDay(sessions.slice(hidden), dayOf).map(([k, l]) => (
        <div key={k} className="iw-day-group" role="group" aria-label={dateOf(k)}>
          {multi && <span className="iw-day-head">{dateOf(k)}<span className="t-num">{fmtDuration(totals.get(k) ?? 0)}</span></span>}
          <ul>
            {l.map((x) => (
              <li key={x.s} className="iw-row" aria-label={`${dateOf(k)}, ${timeOf(x.s)} to ${timeOf(x.e)}, ${fmtDuration(x.ms / 1000)}`}>
                <span className="iw-when t-num" aria-hidden>{timeOf(x.s)} – {timeOf(x.e)}</span>
                <span className="iw-dur t-num" aria-hidden>{fmtDuration(x.ms / 1000)}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  )
}

/** Computers: the same, in a dialog over the dashboard (Esc or ✕ closes it). */
export function InsideWhenDialog(p: { it: Item; open: InsideOpen; a: AppData; view: WhenView; canDay: boolean; onClose: () => void }) {
  return (
    <Dialog title="Sessions" close width={480} className="iw-dialog" onClose={p.onClose}>
      <InsideWhen it={p.it} open={p.open} a={p.a} view={p.view} canDay={p.canDay} />
    </Dialog>
  )
}
