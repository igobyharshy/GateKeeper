// F-009: the parts of an app's own page, shared by the three variations (AppVariations.tsx).
// Everything is derived client-side from loaded days (activity/appFacts.ts). Dev pages only for now.
import { useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { addKey, parseIso, todayKey, useActivity } from '../../data'
import { bandOf, fmtDuration, pathOf, UNCATEGORIZED, type Item } from '../../../../shared/stats'
import { lensPath, useLens } from '../../lens'
import { appFacts, hourRange, onlyApp, vsUsual, type AppFacts } from '../../activity/appFacts'
import { Timeline } from '../../activity/Timeline'
import { InsideApp, type DetailProps } from '../../activity/Where'
import { STEPS } from '../../activity/worth'
import { deviceIcon, shortDevice } from '../../report/parts'
import { AppMark } from '../../ui/AppMark'
import { Icon } from '../../ui/Icon'
import { Dialog, cx } from '../../ui/kit'
import { LIMITS, blocks } from './fake'

/** The loaded days and the facts for one app (the 35 days ending on the day shown). */
export function useApp(p: DetailProps) {
  const lens = useLens()
  const today = todayKey(lens.dsm)
  const key = p.periodStart && p.period === 'day' ? p.periodStart : today
  const { days, loading } = useActivity(addKey(key, -34), addKey(key, 1))
  const facts = useMemo(() => (days.length ? appFacts(p.it.key, key, days, lens.catIndex, lens.deviceMap) : null), [days, p.it.key, key, lens.catIndex, lens.deviceMap])
  const day = days.find((d) => d.key === key)
  return { key, today, facts, day, loading }
}

/** The sheet itself: full height, the app's icon and name as its title; Back closes it. */
export function AppSheet({ p, children, className }: { p: DetailProps; children: ReactNode; className?: string }) {
  return (
    <Dialog full close className={cx('sheet-detail ad', className)} onClose={p.onClose}
      title={<span className="row gap-12"><AppMark label={p.it.label} domain={p.it.domain} app={p.it.app} web={p.it.source === 'web'} size={32} /><span className="ellipsis">{p.it.label}</span></span>}>
      {children}
    </Dialog>
  )
}

/** 1 · The category and how it's worth; a tap rates it right here (the steps open under it). */
export function WorthPill({ it, readOnly }: { it: Item; readOnly?: boolean }) {
  const { catIndex } = useLens()
  const [open, setOpen] = useState(false)
  // Dev pages: a rating stays on the page (the real one saves the category's rating).
  const [rating, setRating] = useState(it.rating)
  const rated = it.categoryId !== UNCATEGORIZED
  const path = rated ? pathOf(it.categoryId, catIndex) : []
  const band = bandOf(rating)
  const label = rated ? <><span className="cat-dot" style={{ background: band.color }} />{path.map((c) => c.name).join(' › ')}<span className="c-muted">· {band.name}</span></> : <><Icon name="add" size={16} />Add to a category</>
  return (
    <div className="ad-worth">
      {readOnly ? <span className={cx('cat-pill', !rated && 'unsorted')}>{label}</span> : (
        <button type="button" className={cx('cat-pill state', !rated && 'unsorted')} aria-expanded={open} onClick={() => setOpen(!open)}>{label}<Icon name={open ? 'chevUp' : 'chevDown'} size={18} /></button>
      )}
      {open && (
        <div className="worth-steps ad-steps" role="radiogroup" aria-label="How is this time worth?">
          {STEPS.map((s) => (
            <button key={s.value} type="button" role="radio" aria-checked={rating === s.value} className={cx('state', rating === s.value && 'on')} onClick={() => { setRating(s.value); setOpen(false) }}>
              <span className="cat-dot" style={{ background: s.band.color }} />{s.band.name}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** 2 · The time, against your own usual, then sessions, their average and longest, first and last use. */
export function Numbers({ f, compact }: { f: AppFacts; compact?: boolean }) {
  const clock = (ms: number | null) => (ms ? new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '—')
  return (
    <div className={cx('ad-numbers', compact && 'compact')}>
      <div className="ad-big">
        <span className="ad-time t-num">{fmtDuration(f.seconds)}</span>
        {f.usual != null && <span className="ad-usual">{vsUsual(f.seconds, f.usual, f.weekday, fmtDuration)}</span>}
      </div>
      <dl className="ad-stats">
        <div><dt>Sessions</dt><dd className="t-num">{f.sessions.length}</dd></div>
        <div><dt>Average</dt><dd className="t-num">{f.sessions.length ? fmtDuration(f.avgS) : '—'}</dd></div>
        <div><dt>Longest</dt><dd className="t-num">{f.sessions.length ? fmtDuration(f.longestS) : '—'}</dd></div>
      </dl>
      {f.first && <p className="ad-span t-num">First used {clock(f.first)} · last {clock(f.last)}</p>}
    </div>
  )
}

/** 3 · The app's own timeline for the day: the dashboard's, with only this app on it. */
export function AppTimeline({ it, dayKey, today }: { it: Item; dayKey: string; today: string }) {
  const { catIndex, deviceMap, dsm } = useLens()
  const { days } = useActivity(dayKey, addKey(dayKey, 1))
  const d = days[0]
  const act = useMemo(() => (d ? onlyApp(d.act, it.key, catIndex) : null), [d, it.key, catIndex])
  if (!act || !act.pieces.length) return <p className="ad-empty">Not used this day.</p>
  return <Timeline act={act} items={[it]} idx={catIndex} devices={deviceMap} dayStartMs={parseIso(dayKey).getTime() + dsm * 60_000} isToday={dayKey === today} colorBy="apps" selected={null} onSelect={() => {}} />
}

/** 4 · One bar a day. Seven days: a bar opens its day. Thirty: a bar is picked, and its day opens from the line under the chart. */
export function DayBars({ f, n, onClose, height = 112 }: { f: AppFacts; n: 7 | 30; onClose: () => void; height?: number }) {
  const lens = useLens()
  const nav = useNavigate()
  const [picked, setPicked] = useState<string | null>(null)
  const list = f.days.slice(-n)
  const max = Math.max(60, ...list.map((d) => d.s))
  const open = (k: string) => { onClose(); nav(lensPath(lens, k === todayKey(lens.dsm) ? '/' : `/day/${k}`)) }
  const label = (k: string) => parseIso(k).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })
  const sel = picked ? list.find((d) => d.key === picked) : null
  return (
    <div className="ad-bars-wrap">
      <div className={cx('ad-bars', n === 30 && 'thin')} style={{ height }}>
        {list.map((d) => (
          <button key={d.key} type="button" className={cx('ad-bar state', d.key === f.days[f.days.length - 1].key && 'cur', picked === d.key && 'on')}
            aria-label={`${label(d.key)}: ${d.s ? fmtDuration(d.s) : 'not used'}`} onClick={() => (n === 7 ? open(d.key) : setPicked(d.key))}>
            <i style={{ height: `${d.s ? Math.max(3, (d.s / max) * 100) : 0}%` }} />
            {n === 7 && <span className="ad-bar-x">{parseIso(d.key).toLocaleDateString([], { weekday: 'narrow' })}</span>}
          </button>
        ))}
      </div>
      {n === 30 && (
        <div className="ad-bars-pick">
          {sel ? <><span className="t-num">{label(sel.key)} · {sel.s ? fmtDuration(sel.s) : 'not used'}</span><button type="button" className="ad-link state" onClick={() => open(sel.key)}>Open day</button></>
            : <span className="c-muted">{fmtDuration(list.reduce((a, d) => a + d.s, 0) / n)} a day on average</span>}
        </div>
      )}
    </div>
  )
}

/** 5 · When you usually use it: minutes per hour of the day over 30 days, its busiest two hours named. */
export function Pattern({ f, height = 88 }: { f: AppFacts; height?: number }) {
  const max = Math.max(60, ...f.hours)
  return (
    <div className="ad-pattern">
      <p className="ad-pattern-line">{f.peak ? <>Mostly <b>{hourRange(f.peak)}</b></> : 'Not used enough to show a pattern yet.'}</p>
      <div className="ad-hours" style={{ height }} aria-hidden>
        {f.hours.map((s, h) => <i key={h} className={cx(f.peak && (h === f.peak[0] || h === (f.peak[0] + 1) % 24) && 'peak')} style={{ height: `${s ? Math.max(3, (s / max) * 100) : 0}%` }} />)}
      </div>
      <div className="ad-hours-x" aria-hidden><span>12 AM</span><span>6 AM</span><span>12 PM</span><span>6 PM</span></div>
      <span className="sr-only">{f.peak ? `Over the last 30 days, mostly used ${hourRange(f.peak)}.` : ''}</span>
    </div>
  )
}

/** 7 · By device, as bars. */
export function ByDevice({ f }: { f: AppFacts }) {
  const { deviceMap, scope } = useLens()
  if (!scope.devices || f.byDevice.length < 2) return null
  const max = f.byDevice[0].s || 1
  return (
    <div className="ad-devs">
      {f.byDevice.map((x) => {
        const d = deviceMap.get(x.id)
        return (
          <div key={x.id} className="hv-dev">
            <Icon name={deviceIcon(d?.kind)} size={18} />
            <span className="hv-dev-name">{shortDevice(d)}</span>
            <span className="hv-dev-bar" aria-hidden><i style={{ width: `${Math.max(2, (x.s / max) * 100)}%` }} /></span>
            <span className="hv-dev-time t-num">{fmtDuration(x.s)}</span>
          </div>
        )
      })}
    </div>
  )
}

/** 8 · The limit, in place: "Limit 1h a day · 42m left" with its bar, or "Add a limit"; blocks this week. */
export function LimitRow({ it, f, readOnly }: { it: Item; f: AppFacts; readOnly?: boolean }) {
  if (readOnly) return null
  const limit = LIMITS[it.key]
  const nBlocked = it.key === 'app:social' ? blocks().length : 0
  const used = f.days[f.days.length - 1].s
  const left = limit ? limit.minutes * 60 - used : 0
  return (
    <div className="ad-limit">
      {/* Dev pages: the real row opens the profile rule that sets the limit (Blocking › profile). */}
      <button type="button" className="ad-limit-row state" onClick={() => {}}>
        <Icon name={limit ? 'hourglass' : 'add'} className="ad-limit-icon" />
        <span className="ad-limit-main">
          <span className="ad-limit-text">{limit ? <>Limit {fmtDuration(limit.minutes * 60)} a day · <span className="t-num">{left > 0 ? `${fmtDuration(left)} left` : 'reached'}</span></> : 'Add a limit'}</span>
          {limit && <span className="ad-limit-sub">{limit.profile}</span>}
          {limit && <span className="choice-bar" aria-hidden><i style={{ width: `${Math.min(100, (used / (limit.minutes * 60)) * 100)}%` }} /></span>}
        </span>
        <Icon name="chevRight" size={20} className="c-muted" />
      </button>
      {nBlocked > 0 && <p className="ad-blocked"><Icon name="block" size={16} />Blocked {nBlocked} times this week</p>}
    </div>
  )
}

/** 6 · Inside the app: its titles and pages (the dashboard's breakdown). */
export function Inside({ it }: { it: Item }) {
  return <InsideApp it={it} limit={6} />
}

/** A section with a quiet heading. */
export function Section({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return <section className={cx('ad-sec', className)}><h3 className="ad-h">{title}</h3>{children}</section>
}
