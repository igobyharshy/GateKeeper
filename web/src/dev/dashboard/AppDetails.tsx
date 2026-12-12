// F-009: ways to show one app on phones, tried in the real dashboard (/dev/app/1…4): a full-height
// sheet that opens from the row you tapped, Back closes it, one scrolling page, no tabs across the
// top. 1–3 are the first round; 4 is the owner's design (AppYours, at the end).
import { useContext, useMemo, useRef, useEffect, useState, type ReactNode } from 'react'
import { useLens } from '../../lens'
import { parseIso } from '../../data'
import { fmtDuration, pathOf, ratingOf, UNCATEGORIZED, bandOf, type Item } from '../../../../shared/stats'
import { Timeline } from '../../activity/Timeline'
import { ItemInside, WorthPicker } from '../../activity/Where'
import { totalWord } from '../../activity/PeriodList'
import { AppActionsSlot, DashPeriod, type AppDetailProps } from '../../activity/variants'
import { deviceIcon, shortDevice } from '../../report/parts'
import { AppMark } from '../../ui/AppMark'
import { Icon } from '../../ui/Icon'
import { Btn, Dialog, Field, Meter, Seg, cx } from '../../ui/kit'
import type { Category } from '../../../../shared/model'
import type { Rule } from '../../../../shared/rules'
import { clockOf, useAppData, type AppData } from './appData'

const time = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
const dateOf = (k: string) => parseIso(k).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })

function Sheet({ it, onClose, children }: { it: Item; onClose: () => void; children: ReactNode }) {
  return (
    <Dialog full close className="sheet-detail ad" onClose={onClose}
      title={<span className="row gap-12"><AppMark label={it.label} domain={it.domain} app={it.app} web={it.source === 'web'} size={32} /><span className="ellipsis">{it.label}</span></span>}>
      {children}
    </Dialog>
  )
}

/** 1 · Its category and how that's rated; tapping rates it right here (saved at once). */
function CatPill({ it }: { it: Item }) {
  const { readOnly, catIndex, scope } = useLens()
  const actions = useContext(AppActionsSlot)
  const [open, setOpen] = useState(false)
  const sorted = it.categoryId !== UNCATEGORIZED
  const band = bandOf(it.rating)
  const path = sorted ? pathOf(it.categoryId, catIndex) : []
  const name = sorted && scope.categories ? path.map((c) => c.name).join(' › ') : null
  const inner = sorted ? <><span className="cat-dot" style={{ background: band.color }} />{name && <span className="ellipsis">{name}</span>}<span className="ad-worth">{band.name}</span></> : <>Not sorted</>
  if (readOnly || !sorted || !actions) return <span className={cx('cat-pill ad-pill', !sorted && 'unsorted')}>{inner}</span>
  return (
    <div className="col gap-12">
      <button type="button" className="cat-pill ad-pill state" aria-expanded={open} onClick={() => setOpen(!open)}
        aria-label={`${name ? `${name}, rated` : 'Rated'} ${band.name}. Change the rating`}>
        {inner}<Icon name={open ? 'chevUp' : 'chevDown'} size={18} />
      </button>
      {open && <WorthPicker value={it.rating} onChange={(v) => { actions.rate(it.categoryId, v); setOpen(false) }} />}
    </div>
  )
}

function usePeriodPhrase(): string {
  const per = useContext(DashPeriod)!
  if (per.span !== 'day') return totalWord(per.span, per.start, per.last, per.today)
  return per.start === per.today ? 'today' : `on ${dateOf(per.start)}`
}

