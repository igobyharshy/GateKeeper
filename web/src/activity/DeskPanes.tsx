// Computers: the right-hand side of "Where your time went". What's picked on the left (an app or site, a
// category, something that was blocked), with a header that stays and says what it is and what can be done
// with it, the facts in one line, its days as a real chart, and what's inside it. Wide windows put the
// chart and the inside next to each other; the pane scrolls on its own. Phones: AppSheet.tsx.
import { useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLens } from '../lens'
import { addKey, parseIso, useActivity } from '../data'
import type { Category, Device } from '../../../shared/model'
import { bandOf, fmtDuration, machineOf, pathOf, ratingOf, UNCATEGORIZED, type CategoryIndex, type DayStats, type Item } from '../../../shared/stats'
import { BackgroundChoice, BlockMenu } from './apps'
import { Limit, useSheetActions, type Actions } from './AppSheet'
import { clockOf, useAppData, type AppData } from './appData'
import { KIND, type BlockedThing } from './Blocked'
import { Columns, type Col } from './Columns'
import { InsideWhenDialog, type InsideOpen } from './InsideWhen'
import { DashPeriod, type DashPeriodInfo } from './period'
import { totalWord } from './PeriodList'
import type { Locate } from './Timeline'
import { appRules, ItemInside } from './Where'
import { useSeenIn } from './Seen'
import { seenSiteOf, wordsFor } from '../../../shared/seen'
import { appSiteOf } from '../../../shared/breakdown'
const cap = (w: string) => w[0].toUpperCase() + w.slice(1)
import { rateColor } from './worth'
import { deviceIcon, shortDevice } from '../report/parts'
import { AppMark } from '../ui/AppMark'
import { Icon } from '../ui/Icon'
import { MoreMenu } from '../ui/Menu'
import { Btn, Seg, cx } from '../ui/kit'

/** Which chart the pane shows; it stays while you go through the list. */
export type PaneView = 'week' | 'month' | 'pattern'
const VIEWS: { value: PaneView; label: string }[] = [{ value: 'week', label: '7 days' }, { value: 'month', label: '30 days' }, { value: 'pattern', label: 'By hour' }]
const DAY_VIEWS = VIEWS.slice(0, 2)
export interface ViewState { view: PaneView; setView: (v: PaneView) => void }

export function Head({ mark, title, children }: { mark: ReactNode; title: string; children?: ReactNode }) {
  return <header className="pane-head">{mark}<div className="pane-title"><h2 className="ellipsis" title={title}>{title}</h2></div>{children && <div className="pane-actions">{children}</div>}</header>
}

/** Name and number pairs in one line, split by hairlines. */
function Facts({ items }: { items: ([string, ReactNode] | null | false)[] }) {
  return <dl className="facts">{items.filter((x): x is [string, ReactNode] => !!x).map(([k, v]) => <div key={k}><dt>{k}</dt><dd className="t-num">{v}</dd></div>)}</dl>
}

/** "Today", "Yesterday"'s own date, "Last 7 days", "This month": what the first number covers. */
function periodName(p: DashPeriodInfo): string {
  if (p.span === 'day') return p.start === p.today ? 'Today' : parseIso(p.start).toLocaleDateString([], { day: 'numeric', month: 'short' })
  const w = totalWord(p.span, p.start, p.last, p.today).replace(/^in (the |these )?/, '')
  return w[0].toUpperCase() + w.slice(1)
}
const shareOf = (p: DashPeriodInfo) => `Share of ${p.span === 'custom' ? 'range' : p.span}`

const dateOf = (k: string) => parseIso(k).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })
interface DaySum { key: string; s: number; tracked: boolean; note?: string }

/** The last 7 or 30 days as columns. */
function History({ days, n, today, color, what }: { days: DaySum[]; n: 7 | 30; today: string; color: string; what: string }) {
  const per = useContext(DashPeriod)!
  const xs = days.slice(-n)
  const used = xs.filter((x) => x.tracked)
  const avg = used.length > 1 ? used.reduce((a, x) => a + x.s, 0) / used.length : undefined
  const cols: Col[] = xs.map((x, i) => {
    const d = parseIso(x.key)
    const mark = x.key === today
    return {
      key: x.key, name: dateOf(x.key), total: x.s, note: x.note, mark,
      parts: x.s ? [{ key: what, label: what, s: x.s, color }] : [],
      label: n === 7 ? d.toLocaleDateString([], { weekday: 'short' }) : (n - 1 - i) % 7 === 0 ? d.toLocaleDateString([], { day: 'numeric', month: 'short' }) : '',
    }
  })
  return <Columns cols={cols} avg={avg} onOpen={(k) => per.goDay(k)} lines={3} label={`${what}, the last ${n} days`} />
}

