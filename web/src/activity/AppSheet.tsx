// Phones: an app or site you tap in "Where your time went" opens in this full-height sheet (Back or
// the button above it closes it). The owner's design (F-009, round 2):
//  - its category chip: tap it and the sheet turns into the categories (Back returns); a thing that
//    isn't sorted can be sorted, or put in a new category; how its category is rated, too.
//  - today's total and a usual same weekday by this time; filled tiles: an average session, the
//    longest, its peak hours (last 30 days).
//  - its limit (or the profile that blocks it, or a way to add one).
//  - one chart card: Today (its timeline, no zoom) · 7 days · 30 days (a tapped bar shows that day
//    in a small card; Open goes there) · Pattern.
//  - then what's inside it, its devices, and (Windows apps) whether it counts in the background.
// Everything saves at once. A partner's sheet only reads.
// A session is a run of the app on one device less than 90 s apart, as the timeline joins blocks.
import { useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLens } from '../lens'
import { useStore } from '../store'
import { useStrict } from '../strict'
import { supabase } from '../supabase'
import { parseIso } from '../data'
import { DEFAULT_BLOCK_CONFIG, type BlockSetConfig, type Category } from '../../../shared/model'
import type { Rule } from '../../../shared/rules'
import { fmtDuration, pathOf, UNCATEGORIZED, bandOf, type Item } from '../../../shared/stats'
import { Timeline } from './Timeline'
import { BackgroundChoice } from './apps'
import { ItemInside, appRules } from './Where'
import { totalWord } from './PeriodList'
import { DashPeriod } from './period'
import { InsideWhen, type InsideOpen } from './InsideWhen'
import { clockOf, useAppData, type AppData } from './appData'
import { deviceIcon, shortDevice } from '../report/parts'
import { AppMark } from '../ui/AppMark'
import { Icon } from '../ui/Icon'
import { Btn, Dialog, Meter, Seg, cx } from '../ui/kit'
import '../styles/app-sheet.css'

const dateOf = (k: string) => parseIso(k).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })
const same = (a: Rule, b: Rule) => a.field === b.field && a.op === b.op && a.value.toLowerCase() === b.value.toLowerCase() && !(a.and?.length)
const NEW_COLORS = ['#0b57d0', '#e8710a', '#2e7d32', '#c2185b', '#6750a4', '#00796b', '#c49000', '#c62828', '#495d92', '#7a5a2e']

/** What puts this line in a category: its site, or its app (by name, and by its id when that differs). */
function rulesFor(it: Item): Rule[] {
  return it.source === 'web' && it.domain
    ? [{ field: 'domain', op: 'equals', value: it.domain }]
    : [{ field: 'app', op: 'equals', value: it.label }, ...(it.app.toLowerCase() !== it.label.toLowerCase() ? [{ field: 'app' as const, op: 'equals' as const, value: it.app }] : [])]
}