/** 2 · How much, against its own usual, and how it was used: sessions, their length, first and last. */
function Numbers({ it, a, dense }: { it: Item; a: AppData; dense?: boolean }) {
  const per = useContext(DashPeriod)!
  const phrase = usePeriodPhrase()
  const n = a.sessions.length
  const lengths = a.sessions.map((x) => (x.e - x.s) / 1000)
  const avg = n ? lengths.reduce((x, y) => x + y, 0) / n : 0
  const longest = n ? Math.max(...lengths) : 0
  const diff = a.usual ? it.seconds - a.usual.s : 0
  const usual = a.usual ? (Math.abs(diff) < 300 ? `About a usual ${a.usual.weekday}` : `${fmtDuration(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'} than a usual ${a.usual.weekday}`) : null
  const facts: [string, string][] = [
    ['Sessions', String(n)],
    ['Average', n ? fmtDuration(avg) : '–'],
    ['Longest', n ? fmtDuration(longest) : '–'],
    per.span === 'day' ? ['First – last', n ? `${time(a.sessions[0].s)} – ${time(Math.max(...a.sessions.map((x) => x.e)))}` : '–'] : ['Days used', String(a.period.filter((d) => d.stats.items.some((x) => x.key === it.key)).length)],
  ]
  return (
    <div className={cx('ad-numbers', dense && 'dense')}>
      <div className="ad-total">
        <span className="ad-big t-num">{fmtDuration(it.seconds)}</span>
        <span className="ad-sub">{phrase}</span>
      </div>
      <span className="ad-usual">{usual}</span>
      <dl className="ad-facts">
        {facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd className="t-num">{v}</dd></div>)}
      </dl>
    </div>
  )
}

/** 3 · This app on the day's timeline: the dashboard's own, with only this app on it. */
function AppTimeline({ a }: { a: AppData }) {
  const { catIndex, deviceMap } = useLens()
  const per = useContext(DashPeriod)!
  if (!a.day || !a.dayAct) return null
  return (
    <div className="ad-timeline">
      <Timeline act={a.dayAct} items={a.day.stats.items} idx={catIndex} devices={deviceMap} dayStartMs={a.dayStartMs} isToday={per.start === per.today}
        colorBy="apps" selected={null} onSelect={() => {}} />
    </div>
  )
}

/** 4 · One bar a day. Seven: tap a bar to open that day. Thirty are too thin to tap one by one: tap to pick, then open it. */
function DayBars({ a, n }: { a: AppData; n: 7 | 30 }) {
  const per = useContext(DashPeriod)!
  const xs = a.history.slice(-n)
  const max = Math.max(60, ...xs.map((x) => x.s))
  const [sel, setSel] = useState(xs.length - 1)
  const bar = (x: (typeof xs)[number]) => <i className={cx(!x.tracked && 'none')} style={{ height: `${x.tracked ? Math.max(2, (x.s / max) * 100) : 0}%` }} />
  if (n === 7) return (
    <div className="ad-bars seven" role="group" aria-label="The last 7 days">
      {xs.map((x) => (
        <button key={x.key} type="button" className={cx('ad-bar state', x.key === per.start && per.span === 'day' && 'on')} onClick={() => per.goDay(x.key)}
          aria-label={`${dateOf(x.key)}: ${x.tracked ? fmtDuration(x.s) : 'nothing tracked'}. Open that day`}>
          <span className="ad-bar-track">{bar(x)}</span>
          <span className="ad-bar-label">{parseIso(x.key).toLocaleDateString([], { weekday: 'narrow' })}</span>
        </button>
      ))}
    </div>
  )
  const cur = xs[Math.min(sel, xs.length - 1)]
  const pickAt = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    setSel(Math.max(0, Math.min(xs.length - 1, Math.floor(((e.clientX - r.left) / r.width) * xs.length))))
  }
  return (
    <div className="col gap-8">
      <div className="ad-bars thirty" role="radiogroup" aria-label="The last 30 days"
        onPointerDown={(e) => { pickAt(e); e.currentTarget.setPointerCapture?.(e.pointerId) }} onPointerMove={(e) => e.buttons && pickAt(e)}>
        {xs.map((x, i) => (
          <button key={x.key} type="button" role="radio" aria-checked={i === sel} className={cx('ad-bar state', i === sel && 'on')} onClick={() => setSel(i)}
            tabIndex={i === sel ? 0 : -1} onKeyDown={(e) => {
              if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
              e.preventDefault()
              const next = Math.max(0, Math.min(xs.length - 1, i + (e.key === 'ArrowLeft' ? -1 : 1)))
              setSel(next)
              ;(e.currentTarget.parentElement?.children[next] as HTMLElement | undefined)?.focus()
            }}
            aria-label={`${dateOf(x.key)}: ${x.tracked ? fmtDuration(x.s) : 'nothing tracked'}`}>
            <span className="ad-bar-track">{bar(x)}</span>
          </button>
        ))}
      </div>
      <div className="ad-bars-pick">
        <span className="t-num">{dateOf(cur.key)} · {cur.tracked ? fmtDuration(cur.s) : 'nothing tracked'}</span>
        <Btn kind="text" trail="chevRight" onClick={() => per.goDay(cur.key)}>Open</Btn>
      </div>
    </div>
  )
}