/** Minutes an hour on an average day of the last 30, its busiest three hours in full colour. */
function ByHour({ a, color, what }: { a: AppData; color: string; what: string }) {
  const cols: Col[] = a.pattern.map((m, h) => {
    const on = a.busiest != null && h >= a.busiest && h < a.busiest + 3
    return { key: String(h), name: `${clockOf(h, a.dsm)} – ${clockOf(h + 1, a.dsm)}`, total: m * 60, quiet: a.busiest != null && !on, parts: m ? [{ key: what, label: what, s: m, color }] : [], label: h % 6 === 0 ? clockOf(h, a.dsm) : '' }
  })
  return <Columns cols={cols} lines={3} label={`${what} by hour, on an average day of the last 30`} className="byhour" />
}

/** The category, as a button that opens the list of them (its colour is its rating). */
function CatMenu({ it, act }: { it: Item; act: Actions }) {
  const { catIndex, scope } = useLens()
  const nav = useNavigate()
  const sorted = it.categoryId !== UNCATEGORIZED
  const name = sorted ? pathOf(it.categoryId, catIndex).map((c) => c.name).join(' › ') : 'Not sorted'
  const flat = useMemo(() => {
    const out: { c: Category; depth: number }[] = []
    const walk = (p: string | null, depth: number) => (catIndex.children.get(p) ?? []).forEach((c) => { out.push({ c, depth }); walk(c.id, depth + 1) })
    walk(null, 0)
    return out
  }, [catIndex])
  if (!scope.categories) return null
  return (
    <MoreMenu label={`Category of ${it.label}`} trigger={({ onClick, expanded }) => (
      <button type="button" className="select-btn state cat-btn" onClick={onClick} aria-haspopup="menu" aria-expanded={expanded}
        aria-label={sorted ? `Category: ${name}, rated ${bandOf(it.rating).name}. Change` : 'Not sorted. Pick a category'} data-tip={sorted ? `Rated ${bandOf(it.rating).name}` : 'Pick a category'}>
        <span className={cx('cat-dot', !sorted && 'none')} style={sorted ? { background: rateColor(it.rating) } : undefined} /><span className="ellipsis">{name}</span><Icon name="chevDown" />
      </button>
    )}>
      {flat.map(({ c, depth }) => (
        <button key={c.id} type="button" role="menuitemradio" aria-checked={c.id === it.categoryId} className="menu-item" style={depth ? { paddingLeft: 10 + depth * 18 } : undefined}
          onClick={() => { if (c.id !== it.categoryId) void act.move(it, c.id) }}>
          <span className="cat-dot" style={{ background: c.color ?? 'var(--outline)' }} /><span className="grow ellipsis">{c.name}</span>{c.id === it.categoryId && <Icon name="check" />}
        </button>
      ))}
      <div className="menu-sep" role="separator" />
      <button type="button" role="menuitem" className="menu-item" onClick={() => nav('/categories')}><Icon name="settings" />Edit categories</button>
    </MoreMenu>
  )
}