/** Saving from the sheet: a category's rating, moving this thing between categories, its profile. */
export function useSheetActions() {
  const { categories, catIndex, reload, toast, blockSets, blockSetsChanged } = useStore()
  const { locked } = useStrict()
  const nav = useNavigate()
  const fail = (msg: string) => toast(locked ? 'Strict Mode is locked. Unlock it to change categories.' : msg)
  return {
    rate: async (id: string, rating: number) => {
      const r = await supabase.from('categories').update({ rating }).eq('id', id)
      if (r.error) return fail(r.error.message)
      await reload()
    },
    /** Into a category, or a new one; its rules leave every other category so they don't compete. */
    move: async (it: Item, to: string | { name: string; rating: number }) => {
      const rules = rulesFor(it)
      try {
        let target: string
        if (typeof to === 'object') {
          const row = { name: to.name, rating: to.rating, color: NEW_COLORS[categories.length % NEW_COLORS.length], parent_id: null, rules, position: catIndex.children.get(null)?.length ?? 0 }
          const r = await supabase.from('categories').insert(row).select('id').single()
          if (r.error) throw new Error(r.error.message)
          target = (r.data as { id: string }).id
        } else {
          target = to
          const c = categories.find((x) => x.id === to)!
          const next = [...c.rules, ...rules.filter((r) => !c.rules.some((x) => same(x, r)))]
          if (next.length !== c.rules.length) {
            const r = await supabase.from('categories').update({ rules: next }).eq('id', c.id)
            if (r.error) throw new Error(r.error.message)
          }
        }
        for (const c of categories) {
          if (c.id === target || !c.rules.some((x) => rules.some((r) => same(x, r)))) continue
          const r = await supabase.from('categories').update({ rules: c.rules.filter((x) => !rules.some((r) => same(x, r))) }).eq('id', c.id)
          if (r.error) throw new Error(r.error.message)
        }
        await reload()
        toast(`${it.label} → ${typeof to === 'object' ? to.name : categories.find((x) => x.id === to)?.name}`)
      } catch (e) {
        fail((e as Error).message)
      }
    },
    openProfile: (id: string) => nav(`/blocking/browser/${id}`),
    /** A new profile with just this app or site, opened to set its minutes a day. */
    newProfile: async (rule: Rule, label: string) => {
      const config: BlockSetConfig = { ...DEFAULT_BLOCK_CONFIG, block: [rule], allow: [] }
      const res = await supabase.from('block_sets').insert({ name: label, config, position: blockSets.length }).select('id').single()
      if (res.error) return toast(res.error.message)
      await blockSetsChanged()
      nav(`/blocking/browser/${(res.data as { id: string }).id}`)
    },
  }
}
export type Actions = ReturnType<typeof useSheetActions>

/** The category chip: tap it to change the category (the sheet turns into the list). */
export function CatChip({ it, onOpen }: { it: Item; onOpen?: () => void }) {
  const { catIndex, scope } = useLens()
  const sorted = it.categoryId !== UNCATEGORIZED
  const band = bandOf(it.rating)
  const name = sorted && scope.categories ? pathOf(it.categoryId, catIndex).map((c) => c.name).join(' › ') : null
  const inner = sorted
    ? <><span className="cat-dot" style={{ background: band.color }} />{name && <span className="ellipsis">{name}</span>}<span className="apd-worth">{band.name}</span></>
    : <><span className="cat-dot none" />Not sorted</>
  if (!onOpen) return <span className={cx('cat-pill apd-pill', !sorted && 'unsorted')}>{inner}</span>
  return (
    <button type="button" className={cx('cat-pill apd-pill state', !sorted && 'unsorted')} onClick={onOpen}
      aria-label={sorted ? `Category: ${name ?? 'sorted'}, rated ${band.name}. Change` : 'Not sorted. Pick a category'}>
      {inner}<Icon name="chevRight" size={18} />
    </button>
  )
}

function usePeriodPhrase(): string {
  const per = useContext(DashPeriod)!
  if (per.span !== 'day') return totalWord(per.span, per.start, per.last, per.today)
  return per.start === per.today ? 'today' : `on ${dateOf(per.start)}`
}

/** The total, and what a usual same weekday came to (by this time of day, today). */
/** "Most Saturdays: 32m by this time": a usual same weekday (the phone's sheet and the computer's pane). */
export function usualLine(a: AppData, today: boolean): string {
  return a.usual ? `Most ${a.usual.weekday}s: ${fmtDuration(a.usual.s)}${today ? ' by this time' : ''}` : ''
}

function Headline({ it, a }: { it: Item; a: AppData }) {
  const per = useContext(DashPeriod)!
  const phrase = usePeriodPhrase()
  const usual = usualLine(a, per.start === per.today)
  return (
    <div className="apd-numbers">
      <div className="apd-total"><span className="apd-big t-num">{fmtDuration(it.seconds)}</span><span className="apd-sub">{phrase}</span></div>
      {per.span === 'day' && usual && <span className="apd-usual">{usual}</span>}
    </div>
  )
}

/** Three filled tiles: an average session, the longest, and when you mostly use it. */
export function Tiles({ a }: { a: AppData }) {
  const lengths = a.sessions.map((x) => (x.e - x.s) / 1000)
  const n = lengths.length
  const tiles: [string, string][] = [
    ['Average session', n ? fmtDuration(lengths.reduce((x, y) => x + y, 0) / n) : '–'],
    ['Longest session', n ? fmtDuration(Math.max(...lengths)) : '–'],
    ['Peak hours', a.busiest == null ? '–' : `${clockOf(a.busiest, a.dsm)} – ${clockOf(a.busiest + 3, a.dsm)}`],
  ]
  return <dl className="apd-tiles">{tiles.map(([k, v]) => <div key={k} className="apd-tile"><dt>{k}</dt><dd className="t-num">{v}</dd></div>)}</dl>
}

