// Where your time went: apps and sites (or categories) on the left, the one you pick on the right
// with what happened inside it: channels, communities, accounts and feeds, or window titles.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { useLens } from '../lens'
import { isPhoneApp, type Device } from '../../../shared/model'
import type { Rule } from '../../../shared/rules'
import { appSiteOf, socialSite } from '../../../shared/breakdown'
import { browserOfWindow, fmtDuration, groupOf, isPhoneBrowser, machineOf, pathOf, ratingOf, searchItems, UNCATEGORIZED, bandOf, type CategoryIndex, type DayStats, type Item } from '../../../shared/stats'
import { BlockItems } from './apps'
import { useBlocked } from './Blocked'
import { BlockedPane, CategoryPane, ItemPane, type PaneView } from './DeskPanes'
import { SiteBreakdown } from '../report/breakdown'
import { AppMark } from '../ui/AppMark'
import { Icon } from '../ui/Icon'
import { MoreMenu } from '../ui/Menu'
import { Btn, Dialog, IBtn, Seg, cx } from '../ui/kit'
import { TOP_COLORS, appColor, type ColorBy, type Locate } from './Timeline'
import { RATING_ASK, STEPS, rateColor, type BandId } from './worth'
import { AppSheet } from './AppSheet'
import { SeenPane, type SeenScale } from './Seen'
import type { SeenRow, SeenSummary } from '../../../shared/seen'
import type { InsideOpen } from './InsideWhen'

type Mode = 'items' | 'categories' | 'blocked'

export function itemColor(it: Item, rank: number, colorBy: ColorBy) {
  return colorBy === 'apps' ? appColor(rank) : colorBy === 'worth' ? rateColor(it.rating) : 'var(--primary)'
}