/** 5 · When you usually use it: minutes an hour over the last 30 days, and its busiest three hours. */
function Pattern({ a }: { a: AppData }) {
  const max = Math.max(1, ...a.pattern)
  const line = a.busiest == null ? 'Too little in the last 30 days to see a pattern' : `Mostly ${clockOf(a.busiest, a.dsm)} – ${clockOf(a.busiest + 3, a.dsm)}`
  return (
    <div className="ad-pattern">
      <span className="ad-pattern-line">{line}</span>
      <div className="ad-hours" role="img" aria-label={`${line}. Minutes an hour on an average day of the last 30.`}>
        {a.pattern.map((m, h) => <i key={h} className={cx(a.busiest != null && h >= a.busiest && h < a.busiest + 3 && 'on')} style={{ height: `${Math.max(m > 0 ? 3 : 0, (m / max) * 100)}%` }} />)}
      </div>
      <div className="ad-hours-axis" aria-hidden>{[0, 6, 12, 18].map((h) => <span key={h}>{clockOf(h, a.dsm)}</span>)}</div>
    </div>
  )
}

/** 7 · On which devices. */
function Devices({ a }: { a: AppData }) {
  const { deviceMap } = useLens()
  if (a.byMachine.length < 2) return null
  const max = a.byMachine[0][1] || 1
  return (
    <div className="ad-devs">
      {a.byMachine.map(([id, s]) => (
        <div key={id} className="ad-dev">
          <Icon name={deviceIcon(deviceMap.get(id)?.kind)} size={20} />
          <span className="ad-dev-name">{shortDevice(deviceMap.get(id))}</span>
          <span className="t-num ad-dev-time">{fmtDuration(s)}</span>
          <span className="ad-dev-bar" aria-hidden><b style={{ width: `${(s / max) * 100}%` }} /></span>
        </div>
      ))}
    </div>
  )
}

/** 8 · Its limit, if a profile sets one (tap: that profile), or a way to add one; and its blocks. */
function Limit({ it, a }: { it: Item; a: AppData }) {
  const { readOnly } = useLens()
  const actions = useContext(AppActionsSlot)
  if (readOnly || !actions) return a.blocks ? <p className="ad-blocks">Blocked {a.blocks} {a.blocks === 1 ? 'time' : 'times'} in the last 7 days</p> : null
  const l = a.limit
  const maxS = (l?.set.config.allowanceMinutes ?? 0) * 60
  return (
    <div className="ad-limit">
      {l ? (
        <button type="button" className="ad-limit-row state" onClick={() => actions.openProfile(l.set.id)} aria-label={`Limit ${fmtDuration(maxS)} a day, from ${l.set.name}. ${l.usedS >= maxS ? 'Used up' : `${fmtDuration(maxS - l.usedS)} left`}. Open ${l.set.name}`}>
          <Meter value={l.usedS} max={maxS} label={`Limit ${fmtDuration(maxS)} a day`} valueText={l.usedS >= maxS ? 'Used up' : `${fmtDuration(maxS - l.usedS)} left`} sub={`From ${l.set.name}`} />
          <Icon name="chevRight" />
        </button>
      ) : (
        <button type="button" className="ad-limit-row add state" onClick={() => actions.openProfile(null)}>
          <Icon name="timer" /><span className="grow">Add a limit for {it.label}</span><Icon name="chevRight" />
        </button>
      )}
      {a.blocks > 0 && <p className="ad-blocks">Blocked {a.blocks} {a.blocks === 1 ? 'time' : 'times'} in the last 7 days</p>}
      {/* Later (not built): a "Show a timer over this app" switch sits here, under the limit. */}
    </div>
  )
}

/** 6 · Only when there's something inside it to list (titles or pages), and the lens shares titles. */
function useHasInside(it: Item): boolean {
  const { scope } = useLens()
  return scope.titles && (!!it.pages?.length || [...it.titles.keys()].some((t) => t && t !== it.label))
}