/** Its limit (tap: that profile), else the profile that blocks it, else a way to add one; and its blocks. */
export function Limit({ it, a, act, add = true }: { it: Item; a: AppData; act: Actions
  /** "Add a limit for …" when there's none (computers have the Block menu for that instead). */
  add?: boolean }) {
  const { deviceMap } = useLens()
  const rule = appRules(it, deviceMap).block
  const l = a.limit
  const maxS = (l?.set.config.allowanceMinutes ?? 0) * 60
  if (!l && !a.profile && !(rule && add) && !a.blocks) return null
  return (
    <div className="apd-sec card apd-limit-card">
      <div className="apd-limit">
        {l ? (
          <button type="button" className="apd-limit-row state" onClick={() => act.openProfile(l.set.id)} aria-label={`Limit ${fmtDuration(maxS)} a day, from ${l.set.name}. ${l.usedS >= maxS ? 'Used up' : `${fmtDuration(maxS - l.usedS)} left`}. Open ${l.set.name}`}>
            <Meter value={l.usedS} max={maxS} label={`Limit ${fmtDuration(maxS)} a day`} valueText={l.usedS >= maxS ? 'Used up' : `${fmtDuration(maxS - l.usedS)} left`} sub={`From ${l.set.name}`} />
            <Icon name="chevRight" />
          </button>
        ) : a.profile ? (
          <button type="button" className="apd-limit-row state" onClick={() => act.openProfile(a.profile!.id)}>
            <Icon name="block" /><span className="grow">Blocked by {a.profile.name}</span><Icon name="chevRight" />
          </button>
        ) : rule && add && (
          <button type="button" className="apd-limit-row add state" onClick={() => act.newProfile(rule, it.label)}>
            <Icon name="timer" /><span className="grow">Add a limit for {it.label}</span><Icon name="chevRight" />
          </button>
        )}
        {a.blocks > 0 && <p className="apd-blocks">Blocked {a.blocks} {a.blocks === 1 ? 'time' : 'times'} in the last 7 days</p>}
      </div>
    </div>
  )
}

/** This app on the day's timeline: the dashboard's own, with only this app on it (no zoom bar). */
function AppTimeline({ a }: { a: AppData }) {
  const { catIndex, deviceMap } = useLens()
  const per = useContext(DashPeriod)!
  if (!a.day || !a.dayAct) return null
  return (
    <div className="apd-timeline">
      <Timeline act={a.dayAct} items={a.day.stats.items} idx={catIndex} devices={deviceMap} dayStartMs={a.dayStartMs} isToday={per.start === per.today}
        colorBy="apps" selected={null} onSelect={() => {}} />
    </div>
  )
}