/** An app or site. */
export function ItemPane({ it, total, color, readOnly, latest, onLocate, view, setView }: ViewState & {
  it: Item; total: number; color: string; readOnly?: boolean; latest?: (ms?: number) => string; onLocate?: (l: Locate | null) => void
}) {
  const { deviceMap, scope, catIndex } = useLens()
  const per = useContext(DashPeriod)!
  const a = useAppData(it)
  const act = useSheetActions()
  // A row inside it: its sessions (a dialog over the dashboard).
  const [when, setWhen] = useState<InsideOpen | null>(null)
  const { exe, block } = appRules(it, deviceMap)
  // Leaving the item (or the whole pane) stops showing where something was.
  useEffect(() => () => onLocate?.(null), [it.key]) // eslint-disable-line react-hooks/exhaustive-deps
  const lengths = a.sessions.map((x) => (x.e - x.s) / 1000)
  const seen = useSeenIn(it.source === 'web' ? it.domain?.replace(/^www\./, '') ?? null : it.app)
  const seenWords = wordsFor(it.source === 'web' ? seenSiteOf(it.domain ?? '') : appSiteOf(it.app))
  const devs = [...byMachine(it, deviceMap)]
  const mixed = !!it.pages?.length
  const days: DaySum[] = a.history.map((h) => ({ key: h.key, s: h.s, tracked: h.tracked, note: h.sessions ? `${h.sessions} ${h.sessions === 1 ? 'session' : 'sessions'}` : undefined }))
  const usual = per.span === 'day' ? a.usual : null
  return (
    <div className="where-pane" onMouseLeave={() => onLocate?.(null)}>
      <Head mark={<AppMark label={it.label} domain={it.domain} app={it.app} web={it.source === 'web'} size={24} />} title={it.label}>
        {readOnly ? it.categoryId !== UNCATEGORIZED && scope.categories && <span className="pane-cat"><span className="cat-dot" style={{ background: rateColor(it.rating) }} />{pathOf(it.categoryId, catIndex).map((c) => c.name).join(' › ')}</span>
          : <CatMenu it={it} act={act} />}
        {block && !readOnly && <BlockMenu rule={block} label={it.label} />}
        {it.source === 'web' && it.domain && <a className="ibtn state" href={`https://${it.domain}`} target="_blank" rel="noreferrer" aria-label={`Open ${it.domain}`} data-tip="Open site"><Icon name="open" /></a>}
      </Head>
      <div className="pane-body"><div className="where-in">
        <div className="where-a">
          <Facts items={[
            [periodName(per), fmtDuration(it.seconds)],
            [shareOf(per), `${Math.round((it.seconds / total) * 100)}%`],
            !!usual && [per.start === per.today ? `${usual.weekday}s by now` : `Usual ${usual.weekday}`, fmtDuration(usual.s)],
            ['Average session', lengths.length ? fmtDuration(lengths.reduce((x, y) => x + y, 0) / lengths.length) : '–'],
            ['Longest session', lengths.length ? fmtDuration(Math.max(...lengths)) : '–'],
            ['Usually busiest', a.busiest == null ? '–' : `${clockOf(a.busiest, a.dsm)} – ${clockOf(a.busiest + 3, a.dsm)}`],
            !!seen?.total.reels && [cap(seenWords.reels), seen.total.reels.toLocaleString()],
            !!seen?.total.posts && [cap(seenWords.posts), seen.total.posts.toLocaleString()],
          ]} />
          {devs.length > 1 && <div className="where-devs">{devs.map(([id, s]) => <span key={id}><Icon name={deviceIcon(deviceMap.get(id)?.kind)} />{shortDevice(deviceMap.get(id))}<b className="t-num">{fmtDuration(s)}</b></span>)}</div>}
          {!readOnly && !a.loading && <Limit it={it} a={a} act={act} add={false} />}
          <section className="where-chart">
            <div className="where-h"><h3>History</h3><Seg<PaneView> value={view} onChange={setView} items={VIEWS} label="Show" /></div>
            {a.loading ? <div className="cols" /> : view === 'pattern' ? <ByHour a={a} color={color} what={it.label} /> : <History key={view} days={days} n={view === 'week' ? 7 : 30} today={per.today} color={color} what={it.label} />}
          </section>
          {exe && !readOnly && <BackgroundChoice app={exe} name={it.label} />}
        </div>
        <div className="where-b">
          <ItemInside it={it} latest={latest} onLocate={onLocate} onOpen={setWhen} head={mixed ? undefined : it.source === 'web' ? 'Pages' : 'Window titles'} limit={30} />
        </div>
      </div></div>
      {when && <InsideWhenDialog it={it} open={when} a={a} view={per.span === 'day' ? 'day' : view} canDay={per.span === 'day'} onClose={() => setWhen(null)} />}
    </div>
  )
}

function byMachine(it: Item, devices: Map<string, Device>): [string, number][] {
  const m = new Map<string, number>()
  for (const [id, s] of it.devices) { const k = machineOf(id, devices); m.set(k, (m.get(k) ?? 0) + s) }
  return [...m].sort((x, y) => y[1] - x[1])
}

