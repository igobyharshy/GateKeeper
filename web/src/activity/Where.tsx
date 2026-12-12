// Where your time went: apps and sites (or categories) on the left, the one you pick on the right
// with what happened inside it: channels, communities, accounts and feeds, or window titles.
import { createContext, useContext, useEffect, useMemo, useState, type ComponentType, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store'
import { useLens } from '../lens'
import { useStrict } from '../strict'
import { supabase } from '../supabase'
import { isPhoneApp, type Category, type Device } from '../../../shared/model'
import type { Rule } from '../../../shared/rules'
import { appSiteOf, socialSite } from '../../../shared/breakdown'
import { browserOfWindow, fmtDuration, groupOf, isPhoneBrowser, machineOf, pathOf, ratingOf, searchItems, UNCATEGORIZED, bandOf, type CategoryIndex, type DayStats, type Item } from '../../../shared/stats'
import { BackgroundChoice, BlockMenu } from './apps'
import { SiteBreakdown } from '../report/breakdown'
import { deviceIcon, shortDevice } from '../report/parts'
import { AppMark } from '../ui/AppMark'
import { Icon } from '../ui/Icon'
import { Btn, Dialog, Field, IBtn, Seg, cx } from '../ui/kit'
import { appColor, type ColorBy, type Locate } from './Timeline'
import { RATING_ASK, STEPS, WORTH, worthOf, type Worth } from './worth'

type Mode = 'items' | 'categories'

/** What an app's detail is given (exported for the /dev/app variations, F-009). */
export interface DetailProps {
  it: Item; stats: DayStats; total: number; period: 'day' | 'week' | 'month' | 'range'; periodStart?: string; readOnly?: boolean; onClose: () => void
}
/** The dev pages put an app detail variation here (a full-height sheet of its own); the Dashboard leaves it empty. */
export const DetailSlot = createContext<ComponentType<DetailProps> | null>(null)

export function itemColor(it: Item, rank: number, colorBy: ColorBy) {
  return colorBy === 'apps' ? appColor(rank) : colorBy === 'worth' ? WORTH[worthOf(it.rating)].color : 'var(--primary)'
}

export function Where({ stats, selected, onSelect, colorBy, period = 'day', periodStart, worth = null, onClearWorth, onLocate, onHover, sheet }: {
  stats: DayStats
  selected: string | null
  onSelect: (key: string | null) => void
  colorBy: ColorBy
  period?: 'day' | 'week' | 'month' | 'range'
  /** The period's first day (the app detail variations read its history from it). */
  periodStart?: string
  /** Only what's rated this way (from the summary's Well spent / Neutral / Wasted). */
  worth?: Worth | null
  onClearWorth?: () => void
  /** Hovering something inside the picked item: show where it was on the timeline. */
  onLocate?: (l: Locate | null) => void
  /** Hovering an item in the list: show where it was on the timeline. */
  onHover?: (key: string | null) => void
  /** Phones: the list only; what you tap opens in a sheet. */
  sheet?: boolean
}) {
  const { catIndex: idx, deviceMap, readOnly, scope, name } = useLens()
  const Slot = useContext(DetailSlot)
  // A partner shows apps, categories or both (Build 29).
  const [mode, setMode] = useState<Mode>(scope.apps ? 'items' : 'categories')
  const [more, setMore] = useState(false)
  // Most time first, or the latest first: what's happening now (Build 31).
  const [sort, setSort] = useState<'time' | 'latest'>('time')
  // A word to look for in names, titles, addresses and channels (null = closed).
  const [q, setQ] = useState<string | null>(null)
  const all = stats.items
  const query = q?.trim() ?? ''
  const found = useMemo(() => (query ? searchItems(all, query) : null), [all, query])
  const pool = found ?? (worth ? all.filter((it) => worthOf(it.rating) === worth) : all)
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
  useEffect(() => { if (worth && scope.apps) setMode('items') }, [worth]) // eslint-disable-line react-hooks/exhaustive-deps

  const limit = 12
  const at = items.findIndex((it) => it.key === sel)
  const shown = more ? items : items.slice(0, Math.max(limit, at + 1))
  const max = Math.max(1, ...items.map((it) => it.seconds))
  const multiDay = period !== 'day'
  const when = (ms?: number) => (ms ? new Date(ms).toLocaleString([], multiDay ? { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' } : { hour: 'numeric', minute: '2-digit' }) : '')

  if (!all.length || (!scope.apps && !scope.categories)) return null
  return (
    <div className="where">
      <div className="where-list">
        {sheet ? (
          <>
            {/* Phones: the title and Apps / Categories on one line; under it one bar that never changes
                place: the order on the left (it says which), search on the right, or the search field. */}
            <div className="card-head where-head">
              <span className="t-tm">{readOnly ? `Where ${name?.trim() ? `${name.trim()}’s` : 'their'} time went` : 'Where your time went'}</span>
              {scope.apps && scope.categories && <Seg<Mode> value={mode} onChange={(m) => { setMode(m); setQ(null); onSelect(null) }}
                items={[{ value: 'items', label: 'Apps' }, { value: 'categories', label: 'Categories' }]} />}
            </div>
            {worth && <button type="button" className="filter-chip state where-filter" onClick={onClearWorth}><i style={{ background: WORTH[worth].color }} />{WORTH[worth].label}<Icon name="close" size={16} /></button>}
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
          </>
        ) : (<>
        <div className="card-head">
          <span className="t-tm">{readOnly ? `Where ${name?.trim() ? `${name.trim()}’s` : 'their'} time went` : 'Where your time went'}</span>
          {worth && <button type="button" className="filter-chip state" onClick={onClearWorth}><i style={{ background: WORTH[worth].color }} />{WORTH[worth].label}<Icon name="close" size={16} /></button>}
          {scope.apps && scope.categories && q === null && <Seg<Mode> value={mode} onChange={(m) => { setMode(m); onSelect(m === 'categories' && firstCat && !sheet ? `cat:${firstCat}` : null) }}
            items={[{ value: 'items', label: 'Apps' }, { value: 'categories', label: 'Categories' }]} />}
          {scope.apps && mode === 'items' && (
            <span className="where-tools">
              <IBtn icon="sort" label={sort === 'latest' ? 'Latest first (tap for most time)' : 'Most time first (tap for latest)'} className={cx(sort === 'latest' && 'on')} onClick={() => setSort(sort === 'latest' ? 'time' : 'latest')} />
              {q === null && <IBtn icon="search" label="Search" onClick={() => setQ('')} />}
            </span>
          )}
        </div>
        {q !== null && mode === 'items' && (
          <div className="where-search">
            <Icon name="search" size={20} className="c-muted" />
            <input autoFocus value={q} onChange={(e) => { setQ(e.target.value); setMore(false) }} placeholder="Search titles, sites, channels…" aria-label="Search" onKeyDown={(e) => e.key === 'Escape' && setQ(null)} />
            {query && <span className="t-bs c-muted t-num">{fmtDuration(foundS)}</span>}
            <IBtn icon="close" label="Close search" onClick={() => setQ(null)} />
          </div>
        )}
        {sort === 'latest' && mode === 'items' && <span className="t-bs c-muted where-note">Latest first</span>}
        </>)}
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
      {!sheet && (
        <div className="where-detail">
          {selItem ? <ItemDetail key={selItem.key} it={selItem} total={total} idx={idx} devices={deviceMap} period={period} onLocate={onLocate} readOnly={readOnly} latest={sort === 'latest' ? when : undefined} />
            : selCat ? <CategoryDetail id={selCat} stats={stats} idx={idx} onPick={(k) => onSelect(k)} readOnly={readOnly} total={total} period={period} />
              : <div className="t-bm c-muted" style={{ padding: 8 }}>Pick something on the left.</div>}
        </div>
      )}
      {sheet && selItem && Slot && <Slot it={selItem} stats={stats} total={total} period={period} periodStart={periodStart} readOnly={readOnly} onClose={() => onSelect(null)} />}
      {sheet && (selItem || selCat) && !(selItem && Slot) && (
        <Dialog className="sheet-detail" close onClose={() => onSelect(null)}
          title={selItem ? <span className="row gap-12"><AppMark label={selItem.label} domain={selItem.domain} app={selItem.app} web={selItem.source === 'web'} size={32} /><span className="ellipsis">{selItem.label}</span></span>
            : idx.byId.get(selCat!)?.name ?? 'Not sorted'}>
          {selItem ? <ItemDetail key={selItem.key} it={selItem} total={total} idx={idx} devices={deviceMap} period={period} readOnly={readOnly} latest={sort === 'latest' ? when : undefined} />
            : <CategoryDetail id={selCat!} stats={stats} idx={idx} onPick={(k) => onSelect(k)} readOnly={readOnly} total={total} period={period} />}
        </Dialog>
      )}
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
function ItemDetail({ it, total, idx, devices, period, onLocate, readOnly, latest }: { it: Item; total: number; idx: CategoryIndex; devices: Map<string, Device>; period: string; onLocate?: (l: Locate | null) => void; readOnly?: boolean; latest?: (ms?: number) => string }) {
  const { scope } = useLens()
  const [sorting, setSorting] = useState(false)
  const byMachine = new Map<string, number>()
  for (const [id, s] of it.devices) { const m = machineOf(id, devices); byMachine.set(m, (byMachine.get(m) ?? 0) + s) }
  const rated = it.categoryId !== UNCATEGORIZED
  const path = rated ? pathOf(it.categoryId, idx) : []
  // On a computer: an app can be blocked by a profile and counted in the background; a site can be blocked.
  const onPc = [...it.devices.keys()].some((id) => devices.get(machineOf(id, devices))?.kind === 'windows')
  const exe = onPc && it.source !== 'web' && /\.exe$|^uwp:/.test(it.app) && !browserOfWindow(it.app) ? it.app.toLowerCase() : null
  // On a phone: its apps can be blocked by a profile too (Build 26).
  const onPhone = [...it.devices.keys()].some((id) => devices.get(machineOf(id, devices))?.kind === 'android')
  const pkg = onPhone && it.source === 'app' && isPhoneApp(it.app) ? it.app : null
  const block: Rule | null = it.source === 'web' && it.domain ? { field: 'domain', op: 'equals', value: it.domain }
    : exe ? { field: 'app', op: 'equals', value: exe, label: it.label }
      : pkg ? { field: 'app', op: 'equals', value: pkg, label: it.label } : null
  const band = bandOf(it.rating)
  // Leaving the item (or the whole detail) stops showing where something was.
  useEffect(() => () => onLocate?.(null), [it.key]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="detail" onMouseLeave={() => onLocate?.(null)}>
      <div className="detail-head">
        <AppMark label={it.label} domain={it.domain} app={it.app} web={it.source === 'web'} size={44} />
        <div className="col grow" style={{ minWidth: 0 }}>
          <span className="t-tl ellipsis">{it.label}</span>
          <span className="t-bm c-muted">{fmtDuration(it.seconds)} · {Math.round((it.seconds / total) * 100)}% of the {period}</span>
        </div>
        {it.source === 'web' && it.domain && <a className="ibtn state sm" href={`https://${it.domain}`} target="_blank" rel="noreferrer" aria-label={`Open ${it.domain}`} data-tip="Open site"><Icon name="open" /></a>}
      </div>
      <div className="detail-meta">
        {readOnly ? (
          <span className={cx('cat-pill', !rated && 'unsorted')}>
            {rated && scope.categories ? <><span className="cat-dot" style={{ background: path[path.length - 1]?.color ?? band.color }} />{path.map((c) => c.name).join(' › ')}<span className="worth" style={{ color: band.color }}>{band.name}</span></>
              : rated ? <><span className="cat-dot" style={{ background: band.color }} /><span style={{ color: band.color }}>{band.name}</span></> : 'Not sorted'}
          </span>
        ) : (
          <button type="button" className={cx('cat-pill state', !rated && 'unsorted')} onClick={() => setSorting(true)}>
            {rated ? <><span className="cat-dot" style={{ background: path[path.length - 1]?.color ?? band.color }} />{path.map((c) => c.name).join(' › ')}<span className="worth" style={{ color: band.color }}>{band.name}</span></>
              : <><Icon name="add" size={16} />Add to a category</>}
          </button>
        )}
        {block && !readOnly && <BlockMenu rule={block} label={it.label} />}
        {byMachine.size > 1 && [...byMachine.entries()].sort((a, b) => b[1] - a[1]).map(([id, s]) => (
          <span key={id} className="dev-pill"><Icon name={deviceIcon(devices.get(id)?.kind)} size={14} />{shortDevice(devices.get(id))} {fmtDuration(s)}</span>
        ))}
      </div>
      {exe && !readOnly && <BackgroundChoice app={exe} name={it.label} />}
      <InsideApp it={it} latest={latest} onLocate={onLocate} />
      {sorting && <SortDialog it={it} onClose={() => setSorting(false)} />}
    </div>
  )
}

/**
 * What happened inside an app or site: its channels, communities and feeds (SiteBreakdown), or its
 * window titles, each with its time. Nothing for a partner who doesn't share titles.
 */
/** True when InsideApp has something to show (titles or pages, and a scope that shares them). */
export function hasInside(it: Item, titlesShared: boolean): boolean {
  return titlesShared && (!!it.pages?.length || [...it.titles.keys()].some((t) => t && t !== it.label))
}

export function InsideApp({ it, latest, onLocate, limit = 10 }: { it: Item; latest?: (ms?: number) => string; onLocate?: (l: Locate | null) => void; limit?: number }) {
  const { scope } = useLens()
  const [allTitles, setAllTitles] = useState(false)
  const site = it.pages?.length ? socialSite(it.domain) ?? (it.source === 'app' ? appSiteOf(it.app, isPhoneBrowser(it.app)) : null) : null
  const lastOf = (t: string) => Math.max(0, ...(it.spans?.get(t) ?? []).map((x) => x[1]))
  const titles = [...it.titles.entries()].filter(([t]) => t && t !== it.label)
    .sort(latest ? (a, b) => lastOf(b[0]) - lastOf(a[0]) : (a, b) => b[1] - a[1])
  const tmax = Math.max(1, ...titles.map((x) => x[1]))
  const locate = (spans?: [number, number][]) => (spans?.length ? { onMouseEnter: () => onLocate?.({ key: it.key, spans }), onMouseLeave: () => onLocate?.(null) } : {})
  if (!scope.titles) return null
  if (site) return <SiteBreakdown site={site} pages={it.pages!} limit={limit} latest={latest} onLocate={(spans) => onLocate?.(spans ? { key: it.key, spans } : null)} />
  if (!titles.length) return null
  return (
    <div className="titles">
      {(allTitles ? titles.slice(0, 80) : titles.slice(0, limit)).map(([t, s]) => (
        <div key={t} className="tt" {...locate(it.spans?.get(t))}>
          <span className="ellipsis" title={t}>{t}</span>
          <span className="t-num">{latest && lastOf(t) > 0 && <span className="c-faint last-in">{latest(lastOf(t))}</span>}{fmtDuration(s)}</span>
          <span className="bar"><i style={{ width: `${Math.max(1.5, (s / tmax) * 100)}%` }} /></span>
        </div>
      ))}
      {titles.length > limit && <button type="button" className="wl-more" onClick={() => setAllTitles(!allTitles)}>{allTitles ? 'Fewer' : `${titles.length - limit} more`}</button>}
    </div>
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
          <span className="bar"><i style={{ width: `${Math.max(1.5, (secs / total) * 100)}%`, background: WORTH[worthOf(rating)].color }} /></span>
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

/** A category: how much, how it's rated, and what's in it, broken down. Edit it from here. */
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
              <span className="bar"><i style={{ width: `${Math.max(1.5, (cs / max) * 100)}%`, background: WORTH[worthOf(ratingOf(c.id, idx))].color }} /></span>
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
              <span className="bar"><i style={{ width: `${Math.max(1.5, (it.seconds / max) * 100)}%`, background: WORTH[worthOf(it.rating)].color }} /></span>
            </button>
          ))}
        </div>
      </div>}
    </div>
  )
}

const NEW_COLORS = ['#0b57d0', '#e8710a', '#2e7d32', '#c2185b', '#6750a4', '#00796b', '#c49000', '#c62828', '#495d92', '#7a5a2e']

/** Put an app or site in a category (or a new one), and say how it's worth. One tap, no rule editor. */
function SortDialog({ it, onClose }: { it: Item; onClose: () => void }) {
  const { categories, catIndex, reload, toast } = useStore()
  const { locked } = useStrict()
  const flat = useMemo(() => {
    const out: { c: Category; depth: number }[] = []
    const walk = (p: string | null, depth: number) => (catIndex.children.get(p) ?? []).forEach((c) => { out.push({ c, depth }); walk(c.id, depth + 1) })
    walk(null, 0)
    return out
  }, [catIndex])
  const [pick, setPick] = useState<string>(it.categoryId === UNCATEGORIZED ? (flat.length ? '' : 'new') : it.categoryId)
  const [name, setName] = useState('')
  const [rating, setRating] = useState(5)
  const [busy, setBusy] = useState(false)

  const rules: Rule[] = it.source === 'web' && it.domain
    ? [{ field: 'domain', op: 'equals', value: it.domain }]
    : [{ field: 'app', op: 'equals', value: it.label }, ...(it.app.toLowerCase() !== it.label.toLowerCase() ? [{ field: 'app' as const, op: 'equals' as const, value: it.app }] : [])]
  const same = (a: Rule, b: Rule) => a.field === b.field && a.op === b.op && a.value.toLowerCase() === b.value.toLowerCase() && !(a.and?.length)

  const save = async () => {
    setBusy(true)
    try {
      let target = pick
      if (pick === 'new') {
        const row = { name: name.trim() || it.label, rating, color: NEW_COLORS[categories.length % NEW_COLORS.length], parent_id: null, rules, position: catIndex.children.get(null)?.length ?? 0 }
        const r = await supabase.from('categories').insert(row).select('id').single()
        if (r.error) throw new Error(r.error.message)
        target = (r.data as { id: string }).id
      } else {
        const c = categories.find((x) => x.id === pick)!
        const next = [...c.rules, ...rules.filter((r) => !c.rules.some((x) => same(x, r)))]
        if (next.length !== c.rules.length) {
          const r = await supabase.from('categories').update({ rules: next }).eq('id', c.id)
          if (r.error) throw new Error(r.error.message)
        }
      }
      // The same rule elsewhere would compete with this one.
      for (const c of categories) {
        if (c.id === target || !c.rules.some((x) => rules.some((r) => same(x, r)))) continue
        const r = await supabase.from('categories').update({ rules: c.rules.filter((x) => !rules.some((r) => same(x, r))) }).eq('id', c.id)
        if (r.error) throw new Error(r.error.message)
      }
      await reload()
      toast(`${it.label} → ${pick === 'new' ? name.trim() || it.label : categories.find((x) => x.id === target)?.name}`)
      onClose()
    } catch (e) {
      toast(locked ? 'Strict Mode is locked. Unlock it to move things between categories.' : String((e as Error).message))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog title={<span className="row gap-12"><AppMark label={it.label} domain={it.domain} app={it.app} web={it.source === 'web'} size={32} />{it.label}</span>} onClose={onClose} width={460}
      actions={<><Btn kind="text" onClick={onClose}>Cancel</Btn><Btn onClick={save} disabled={busy || !pick || (pick === 'new' && !name.trim())}>Save</Btn></>}>
      <div className="sort-list">
        {flat.map(({ c, depth }) => {
          const b = bandOf(ratingOf(c.id, catIndex))
          return (
            <button key={c.id} type="button" className={cx('sort-row state', pick === c.id && 'on')} style={{ paddingLeft: 12 + depth * 20 }} onClick={() => setPick(c.id)} aria-pressed={pick === c.id}>
              <span className="cat-dot" style={{ background: c.color ?? b.color }} />
              <span className="grow ellipsis">{c.name}</span>
              <span className="t-bs" style={{ color: b.color }}>{b.name}</span>
              {pick === c.id && <Icon name="check" size={18} />}
            </button>
          )
        })}
        <button type="button" className={cx('sort-row state', pick === 'new' && 'on')} onClick={() => setPick('new')} aria-pressed={pick === 'new'}>
          <Icon name="add" size={18} /><span className="grow">New category</span>
        </button>
      </div>
      {pick === 'new' && (
        <div className="col gap-12">
          <Field label="Name" value={name} onChange={setName} autoFocus />
          <WorthPicker value={rating} onChange={setRating} />
        </div>
      )}
    </Dialog>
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