/** One bar a day; a tapped bar shows that day in a small card over the chart (Open goes to it). Thirty: drag to pick. */
export function Bars({ a, n, pointer }: { a: AppData; n: 7 | 30
  /** Computers: hovering a bar shows its day, clicking it opens that day (no picking step, no Open button). */
  pointer?: boolean }) {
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
    <div ref={wrap} className="apd-bars-box">
      <div ref={bars} className={cx('apd-bars', n === 7 ? 'seven' : 'thirty')} role="group" aria-label={`The last ${n} days`}
        onMouseLeave={pointer ? () => setSel(null) : undefined}
        {...(n === 30 && !pointer ? { onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => { pickAt(e); e.currentTarget.setPointerCapture?.(e.pointerId) }, onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => e.buttons && pickAt(e) } : {})}>
        {xs.map((x, i) => (
          <button key={x.key} type="button" className={cx('apd-bar state', i === sel && 'on', x.key === per.start && per.span === 'day' && 'cur')}
            {...(pointer ? { onMouseEnter: () => setSel(i), onFocus: () => setSel(i), onBlur: () => setSel(null), onClick: () => per.goDay(x.key) }
              : { 'aria-expanded': i === sel, onClick: () => setSel(n === 7 && i === sel ? null : i) })}
            aria-label={`${dateOf(x.key)}: ${x.tracked ? fmtDuration(x.s) : 'nothing tracked'}`}>
            <span className="apd-bar-track"><i className={cx(!x.tracked && 'none')} style={{ height: `${x.tracked ? Math.max(2, (x.s / max) * 100) : 0}%` }} /></span>
            {n === 7 && <span className="apd-bar-label">{parseIso(x.key).toLocaleDateString([], { weekday: 'narrow' })}</span>}
            {n === 30 && pointer && <span className="apd-bar-label" aria-hidden>{(xs.length - 1 - i) % 7 === 0 ? parseIso(x.key).getDate() : ''}</span>}
          </button>
        ))}
      </div>
      {cur && (
        <div className="apd-pop" style={{ left, width: pointer ? POP_W - 64 : POP_W }} role={pointer ? undefined : 'group'} aria-hidden={pointer || undefined} aria-label={pointer ? undefined : dateOf(cur.key)}>
          <span className="col grow">
            <span className="apd-pop-date">{dateOf(cur.key)}</span>
            <span className="apd-pop-time t-num">{cur.tracked ? fmtDuration(cur.s) : 'Nothing tracked'}{cur.sessions ? ` · ${cur.sessions} ${cur.sessions === 1 ? 'session' : 'sessions'}` : ''}</span>
          </span>
          {!pointer && <Btn kind="text" onClick={() => per.goDay(cur.key)}>Open</Btn>}
        </div>
      )}
    </div>
  )
}
const POP_W = 224

/** When you usually use it: minutes an hour over the last 30 days, and its busiest three hours. */
export function Pattern({ a }: { a: AppData }) {
  const max = Math.max(1, ...a.pattern)
  const line = a.busiest == null ? 'Too little in the last 30 days to see a pattern' : `Mostly ${clockOf(a.busiest, a.dsm)} – ${clockOf(a.busiest + 3, a.dsm)}`
  return (
    <div className="apd-pattern">
      <span className="apd-pattern-line">{line}</span>
      <div className="apd-hours" role="img" aria-label={`${line}. Minutes an hour on an average day of the last 30.`}>
        {a.pattern.map((m, h) => <i key={h} className={cx(a.busiest != null && h >= a.busiest && h < a.busiest + 3 && 'on')} style={{ height: `${Math.max(m > 0 ? 3 : 0, (m / max) * 100)}%` }} />)}
      </div>
      <div className="apd-hours-axis" aria-hidden>{[0, 6, 12, 18].map((h) => <span key={h}>{clockOf(h, a.dsm)}</span>)}</div>
    </div>
  )
}