function Section({ title, children, card }: { title: string; children: ReactNode; card?: boolean }) {
  return <section className={cx('ad-sec', card && 'card')}><h3 className="ad-h">{title}</h3>{children}</section>
}

function Loading() { return <div className="skeleton ad-skel" /> }

/** 1 · One calm page: everything in order, small headers, no cards inside the sheet. */
export function AppLongPage({ it, onClose }: AppDetailProps) {
  const a = useAppData(it)
  const inside = useHasInside(it)
  return (
    <Sheet it={it} onClose={onClose}>
      <CatPill it={it} />
      {a.loading ? <Loading /> : <>
        <Numbers it={it} a={a} />
        {a.day && <Section title="Timeline"><AppTimeline a={a} /></Section>}
        <Section title="Last 7 days"><DayBars a={a} n={7} /></Section>
        <Section title="Last 30 days"><DayBars a={a} n={30} /></Section>
        <Section title="When you use it"><Pattern a={a} /></Section>
        {inside && <Section title="Inside"><ItemInside it={it} /></Section>}
        {a.byMachine.length > 1 && <Section title="Devices"><Devices a={a} /></Section>}
        <Section title="Limit"><Limit it={it} a={a} /></Section>
      </>}
    </Sheet>
  )
}

type View = 'day' | 'week' | 'month' | 'pattern'
/** 2 · A compact top and one switch: Today · 7 days · 30 days · Pattern swap one chart of fixed height. */
export function AppSwitch({ it, onClose }: AppDetailProps) {
  const a = useAppData(it)
  const per = useContext(DashPeriod)!
  const inside = useHasInside(it)
  const [view, setView] = useState<View>(per.span === 'day' ? 'day' : 'week')
  const dayLabel = per.start === per.today ? 'Today' : 'That day'
  const items: { value: View; label: string }[] = [...(per.span === 'day' ? [{ value: 'day' as const, label: dayLabel }] : []), { value: 'week', label: '7 days' }, { value: 'month', label: '30 days' }, { value: 'pattern', label: 'Pattern' }]
  return (
    <Sheet it={it} onClose={onClose}>
      <CatPill it={it} />
      {a.loading ? <Loading /> : <>
        <Numbers it={it} a={a} dense />
        <Seg<View> full value={view} onChange={setView} items={items} />
        <div className="ad-chart">
          {view === 'day' ? <AppTimeline a={a} /> : view === 'week' ? <DayBars a={a} n={7} /> : view === 'month' ? <DayBars a={a} n={30} /> : <Pattern a={a} />}
        </div>
        <Section title="Limit"><Limit it={it} a={a} /></Section>
        {inside && <Section title="Inside"><ItemInside it={it} /></Section>}
        {a.byMachine.length > 1 && <Section title="Devices"><Devices a={a} /></Section>}
      </>}
    </Sheet>
  )
}

/** 3 · Cards, limit and pattern first: what you can do about it and when it happens, then the numbers. */
export function AppCards({ it, onClose }: AppDetailProps) {
  const a = useAppData(it)
  const inside = useHasInside(it)
  const [n, setN] = useState<7 | 30>(7)
  return (
    <Sheet it={it} onClose={onClose}>
      <CatPill it={it} />
      {a.loading ? <Loading /> : <>
        <Section card title="Limit"><Limit it={it} a={a} /></Section>
        <Section card title="When you use it"><Pattern a={a} /></Section>
        <Section card title={a.day ? 'This day' : 'This period'}><Numbers it={it} a={a} dense />{a.day && <AppTimeline a={a} />}</Section>
        <Section card title="Day by day">
          <Seg<'7' | '30'> full value={String(n) as '7' | '30'} onChange={(v) => setN(v === '7' ? 7 : 30)} items={[{ value: '7', label: '7 days' }, { value: '30', label: '30 days' }]} />
          <DayBars a={a} n={n} />
        </Section>
        {inside && <Section card title="Inside"><ItemInside it={it} /></Section>}
        {a.byMachine.length > 1 && <Section card title="Devices"><Devices a={a} /></Section>}
      </>}
    </Sheet>
  )
}


// ---------- 4 · The owner's design ----------

type Step = 'app' | 'category' | 'new'