/** A category: how much, how it's rated, its days, and what's in it. */
export function CategoryPane({ id, stats, idx, onPick, readOnly, total, view, setView }: ViewState & {
  id: string; stats: DayStats; idx: CategoryIndex; onPick: (key: string) => void; readOnly?: boolean; total: number
}) {
  const nav = useNavigate()
  const { scope } = useLens()
  const per = useContext(DashPeriod)!
  const isU = id === UNCATEGORIZED
  const cat = idx.byId.get(id)
  const end = per.last > per.today ? per.today : per.last
  const { days: loaded, loading } = useActivity(addKey(end, -29), addKey(end, 1))
  const history = useMemo<DaySum[]>(() => {
    const by = new Map(loaded.map((d) => [d.key, d]))
    return Array.from({ length: 30 }, (_, i) => { const k = addKey(end, i - 29); const d = by.get(k); return { key: k, s: d?.stats.byCategory.get(id) ?? 0, tracked: !!d && d.stats.totalS > 0 } })
  }, [loaded, end, id])
  const inside = (it: Item) => (isU ? it.categoryId === UNCATEGORIZED : pathOf(it.categoryId, idx).some((c) => c.id === id))
  const list = stats.items.filter(inside).sort((a, b) => b.seconds - a.seconds)
  const s = stats.byCategory.get(id) ?? 0
  const rating = ratingOf(id, idx)
  const subs = isU ? [] : (idx.children.get(id) ?? []).map((c) => ({ c, s: stats.byCategory.get(c.id) ?? 0 })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s)
  const max = Math.max(list[0]?.seconds ?? 0, subs[0]?.s ?? 0, 1)
  const color = cat?.color ?? (isU ? 'var(--outline)' : rateColor(rating))
  const v = view === 'pattern' ? 'week' : view
  return (
    <div className="where-pane">
      <Head mark={<span className="cat-mark" style={{ background: color }} />} title={cat?.name ?? 'Not sorted'}>
        {!readOnly && (isU ? <Btn kind="outlined" onClick={() => nav('/categories')}>Sort these</Btn> : <Btn kind="outlined" icon="edit" onClick={() => nav(`/categories/${id}`)}>Edit</Btn>)}
      </Head>
      <div className="pane-body"><div className="where-in">
        <div className="where-a">
          <Facts items={[[periodName(per), fmtDuration(s)], [shareOf(per), `${Math.round((s / (total || 1)) * 100)}%`], ['Rating', bandOf(rating).name]]} />
          <section className="where-chart">
            <div className="where-h"><h3>History</h3><Seg<PaneView> value={v} onChange={setView} items={DAY_VIEWS} label="Show" /></div>
            {loading && !loaded.length ? <div className="cols" /> : <History key={v} days={history} n={v === 'week' ? 7 : 30} today={per.today} color={color} what={cat?.name ?? 'Not sorted'} />}
          </section>
        </div>
        <div className="where-b">
          {subs.length > 0 && (
            <section>
              <div className="where-h"><h3>Inside</h3></div>
              <div className="wl flat">{subs.map(({ c, s: cs }) => (
                <button key={c.id} type="button" className="wl-row" onClick={() => onPick(`cat:${c.id}`)}>
                  <span className="cat-dot" style={{ background: c.color ?? rateColor(ratingOf(c.id, idx)) }} />
                  <span className="name"><span className="ellipsis">{c.name}</span></span>
                  <span className="bar"><i style={{ width: `${Math.max(1.5, (cs / max) * 100)}%`, background: color }} /></span>
                  <span className="time t-num">{fmtDuration(cs)}</span>
                </button>
              ))}</div>
            </section>
          )}
          {scope.apps && (
            <section>
              <div className="where-h"><h3>Apps and sites</h3></div>
              <div className="wl flat">{list.map((it) => (
                <button key={it.key} type="button" className="wl-row" onClick={() => onPick(it.key)}>
                  <AppMark label={it.label} domain={it.domain} app={it.app} web={it.source === 'web'} size={20} />
                  <span className="name"><span className="ellipsis">{it.label}</span></span>
                  <span className="bar"><i style={{ width: `${Math.max(1.5, (it.seconds / max) * 100)}%`, background: color }} /></span>
                  <span className="time t-num">{fmtDuration(it.seconds)}</span>
                </button>
              ))}</div>
            </section>
          )}
        </div>
      </div></div>
    </div>
  )
}

/** Something that was blocked: every time it was, on which device. */
export function BlockedPane({ b, multiDay }: { b: BlockedThing; multiDay: boolean }) {
  const lens = useLens()
  const fmt: Intl.DateTimeFormatOptions = multiDay ? { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' } : { hour: 'numeric', minute: '2-digit' }
  return (
    <div className="where-pane">
      <Head mark={<Icon name="block" size={20} className="c-error" />} title={b.label} />
      <div className="pane-body"><div className="where-in one">
        <Facts items={[['Blocked', `${b.n} ${b.n === 1 ? 'time' : 'times'}`], ['Last', new Date(b.last).toLocaleString([], fmt)], ['Kind', KIND[b.hits[0].kind] ?? 'Something']]} />
        <section>
          <div className="where-h"><h3>Each time</h3></div>
          <ul className="hits">{b.hits.map((h, i) => {
            const d = h.device_id ? lens.deviceMap.get(lens.aliases.get(h.device_id) ?? h.device_id) : undefined
            return <li key={i}><span className="t-num">{new Date(h.at).toLocaleString([], fmt)}</span>{d && <span className="c-muted"><Icon name={deviceIcon(d.kind)} />{shortDevice(d)}</span>}</li>
          })}</ul>
        </section>
      </div></div>
    </div>
  )
}