export function Where({ stats, selected, onSelect, colorBy, period = 'day', worth = null, onClearWorth, onLocate, onHover, sheet, within, seen }: {
  stats: DayStats
  selected: string | null
  onSelect: (key: string | null) => void
  colorBy: ColorBy
  period?: 'day' | 'week' | 'month' | 'range'
  /** Only what's rated this step (picked in the summary card: Great, Good … Brain rot). */
  worth?: BandId | null
  onClearWorth?: () => void
  /** Hovering something inside the picked item: show where it was on the timeline. */
  onLocate?: (l: Locate | null) => void
  /** Hovering an item in the list: show where it was on the timeline. */
  onHover?: (key: string | null) => void
  /** Phones: the list only; what you tap opens in a sheet. */
  sheet?: boolean
  /** Computers: the period in ms, for the list of what was blocked in it. */
  within?: [number, number]
  /** Computers: the period's reels and posts, the list's own tab; [open] changes when the summary asks for it. */
  seen?: { rows: SeenRow[]; summary: SeenSummary; scale: SeenScale; open: number }
}) {
  const { catIndex: idx, deviceMap, readOnly, scope, name } = useLens()
  // Dev pages only (/dev/app/…): another app detail to try in the real page.
  // A partner shows apps, categories or both (Build 29).
  const [mode, setMode] = useState<Mode>(scope.apps ? 'items' : 'categories')
  const [more, setMore] = useState(false)
  // Most time first, or the latest first: what's happening now (Build 31).
  const [sort, setSort] = useState<'time' | 'latest'>('time')
  // A word to look for in names, titles, addresses and channels (null = closed).
  const [q, setQ] = useState<string | null>(null)
  // Computers: what was blocked is the list's third tab, and the pane keeps its chart from row to row.
  const blocked = useBlocked(within?.[0] ?? 0, within?.[1] ?? 0, !sheet && !!within)
  const [hit, setHit] = useState<string | null>(null)
  const [view, setView] = useState<PaneView>('week')
  const [ctx, setCtx] = useState<Item | null>(null)
  // Computers: Reels and posts open on the right from the summary (undefined: closed; null: every app).
  const [seenApp, setSeenApp] = useState<string | null | undefined>(undefined)
  useEffect(() => { if (seen?.open) setSeenApp(null) }, [seen?.open])
  useEffect(() => { if (selected) setSeenApp(undefined) }, [selected])
  const seenOn = seenApp !== undefined && !!seen && mode !== 'blocked'
  const root = useRef<HTMLElement>(null)
  const all = stats.items
  const query = q?.trim() ?? ''
  const found = useMemo(() => (query ? searchItems(all, query) : null), [all, query])
  const pool = found ?? (worth ? all.filter((it) => bandOf(it.rating).id === worth) : all)
  const step = worth ? STEPS.find((x) => x.band.id === worth)?.band ?? null : null
  const items = useMemo(() => (sort === 'latest' ? [...pool].sort((a, b) => (b.lastAt ?? 0) - (a.lastAt ?? 0)) : pool), [pool, sort])
  const foundS = found?.reduce((a, it) => a + it.seconds, 0) ?? 0
  const total = stats.totalS || 1
  // Colours follow the rank among everything (as on the timeline), also while filtered.
  const rank = useMemo(() => new Map(all.map((it, i) => [it.key, i])), [all])
  const cats = useMemo(() => categoryRows(stats, idx), [stats, idx])
  const firstCat = cats[0]?.id
  // Keep a selection: the timeline picks items; categories mode picks "cat:<id>".
  const sel = selected ?? (sheet ? null : mode === 'items' ? items[0]?.key ?? null : scope.apps ? null : cats[0] ? `cat:${cats[0].id}` : null)
  const selItem = items.find((it) => it.key === sel)
  const selCat = sel?.startsWith('cat:') ? sel.slice(4) : null
  // The category tree shows apps too: picking an app there (or on the timeline while it's open) stays in it.
  const [open, setOpen] = useState<Set<string>>(new Set())
  useEffect(() => {
    if (!selected || selected.startsWith('cat:')) return
    if (mode !== 'categories') { if (scope.apps) setMode('items'); return }
    const it = all.find((x) => x.key === selected)
    if (!it) return
    const path = it.categoryId === UNCATEGORIZED ? [UNCATEGORIZED] : pathOf(it.categoryId, idx).map((c) => c.id)
    setOpen((o) => (path.every((p) => o.has(p)) ? o : new Set([...o, ...path])))
  }, [selected]) // eslint-disable-line react-hooks/exhaustive-deps
  // Picked on the timeline: its row comes into view (the list scrolls on its own).
  useEffect(() => { if (!sheet && selected) root.current?.querySelector('.where-list .on')?.scrollIntoView({ block: 'nearest' }) }, [selected, mode, sheet])
  useEffect(() => { if (worth && scope.apps) setMode('items') }, [worth]) // eslint-disable-line react-hooks/exhaustive-deps

  const limit = 12
  const at = items.findIndex((it) => it.key === sel)
  const shown = more || !sheet ? items : items.slice(0, Math.max(limit, at + 1))
  const max = Math.max(1, ...items.map((it) => it.seconds))
  const multiDay = period !== 'day'
  const when = (ms?: number) => (ms ? new Date(ms).toLocaleString([], multiDay ? { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' } : { hour: 'numeric', minute: '2-digit' }) : '')

  if (!all.length || (!scope.apps && !scope.categories)) return null
  const selHit = blocked?.find((b) => b.key === hit) ?? blocked?.[0]
  const openCtx = (it: Item, x: number, y: number) => {
    flushSync(() => setCtx(it))
    root.current?.querySelector('.row-ctx > .pop-wrap')?.dispatchEvent(new CustomEvent('gk-menu', { detail: { x, y } }))
  }
  if (!sheet) return (
    <section className="where" ref={root} aria-label={readOnly ? `Where ${name?.trim() ? `${name.trim()}’s` : 'their'} time went` : 'Where your time went'}>
      <div className="where-list">
        <div className="where-bar">
          <Seg<Mode> value={mode} label="Show" onChange={(m) => { setMode(m); setQ(null); setSeenApp(undefined); if (m !== 'blocked') onSelect(m === 'categories' && firstCat ? `cat:${firstCat}` : null) }}
            items={[...(scope.apps ? [{ value: 'items' as const, label: 'Apps' }] : []), ...(scope.categories ? [{ value: 'categories' as const, label: 'Categories' }] : []), ...(!readOnly || blocked?.length ? [{ value: 'blocked' as const, label: 'Blocked' }] : [])]} />
          {scope.apps && (
            <>
              <label className="field sm where-find">
                <Icon name="search" />
                {step && <button type="button" className="filter-chip state" onClick={onClearWorth} aria-label={`Only ${step.name}. Show everything`}><i style={{ background: step.color }} />{step.name}<Icon name="close" /></button>}
                <input data-key="/" value={q ?? ''} placeholder={step ? '' : 'Search'} aria-label="Search titles, sites, channels" data-tip={q ? undefined : 'Titles, sites and channels (/)'}
                  onChange={(e) => { setQ(e.target.value || null); if (e.target.value) setMode('items') }}
                  onKeyDown={(e) => { if (e.key === 'Escape') { if (q) setQ(null); else e.currentTarget.blur() } else if (e.key === 'ArrowDown') { e.preventDefault(); root.current?.querySelector<HTMLElement>('.where-list .wl-row')?.focus() } }} />
                {query && <span className="t-bs c-muted t-num">{fmtDuration(foundS)}</span>}
              </label>
              <IBtn icon="sort" label={sort === 'latest' ? 'Latest first. Show most time first' : 'Most time first. Show the latest first'} data-tip={sort === 'latest' ? 'Latest first' : 'Most time first'} className={cx(sort === 'latest' && 'on')} aria-pressed={sort === 'latest'}
                disabled={mode !== 'items'} onClick={() => setSort(sort === 'latest' ? 'time' : 'latest')} />
            </>
          )}
        </div>
        <div className="where-rows">
          {mode === 'items' ? (
            <div className="wl">
              {!items.length && <div className="where-none">{query ? `“${query}” wasn’t seen in this period.` : 'Nothing here.'}</div>}
              {shown.map((it) => (
                <button key={it.key} type="button" className={cx('wl-row', it.key === sel && !seenOn && 'on')} onClick={() => { setSeenApp(undefined); onSelect(it.key) }} aria-pressed={it.key === sel && !seenOn}
                  onContextMenu={(e) => { if (readOnly) return; e.preventDefault(); e.stopPropagation(); openCtx(it, e.clientX, e.clientY) }}
                  onMouseEnter={() => onHover?.(it.key)} onMouseLeave={() => onHover?.(null)} onFocus={() => onHover?.(it.key)} onBlur={() => onHover?.(null)}>
                  <AppMark label={it.label} domain={it.domain} app={it.app} web={it.source === 'web'} size={20} />
                  <span className="name"><span className="ellipsis">{it.label}</span><DeviceGlyphs item={it} devices={deviceMap} /></span>
                  {sort === 'latest' ? <span className="last-at t-num">{when(it.lastAt)}</span>
                    : <span className="bar"><i style={{ width: `${Math.max(1.5, (it.seconds / max) * 100)}%`, background: itemColor(it, rank.get(it.key) ?? -1, colorBy) }} /></span>}
                  <span className="time t-num">{fmtDuration(it.seconds)}</span>
                </button>
              ))}
            </div>
          ) : mode === 'categories' ? (
            <CategoryTree stats={stats} idx={idx} open={open} setOpen={setOpen} sel={sel} onSelect={onSelect} onHover={onHover} total={total} withItems={scope.apps} />
          ) : (
            <div className="wl">
              {blocked && !blocked.length && <div className="where-none">Nothing was blocked.</div>}
              {blocked?.map((b) => (
                <button key={b.key} type="button" className={cx('wl-row', b.key === selHit?.key && 'on')} aria-pressed={b.key === selHit?.key} onClick={() => setHit(b.key)}>
                  <Icon name="block" size={18} className="c-error" />
                  <span className="name"><span className="ellipsis">{b.label}</span></span>
                  <span className="last-at t-num">{when(b.last)}</span>
                  <span className="time t-num">{b.n}×</span>
                </button>
              ))}
            </div>
          )}
        </div>
        {ctx && <RowMenu it={ctx} />}
      </div>
      <div className="where-detail">
        {seenOn ? <SeenPane rows={seen.rows} app={seen.summary.apps.some((a) => a.app === seenApp) ? seenApp! : null} scale={seen.scale} onApp={setSeenApp} />
          : mode === 'blocked' ? (selHit && <BlockedPane key={selHit.key} b={selHit} multiDay={multiDay} />)
          : selItem ? <ItemPane key={selItem.key} it={selItem} total={total} color={paneColor(selItem, rank.get(selItem.key) ?? -1, colorBy)} onLocate={onLocate} readOnly={readOnly} latest={sort === 'latest' ? when : undefined} view={view} setView={setView} />
            : selCat && <CategoryPane key={selCat} id={selCat} stats={stats} idx={idx} onPick={(k) => onSelect(k)} readOnly={readOnly} total={total} view={view} setView={setView} />}
      </div>
    </section>
  )
  return (
    <div className="where">
      <div className="where-list">
        {/* Phones: the title and Apps / Categories on one line; under it one bar that never changes
            place: the order on the left (it says which), search on the right, or the search field. */}
        <div className="card-head where-head">
          <span className="t-tm">{readOnly ? `Where ${name?.trim() ? `${name.trim()}’s` : 'their'} time went` : 'Where your time went'}</span>
          {scope.apps && scope.categories && <Seg<Mode> value={mode} onChange={(m) => { setMode(m); setQ(null); onSelect(null) }}
            items={[{ value: 'items', label: 'Apps' }, { value: 'categories', label: 'Categories' }]} />}
        </div>
        {step && <button type="button" className="filter-chip state where-filter" onClick={onClearWorth}><i style={{ background: step.color }} />{step.name}<Icon name="close" size={16} /></button>}
        {scope.apps && mode === 'items' && (
          <div className="where-bar">
            {q === null ? (
              <>
                <button type="button" className="where-sort state" onClick={() => setSort(sort === 'latest' ? 'time' : 'latest')}
                  aria-label={sort === 'latest' ? 'Order: latest first. Tap for most time first.' : 'Order: most time first. Tap for latest first.'}>
                  <Icon name="sort" size={20} />{sort === 'latest' ? 'Latest first' : 'Most time'}
                </button>
                <IBtn icon="search" label="Search" onClick={() => setQ('')} />
              </>
            ) : (
              <div className="where-search">
                <Icon name="search" size={20} className="c-muted" />
                <input autoFocus value={q} onChange={(e) => { setQ(e.target.value); setMore(false) }} placeholder="Search titles, sites, channels…" aria-label="Search" onKeyDown={(e) => e.key === 'Escape' && setQ(null)} />
                {query && <span className="t-bs c-muted t-num">{fmtDuration(foundS)}</span>}
                <IBtn icon="close" label="Close search" onClick={() => setQ(null)} />
              </div>
            )}
          </div>
        )}
        {mode === 'items' ? (
          <div className="wl">
            {!items.length && <div className="t-bm c-muted" style={{ padding: 8 }}>{query ? `“${query}” wasn’t seen in this period.` : 'Nothing here.'}</div>}
            {shown.map((it) => (
              <button key={it.key} type="button" className={cx('wl-row', it.key === sel && 'on')} onClick={() => onSelect(it.key)} aria-pressed={it.key === sel}
                onMouseEnter={() => onHover?.(it.key)} onMouseLeave={() => onHover?.(null)} onFocus={() => onHover?.(it.key)} onBlur={() => onHover?.(null)}>
                <AppMark label={it.label} domain={it.domain} app={it.app} web={it.source === 'web'} size={30} />
                <span className="name">
                  <span className="ellipsis">{it.label}</span>
                  {sort === 'latest' ? <span className="t-bs c-muted last-at">{when(it.lastAt)}</span> : <DeviceGlyphs item={it} devices={deviceMap} />}
                </span>
                <span className="time t-num">{fmtDuration(it.seconds)}</span>
                <span className="bar"><i style={{ width: `${Math.max(1.5, (it.seconds / max) * 100)}%`, background: itemColor(it, rank.get(it.key) ?? -1, colorBy) }} /></span>
              </button>
            ))}
            {items.length > shown.length && <button type="button" className="wl-more" onClick={() => setMore(true)}>{items.length - shown.length} more</button>}
          </div>
        ) : (
          <CategoryTree stats={stats} idx={idx} open={open} setOpen={setOpen} sel={sel} onSelect={onSelect} onHover={onHover} total={total} withItems={scope.apps} />
        )}
      </div>
      {selItem ? <AppSheet key={selItem.key} it={selItem} onClose={() => onSelect(null)} /> : selCat && (
        <Dialog className="sheet-detail" close onClose={() => onSelect(null)} title={idx.byId.get(selCat)?.name ?? 'Not sorted'}>
          <CategoryDetail id={selCat} stats={stats} idx={idx} onPick={(k) => onSelect(k)} readOnly={readOnly} total={total} period={period} />
        </Dialog>
      )}
    </div>
  )
}

/** The pane's chart in the item's own colour on the timeline; what has none there is in the accent. */
const paneColor = (it: Item, rank: number, by: ColorBy) => (by === 'apps' && rank >= TOP_COLORS ? 'var(--primary)' : itemColor(it, rank, by))

/** Right-click on a row: what can be done with it, at the pointer (opened by the gk-menu event). */
function RowMenu({ it }: { it: Item }) {
  const { deviceMap } = useLens()
  const { block } = appRules(it, deviceMap)
  return (
    <div className="row-ctx">
      <MoreMenu label={it.label}>
        <span className="menu-label ellipsis">{it.label}</span>
        {it.source === 'web' && it.domain && <a role="menuitem" className="menu-item" href={`https://${it.domain}`} target="_blank" rel="noreferrer"><Icon name="open" />Open site</a>}
        {block ? <BlockItems rule={block} label={it.label} /> : <button type="button" role="menuitem" className="menu-item" disabled><Icon name="block" />Can’t be blocked on its own</button>}
      </MoreMenu>
    </div>
  )
}

function DeviceGlyphs({ item, devices }: { item: Item; devices: Map<string, Device> }) {
  const groups = new Set([...item.devices.keys()].map((id) => groupOf(devices.get(id)?.kind)))
  if (groups.size < 2 && !groups.has('phone')) return null
  return <span className="glyphs">{[...groups].map((g) => <Icon key={g} name={g === 'phone' ? 'phone' : 'pc'} size={14} />)}</span>
}

function categoryRows(stats: DayStats, idx: CategoryIndex) {
  const out: { id: string; name: string; seconds: number; rating: number; color: string; depth: number }[] = []
  const walk = (parent: string | null, depth: number) => {
    const kids = (idx.children.get(parent) ?? []).filter((c) => (stats.byCategory.get(c.id) ?? 0) > 0)
      .sort((a, b) => (stats.byCategory.get(b.id) ?? 0) - (stats.byCategory.get(a.id) ?? 0))
    for (const c of kids) {
      const r = ratingOf(c.id, idx)
      out.push({ id: c.id, name: c.name, seconds: stats.byCategory.get(c.id) ?? 0, rating: r, color: c.color ?? bandOf(r).color, depth })
      walk(c.id, depth + 1)
    }
  }
  walk(null, 0)
  const u = stats.byCategory.get(UNCATEGORIZED) ?? 0
  if (u) out.push({ id: UNCATEGORIZED, name: 'Not sorted', seconds: u, rating: idx.uncategorizedRating, color: 'var(--outline-variant)', depth: 0 })
  return out
}

/**
 * One app or site. With "Latest first" on (`latest` formats a time), what's inside it is listed the
 * same way: the last thing done in it first, with when (Build 35).
 */
/**
 * What can be done with an app or site: on a computer an app can be blocked by a profile and counted
 * in the background ([exe]), a site can be blocked; on a phone its apps can be blocked too (Build 26).
 */
export function appRules(it: Item, devices: Map<string, Device>): { exe: string | null; block: Rule | null } {
  const onPc = [...it.devices.keys()].some((id) => devices.get(machineOf(id, devices))?.kind === 'windows')
  const exe = onPc && it.source !== 'web' && /\.exe$|^uwp:/.test(it.app) && !browserOfWindow(it.app) ? it.app.toLowerCase() : null
  const onPhone = [...it.devices.keys()].some((id) => devices.get(machineOf(id, devices))?.kind === 'android')
  const pkg = onPhone && it.source === 'app' && isPhoneApp(it.app) ? it.app : null
  const block: Rule | null = it.source === 'web' && it.domain ? { field: 'domain', op: 'equals', value: it.domain }
    : exe ? { field: 'app', op: 'equals', value: exe, label: it.label }
      : pkg ? { field: 'app', op: 'equals', value: pkg, label: it.label } : null
  return { exe, block }
}

/** What happened inside an app or site: its pages (YouTube, Reddit…) or window titles. A partner's only if they share titles. */
export function ItemInside({ it, latest, onLocate, onOpen, head, limit = 10 }: { it: Item; latest?: (ms?: number) => string; onLocate?: (l: Locate | null) => void
  /** A row opens when it was used (activity/InsideWhen.tsx). */
  onOpen?: (o: InsideOpen) => void
  /** Computers: a heading over the titles, and how many show before "N more". */
  head?: string; limit?: number }) {
  const { scope } = useLens()
  const [allTitles, setAllTitles] = useState(false)
  const site = it.pages?.length ? socialSite(it.domain) ?? (it.source === 'app' ? appSiteOf(it.app, isPhoneBrowser(it.app)) : null) : null
  const lastOf = (t: string) => Math.max(0, ...(it.spans?.get(t) ?? []).map((x) => x[1]))
  const titles = [...it.titles.entries()].filter(([t]) => t && t !== it.label)
    .sort(latest ? (a, b) => lastOf(b[0]) - lastOf(a[0]) : (a, b) => b[1] - a[1])
  const tmax = Math.max(1, ...titles.map((x) => x[1]))
  const locate = (spans?: [number, number][]) => (spans?.length ? { onMouseEnter: () => onLocate?.({ key: it.key, spans }), onMouseLeave: () => onLocate?.(null) } : {})
  return (
    <>
      {!scope.titles ? null : site ? <SiteBreakdown site={site} pages={it.pages!} app={it.source === 'app' ? it.app : it.source === 'web' ? it.domain?.replace(/^www\./, '') : undefined} limit={limit} latest={latest} onOpen={onOpen} onLocate={(spans) => onLocate?.(spans ? { key: it.key, spans } : null)} /> : titles.length > 0 ? (
        <div className="titles">
          {head && <div className="where-h"><h3>{head}</h3></div>}
          {(allTitles ? titles.slice(0, 200) : titles.slice(0, limit)).map(([t, s]) => (
            <button key={t} type="button" className="tt state" {...locate(it.spans?.get(t))} disabled={!onOpen}
              onClick={() => onOpen?.({ ref: { kind: 'title', title: t }, label: t, sub: it.label })}>
              <span className="ellipsis" title={t}>{t}</span>
              <span className="t-num">{latest && lastOf(t) > 0 && <span className="c-faint last-in">{latest(lastOf(t))}</span>}{fmtDuration(s)}</span>
              <span className="bar"><i style={{ width: `${Math.max(1.5, (s / tmax) * 100)}%` }} /></span>
            </button>
          ))}
          {titles.length > limit && <button type="button" className="wl-more" onClick={() => setAllTitles(!allTitles)}>{allTitles ? 'Fewer' : `${titles.length - limit} more`}</button>}
        </div>
      ) : null}
    </>
  )
}

/**
 * Categories as a tree you can open, like ActivityWatch's: each category with its sub-categories and
 * the apps and sites in it, all with their time. A category or an app opens on the right.
 */
function CategoryTree({ stats, idx, open, setOpen, sel, onSelect, onHover, total, withItems = true }: {
  stats: DayStats; idx: CategoryIndex; open: Set<string>; setOpen: (f: (o: Set<string>) => Set<string>) => void
  sel: string | null; onSelect: (k: string | null) => void; onHover?: (key: string | null) => void; total: number; withItems?: boolean
}) {
  const flip = (id: string) => setOpen((o) => { const n = new Set(o); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const direct = (id: string) => !withItems ? [] : stats.items.filter((it) => it.categoryId === id).sort((a, b) => b.seconds - a.seconds)
  const kids = (parent: string | null) => (idx.children.get(parent) ?? []).filter((c) => (stats.byCategory.get(c.id) ?? 0) > 0)
    .sort((a, b) => (stats.byCategory.get(b.id) ?? 0) - (stats.byCategory.get(a.id) ?? 0))
  const rows: ReactNode[] = []
  const walk = (parent: string | null, depth: number) => {
    for (const c of kids(parent)) catRow(c.id, c.name, c.color ?? bandOf(ratingOf(c.id, idx)).color, stats.byCategory.get(c.id) ?? 0, ratingOf(c.id, idx), depth)
  }
  const catRow = (id: string, name: string, color: string, secs: number, rating: number, depth: number) => {
    const isOpen = open.has(id)
    const hasKids = kids(id === UNCATEGORIZED ? '__none__' : id).length > 0 || direct(id).length > 0
    rows.push(
      <div key={id} className={cx('ct-row wl-row', `cat:${id}` === sel && 'on')} style={{ ['--d' as string]: depth }}>
        <button type="button" className="ct-tog state" aria-label={isOpen ? 'Close' : 'Open'} aria-expanded={isOpen} disabled={!hasKids} onClick={() => flip(id)}>
          {hasKids && <Icon name={isOpen ? 'chevDown' : 'chevRight'} size={18} />}
        </button>
        <button type="button" className="ct-main" onClick={() => onSelect(`cat:${id}`)}>
          <span className="cat-dot" style={{ background: color }} />
          <span className="name"><span className="ellipsis">{name}</span></span>
          <span className="time t-num">{fmtDuration(secs)}</span>
          <span className="bar"><i style={{ width: `${Math.max(1.5, (secs / total) * 100)}%`, background: rateColor(rating) }} /></span>
        </button>
      </div>,
    )
    if (!isOpen) return
    if (id !== UNCATEGORIZED) walk(id, depth + 1)
    for (const it of direct(id)) {
      rows.push(
        <button key={`${id}|${it.key}`} type="button" className={cx('ct-item wl-row', it.key === sel && 'on')} style={{ ['--d' as string]: depth + 1 }}
          onClick={() => onSelect(it.key)} onMouseEnter={() => onHover?.(it.key)} onMouseLeave={() => onHover?.(null)}>
          <AppMark label={it.label} domain={it.domain} app={it.app} web={it.source === 'web'} size={22} />
          <span className="name"><span className="ellipsis">{it.label}</span></span>
          <span className="time t-num">{fmtDuration(it.seconds)}</span>
        </button>,
      )
    }
  }
  walk(null, 0)
  const u = stats.byCategory.get(UNCATEGORIZED) ?? 0
  if (u) catRow(UNCATEGORIZED, 'Not sorted', 'var(--outline-variant)', u, idx.uncategorizedRating, 0)
  return <div className="wl ct">{rows}</div>
}

/** Phones: a category in a sheet: how much, how it's rated, and what's in it, broken down. Edit it from here. */
function CategoryDetail({ id, stats, idx, onPick, readOnly, total, period }: { id: string; stats: DayStats; idx: CategoryIndex; onPick: (key: string) => void; readOnly?: boolean; total: number; period: string }) {
  const nav = useNavigate()
  const { scope } = useLens()
  const isU = id === UNCATEGORIZED
  const cat = idx.byId.get(id)
  const inside = (it: Item) => (isU ? it.categoryId === UNCATEGORIZED : pathOf(it.categoryId, idx).some((c) => c.id === id))
  const list = stats.items.filter(inside).sort((a, b) => b.seconds - a.seconds)
  const s = stats.byCategory.get(id) ?? 0
  const band = bandOf(ratingOf(id, idx))
  const subs = isU ? [] : (idx.children.get(id) ?? []).map((c) => ({ c, s: stats.byCategory.get(c.id) ?? 0 })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s)
  const max = Math.max(list[0]?.seconds ?? 0, subs[0]?.s ?? 0, 1)
  return (
    <div className="detail">
      <div className="detail-head">
        <span className="appmark" style={{ width: 44, height: 44, borderRadius: 12 }}><span className="cat-dot" style={{ width: 16, height: 16, background: cat?.color ?? 'var(--outline-variant)' }} /></span>
        <div className="col grow" style={{ minWidth: 0 }}>
          <span className="t-tl ellipsis">{cat?.name ?? 'Not sorted'}</span>
          <span className="t-bm c-muted">{fmtDuration(s)} · {Math.round((s / (total || 1)) * 100)}% of the {period} · <span style={{ color: band.color }}>{band.name}</span></span>
        </div>
        {!isU && !readOnly && <Btn kind="tonal" icon="edit" onClick={() => nav(`/categories/${id}`)}>Edit</Btn>}
      </div>
      {subs.length > 0 && (
        <div className="col gap-4">
          <span className="t-ls c-muted">Inside</span>
          {subs.map(({ c, s: cs }) => (
            <div key={c.id} className="bd-row">
              <span className="cat-dot" style={{ background: c.color ?? bandOf(ratingOf(c.id, idx)).color }} />
              <span className="ellipsis">{c.name} <span className="t-bs c-faint t-num">{Math.round((cs / (s || 1)) * 100)}%</span></span>
              <span className="bar"><i style={{ width: `${Math.max(1.5, (cs / max) * 100)}%`, background: rateColor(ratingOf(c.id, idx)) }} /></span>
              <span className="t-num time">{fmtDuration(cs)}</span>
              <span />
            </div>
          ))}
        </div>
      )}
      {scope.apps && <div className="col gap-4">
        <span className="t-ls c-muted">Apps and sites</span>
        <div className="wl">
          {list.map((it) => (
            <button key={it.key} type="button" className="wl-row cd-row" onClick={() => onPick(it.key)}>
              <AppMark label={it.label} domain={it.domain} app={it.app} web={it.source === 'web'} size={26} />
              <span className="name"><span className="ellipsis">{it.label}</span><span className="t-bs c-faint t-num">{Math.round((it.seconds / (s || 1)) * 100)}%</span></span>
              <span className="time t-num">{fmtDuration(it.seconds)}</span>
              <span className="bar"><i style={{ width: `${Math.max(1.5, (it.seconds / max) * 100)}%`, background: rateColor(it.rating) }} /></span>
            </button>
          ))}
        </div>
      </div>}
    </div>
  )
}

/** Rating a category as seven named steps. */
export function WorthPicker({ value, onChange, inherited }: { value: number | null; onChange: (v: number) => void; inherited?: boolean }) {
  const cur = value == null ? null : bandOf(value).id
  return (
    <div className="col gap-8">
      <span className="t-ts">{RATING_ASK}</span>
      <div className="worth-steps" role="radiogroup">
        {STEPS.map((s) => (
          <button key={s.value} type="button" role="radio" aria-checked={cur === s.band.id} className={cx('state', cur === s.band.id && 'on', cur === s.band.id && inherited && 'inherit')}
            style={{ ['--c' as string]: s.band.color }} onClick={() => onChange(s.value)}>
            <i />{s.band.name}
          </button>
        ))}
      </div>
    </div>
  )
}