/** What puts this line in a category: its site, or its app (by name, and by its id when that differs). */
function rulesFor(it: Item): Rule[] {
  return it.source === 'web' && it.domain
    ? [{ field: 'domain', op: 'equals', value: it.domain }]
    : [{ field: 'app', op: 'equals', value: it.label }, ...(it.app.toLowerCase() !== it.label.toLowerCase() ? [{ field: 'app' as const, op: 'equals' as const, value: it.app }] : [])]
}

/** The category chip: tap to change it (the sheet turns into the list of categories). Not sorted too. */
function CatChip({ it, onOpen }: { it: Item; onOpen?: () => void }) {
  const { catIndex, scope } = useLens()
  const sorted = it.categoryId !== UNCATEGORIZED
  const band = bandOf(it.rating)
  const name = sorted && scope.categories ? pathOf(it.categoryId, catIndex).map((c) => c.name).join(' › ') : null
  const inner = sorted
    ? <><span className="cat-dot" style={{ background: band.color }} />{name && <span className="ellipsis">{name}</span>}<span className="ad-worth">{band.name}</span></>
    : <><span className="cat-dot none" />Not sorted</>
  if (!onOpen) return <span className={cx('cat-pill ad-pill', !sorted && 'unsorted')}>{inner}</span>
  return (
    <button type="button" className={cx('cat-pill ad-pill state', !sorted && 'unsorted')} onClick={onOpen}
      aria-label={sorted ? `Category: ${name ?? 'sorted'}, rated ${band.name}. Change` : 'Not sorted. Pick a category'}>
      {inner}<Icon name="chevRight" size={18} />
    </button>
  )
}

/** Today's total, and what a usual same weekday looked like by this time. */
function Headline({ it, a }: { it: Item; a: AppData }) {
  const per = useContext(DashPeriod)!
  const phrase = usePeriodPhrase()
  const usual = a.usual ? `Most ${a.usual.weekday}s: ${fmtDuration(a.usual.s)}${per.start === per.today ? ' by this time' : ''}` : ''
  return (
    <div className="ad-numbers">
      <div className="ad-total"><span className="ad-big t-num">{fmtDuration(it.seconds)}</span><span className="ad-sub">{phrase}</span></div>
      {per.span === 'day' && <span className="ad-usual">{usual}</span>}
    </div>
  )
}

/** Three filled tiles: an average session, the longest, and when you mostly use it. */
function Tiles({ a }: { a: AppData }) {
  const lengths = a.sessions.map((x) => (x.e - x.s) / 1000)
  const n = lengths.length
  const tiles: [string, string][] = [
    ['Average session', n ? fmtDuration(lengths.reduce((x, y) => x + y, 0) / n) : '–'],
    ['Longest session', n ? fmtDuration(Math.max(...lengths)) : '–'],
    ['Peak hours', a.busiest == null ? '–' : `${clockOf(a.busiest, a.dsm)} – ${clockOf(a.busiest + 3, a.dsm)}`],
  ]
  return <dl className="ad4-tiles">{tiles.map(([k, v]) => <div key={k} className="ad4-tile"><dt>{k}</dt><dd className="t-num">{v}</dd></div>)}</dl>
}