/** On which devices. */
function Devices({ a }: { a: AppData }) {
  const { deviceMap } = useLens()
  const max = a.byMachine[0]?.[1] || 1
  return (
    <div className="apd-devs">
      {a.byMachine.map(([id, s]) => (
        <div key={id} className="apd-dev">
          <Icon name={deviceIcon(deviceMap.get(id)?.kind)} size={20} />
          <span className="apd-dev-name">{shortDevice(deviceMap.get(id))}</span>
          <span className="t-num apd-dev-time">{fmtDuration(s)}</span>
          <span className="apd-dev-bar" aria-hidden><b style={{ width: `${(s / max) * 100}%` }} /></span>
        </div>
      ))}
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="apd-sec card"><h3 className="apd-h">{title}</h3>{children}</section>
}

/** The category step: every category, one tap to put it there. Everything else about categories lives in Settings › Categories. */
export function CategoryStep({ it, act, onDone }: { it: Item; act: Actions; onDone: () => void }) {
  const { catIndex } = useLens()
  const nav = useNavigate()
  const flat = useMemo(() => {
    const out: { c: Category; depth: number }[] = []
    const walk = (p: string | null, depth: number) => (catIndex.children.get(p) ?? []).forEach((c) => { out.push({ c, depth }); walk(c.id, depth + 1) })
    walk(null, 0)
    return out
  }, [catIndex])
  const sorted = it.categoryId !== UNCATEGORIZED
  return (
    <div className="pick-list" role="radiogroup" aria-label={`Category for ${it.label}`}>
      {flat.map(({ c, depth }) => {
        const sel = c.id === it.categoryId
        return (
          <button key={c.id} type="button" role="radio" aria-checked={sel} className={cx('pick-row state', sel && 'sel')}
            onClick={() => { if (!sel) act.move(it, c.id); onDone() }}
            style={depth ? { paddingLeft: `calc(var(--gutter) + ${depth * 24}px)` } : undefined}>
            <span className="cat-dot" style={{ background: c.color ?? 'var(--outline)' }} />
            <span className="pick-text"><span className="pick-name">{c.name}</span></span>
            <span className="pick-check" aria-hidden>{sel && <Icon name="check" />}</span>
          </button>
        )
      })}
      {!sorted && (
        <button type="button" role="radio" aria-checked className="pick-row state sel" onClick={onDone}>
          <span className="cat-dot none" />
          <span className="pick-text"><span className="pick-name">Not sorted</span></span>
          <span className="pick-check" aria-hidden><Icon name="check" /></span>
        </button>
      )}
      <button type="button" className="pick-row state pick-more" onClick={() => nav('/categories')}>
        <Icon name="settings" />
        <span className="pick-text"><span className="pick-name">Edit categories</span></span>
        <Icon name="chevRight" />
      </button>
    </div>
  )
}

type Step = 'app' | 'category' | 'inside'
type View = 'day' | 'week' | 'month' | 'pattern'

export function AppSheet({ it, onClose }: { it: Item; onClose: () => void }) {
  const a = useAppData(it)
  const per = useContext(DashPeriod)!
  const { readOnly, deviceMap, scope } = useLens()
  const act = useSheetActions()
  const [step, setStep] = useState<Step>('app')
  const [view, setView] = useState<View>(per.span === 'day' ? 'day' : 'week')
  // An Inside row: when it was used (a step of this sheet; Back returns).
  const [when, setWhen] = useState<InsideOpen | null>(null)
  const inside = scope.titles && (!!it.pages?.length || [...it.titles.keys()].some((t) => t && t !== it.label))
  const exe = readOnly ? null : appRules(it, deviceMap).exe
  const views: { value: View; label: string }[] = [
    ...(per.span === 'day' ? [{ value: 'day' as const, label: per.start === per.today ? 'Today' : 'That day' }] : []),
    { value: 'week', label: '7 days' }, { value: 'month', label: '30 days' }, { value: 'pattern', label: 'Pattern' },
  ]
  const title = step === 'app'
    ? <span className="row gap-12"><AppMark label={it.label} domain={it.domain} app={it.app} web={it.source === 'web'} size={32} /><span className="ellipsis">{it.label}</span></span>
    : step === 'inside' ? 'Sessions' : 'Category'
  return (
    <Dialog full closeAbove className="sheet-detail apd" onClose={onClose} title={title} view={step}
      onBack={step === 'app' ? undefined : () => setStep('app')}>
      {step === 'category' ? <CategoryStep it={it} act={act} onDone={() => setStep('app')} />
        : step === 'inside' && when ? <InsideWhen it={it} open={when} a={a} view={view} canDay={per.span === 'day'} />
        : <>
          <CatChip it={it} onOpen={readOnly ? undefined : () => setStep('category')} />
          {a.loading ? <div className="skeleton apd-skel" /> : <>
            <Headline it={it} a={a} />
            <Tiles a={a} />
            {!readOnly && <Limit it={it} a={a} act={act} />}
            <section className="apd-sec card">
              <Seg<View> full value={view} onChange={setView} items={views} />
              <div className="apd-chart">
                {view === 'day' ? <AppTimeline a={a} /> : view === 'week' ? <Bars key="7" a={a} n={7} /> : view === 'month' ? <Bars key="30" a={a} n={30} /> : <Pattern a={a} />}
              </div>
            </section>
            {inside && <Section title="Inside"><ItemInside it={it} onOpen={(o) => { setWhen(o); setStep('inside') }} /></Section>}
            {a.byMachine.length > 1 && <Section title="Devices"><Devices a={a} /></Section>}
            {exe && <section className="apd-sec card"><BackgroundChoice app={exe} name={it.label} /></section>}
          </>}
        </>}
    </Dialog>
  )
}