/** One bar a day; tapping one opens a small card over the chart with that day (Open goes to it). Thirty: drag to pick. */
function BarsPop({ a, n }: { a: AppData; n: 7 | 30 }) {
  const per = useContext(DashPeriod)!
  const xs = a.history.slice(-n)
  const max = Math.max(60, ...xs.map((x) => x.s))
  const [sel, setSel] = useState<number | null>(null)
  const wrap = useRef<HTMLDivElement>(null)
  const bars = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (sel == null) return
    const off = (e: PointerEvent) => { if (!wrap.current?.contains(e.target as Node)) setSel(null) }
    document.addEventListener('pointerdown', off)
    return () => document.removeEventListener('pointerdown', off)
  }, [sel])
  const pickAt = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    setSel(Math.max(0, Math.min(xs.length - 1, Math.floor(((e.clientX - r.left) / r.width) * xs.length))))
  }
  const cur = sel == null ? null : xs[sel]
  // The card sits over the picked bar, kept inside the chart.
  let left = 0
  if (sel != null && wrap.current && bars.current) {
    const b = bars.current.children[sel] as HTMLElement | undefined
    const W = wrap.current.clientWidth
    const x = b ? b.getBoundingClientRect().left + b.offsetWidth / 2 - wrap.current.getBoundingClientRect().left : W / 2
    left = Math.max(POP_W / 2, Math.min(W - POP_W / 2, x))
  }
  return (
    <div ref={wrap} className="ad4-bars">
      <div ref={bars} className={cx('ad-bars', n === 7 ? 'seven' : 'thirty')} role="group" aria-label={`The last ${n} days`}
        {...(n === 30 ? { onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => { pickAt(e); e.currentTarget.setPointerCapture?.(e.pointerId) }, onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => e.buttons && pickAt(e) } : {})}>
        {xs.map((x, i) => (
          <button key={x.key} type="button" className={cx('ad-bar state', i === sel && 'on', x.key === per.start && per.span === 'day' && 'cur')}
            aria-expanded={i === sel} onClick={() => setSel(n === 7 && i === sel ? null : i)}
            aria-label={`${dateOf(x.key)}: ${x.tracked ? fmtDuration(x.s) : 'nothing tracked'}`}>
            <span className="ad-bar-track"><i className={cx(!x.tracked && 'none')} style={{ height: `${x.tracked ? Math.max(2, (x.s / max) * 100) : 0}%` }} /></span>
            {n === 7 && <span className="ad-bar-label">{parseIso(x.key).toLocaleDateString([], { weekday: 'narrow' })}</span>}
          </button>
        ))}
      </div>
      {cur && (
        <div className="ad4-pop" style={{ left, width: POP_W }} role="group" aria-label={dateOf(cur.key)}>
          <span className="col grow">
            <span className="ad4-pop-date">{dateOf(cur.key)}</span>
            <span className="ad4-pop-time t-num">{cur.tracked ? fmtDuration(cur.s) : 'Nothing tracked'}{cur.sessions ? ` · ${cur.sessions} ${cur.sessions === 1 ? 'session' : 'sessions'}` : ''}</span>
          </span>
          <Btn kind="text" onClick={() => per.goDay(cur.key)}>Open</Btn>
        </div>
      )}
    </div>
  )
}
const POP_W = 224

/** The category step: how its category is rated, then every category to move it to, Not sorted, or a new one. */
function CategoryStep({ it, onDone, onNew }: { it: Item; onDone: () => void; onNew: () => void }) {
  const { catIndex } = useLens()
  const actions = useContext(AppActionsSlot)!
  const flat = useMemo(() => {
    const out: { c: Category; depth: number }[] = []
    const walk = (p: string | null, depth: number) => (catIndex.children.get(p) ?? []).forEach((c) => { out.push({ c, depth }); walk(c.id, depth + 1) })
    walk(null, 0)
    return out
  }, [catIndex])
  const sorted = it.categoryId !== UNCATEGORIZED
  const cur = sorted ? catIndex.byId.get(it.categoryId) : undefined
  const move = (to: string | null) => { if (to !== (sorted ? it.categoryId : null)) actions.move?.(it.label, rulesFor(it), to); onDone() }
  return (
    <>
      {cur && (
        <section className="ad-sec">
          <h3 className="ad-h">How {cur.name} is rated</h3>
          <WorthPicker value={it.rating} onChange={(v) => actions.rate(cur.id, v)} />
        </section>
      )}
      <section className="ad-sec">
        <h3 className="ad-h">Category</h3>
        <div className="pick-list" role="radiogroup" aria-label={`Category for ${it.label}`}>
          {flat.map(({ c, depth }) => {
            const band = bandOf(ratingOf(c.id, catIndex))
            const sel = c.id === it.categoryId
            return (
              <button key={c.id} type="button" role="radio" aria-checked={sel} className={cx('pick-row state', sel && 'sel')} onClick={() => move(c.id)}
                style={depth ? { paddingLeft: `calc(var(--gutter) + ${depth * 24}px)` } : undefined}>
                <span className="cat-dot" style={{ background: band.color }} />
                <span className="pick-text"><span className="pick-name">{c.name}</span></span>
                <span className="pick-time">{band.name}</span>
                <span className="pick-check" aria-hidden>{sel && <Icon name="check" />}</span>
              </button>
            )
          })}
          <button type="button" role="radio" aria-checked={!sorted} className={cx('pick-row state', !sorted && 'sel')} onClick={() => move(null)}>
            <span className="cat-dot none" />
            <span className="pick-text"><span className="pick-name">Not sorted</span></span>
            <span className="pick-check" aria-hidden>{!sorted && <Icon name="check" />}</span>
          </button>
          <button type="button" className="pick-row state" onClick={onNew}>
            <Icon name="add" />
            <span className="pick-text"><span className="pick-name">New category</span></span>
            <Icon name="chevRight" />
          </button>
        </div>
      </section>
    </>
  )
}

/** A new category: its name, then its rating; picking the rating makes it and puts this app in it. */
function NewCategoryStep({ it, onDone }: { it: Item; onDone: () => void }) {
  const actions = useContext(AppActionsSlot)!
  const [name, setName] = useState('')
  return (
    <div className="col gap-16 ad4-new">
      <Field label="Name" value={name} onChange={setName} placeholder={it.label} autoFocus />
      <section className="ad-sec">
        <h3 className="ad-h">Rating</h3>
        <WorthPicker value={null} onChange={(v) => { actions.move?.(it.label, rulesFor(it), { name: name.trim() || it.label, rating: v }); onDone() }} />
      </section>
    </div>
  )
}

/**
 * 4 · The owner's design: the close button above the sheet; the category chip turns the sheet into
 * its categories (Back returns); the total and filled tiles; the limit; one chart card (Today with
 * the timeline, no zoom · 7 days · 30 days, a tapped bar shows its day · Pattern); then what's inside.
 */
export function AppYours({ it, onClose }: AppDetailProps) {
  const a = useAppData(it)
  const per = useContext(DashPeriod)!
  const { readOnly } = useLens()
  const actions = useContext(AppActionsSlot)
  const inside = useHasInside(it)
  const [step, setStep] = useState<Step>('app')
  const [view, setView] = useState<View>(per.span === 'day' ? 'day' : 'week')
  const dayLabel = per.start === per.today ? 'Today' : 'That day'
  const views: { value: View; label: string }[] = [...(per.span === 'day' ? [{ value: 'day' as const, label: dayLabel }] : []), { value: 'week', label: '7 days' }, { value: 'month', label: '30 days' }, { value: 'pattern', label: 'Pattern' }]
  const canEdit = !readOnly && !!actions?.move
  const title = step === 'app'
    ? <span className="row gap-12"><AppMark label={it.label} domain={it.domain} app={it.app} web={it.source === 'web'} size={32} /><span className="ellipsis">{it.label}</span></span>
    : step === 'category' ? 'Category' : 'New category'
  return (
    <Dialog full closeAbove className="sheet-detail ad ad4" onClose={onClose} title={title} view={step}
      onBack={step === 'app' ? undefined : () => setStep(step === 'new' ? 'category' : 'app')}>
      {step === 'category' ? <CategoryStep it={it} onDone={() => setStep('app')} onNew={() => setStep('new')} />
        : step === 'new' ? <NewCategoryStep it={it} onDone={() => setStep('app')} />
        : <>
          <CatChip it={it} onOpen={canEdit ? () => setStep('category') : undefined} />
          {a.loading ? <Loading /> : <>
            <Headline it={it} a={a} />
            <Tiles a={a} />
            {!readOnly && actions && <div className="ad-sec card ad4-limit"><Limit it={it} a={a} /></div>}
            <section className="ad-sec card">
              <Seg<View> full value={view} onChange={setView} items={views} />
              <div className="ad-chart ad4-chart">
                {view === 'day' ? <AppTimeline a={a} /> : view === 'week' ? <BarsPop key="7" a={a} n={7} /> : view === 'month' ? <BarsPop key="30" a={a} n={30} /> : <Pattern a={a} />}
              </div>
            </section>
            {inside && <Section card title="Inside"><ItemInside it={it} /></Section>}
            {a.byMachine.length > 1 && <Section card title="Devices"><Devices a={a} /></Section>}
          </>}
        </>}
    </Dialog>
  )
}

export const APP_DETAILS = [AppLongPage, AppSwitch, AppCards, AppYours]
