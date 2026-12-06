// Where your time went: apps and sites (or categories) on the left, the one you pick on the right
// with what happened inside it: channels, communities, accounts and feeds, or window titles.
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store'
import { useLens } from '../lens'
import { useStrict } from '../strict'
import { supabase } from '../supabase'
import { isPhoneApp, type Category, type Device } from '../../../shared/model'
import type { Rule } from '../../../shared/rules'
import { socialSite } from '../../../shared/breakdown'
import { browserOfWindow, fmtDuration, groupOf, machineOf, pathOf, ratingOf, UNCATEGORIZED, bandOf, type CategoryIndex, type DayStats, type Item } from '../../../shared/stats'
import { BackgroundChoice, BlockMenu } from './apps'
import { SiteBreakdown } from '../report/breakdown'
import { deviceIcon, shortDevice } from '../report/parts'
import { AppMark } from '../ui/AppMark'
import { Icon } from '../ui/Icon'
import { Btn, Dialog, Field, Seg, cx } from '../ui/kit'
import { appColor, type ColorBy, type Locate } from './Timeline'
import { RATING_ASK, STEPS, WORTH, worthOf, type Worth } from './worth'

type Mode = 'items' | 'categories'

export function itemColor(it: Item, rank: number, colorBy: ColorBy) {
  return colorBy === 'apps' ? appColor(rank) : colorBy === 'worth' ? WORTH[worthOf(it.rating)].color : 'var(--primary)'
}

export function Where({ stats, selected, onSelect, colorBy, period = 'day', worth = null, onClearWorth, onLocate, onHover, sheet }: {
  stats: DayStats
  selected: string | null
  onSelect: (key: string | null) => void
  colorBy: ColorBy
  period?: 'day' | 'week' | 'month' | 'range'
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
  const { catIndex: idx, deviceMap, readOnly } = useLens()
  const nav = useNavigate()
  const [mode, setMode] = useState<Mode>('items')
  const [more, setMore] = useState(false)
  const all = stats.items
  const items = worth ? all.filter((it) => worthOf(it.rating) === worth) : all
  const total = stats.totalS || 1
  // Colours follow the rank among everything (as on the timeline), also while filtered.
  const rank = useMemo(() => new Map(all.map((it, i) => [it.key, i])), [all])
  // Keep a selection: the timeline picks items; categories mode picks "cat:<id>".
  const sel = selected ?? (sheet ? null : mode === 'items' ? items[0]?.key ?? null : null)
  const selItem = items.find((it) => it.key === sel)
  const selCat = sel?.startsWith('cat:') ? sel.slice(4) : null
  useEffect(() => { if (selected && !selected.startsWith('cat:')) setMode('items') }, [selected])
  useEffect(() => { if (worth) setMode('items') }, [worth])

  const limit = 12
  const shown = more ? items : items.slice(0, Math.max(limit, (rank.get(sel ?? '') ?? 0) + 1))
  const max = items[0]?.seconds || 1
  const cats = useMemo(() => categoryRows(stats, idx), [stats, idx])
  const firstCat = cats[0]?.id

  if (!all.length) return null
  return (
    <div className="where">
      <div className="where-list">
        <div className="card-head">
          <span className="t-tm">Where your time went</span>
          {worth && <button type="button" className="filter-chip state" onClick={onClearWorth}><i style={{ background: WORTH[worth].color }} />{WORTH[worth].label}<Icon name="close" size={16} /></button>}
          {mode === 'categories' && !readOnly && <button type="button" className="ibtn state sm" aria-label="Edit categories" data-tip="Edit categories" onClick={() => nav('/categories')}><Icon name="edit" /></button>}
          <Seg<Mode> value={mode} onChange={(m) => { setMode(m); onSelect(m === 'categories' && firstCat && !sheet ? `cat:${firstCat}` : null) }}
            items={[{ value: 'items', label: 'Apps' }, { value: 'categories', label: 'Categories' }]} />
        </div>
        {mode === 'items' ? (
          <div className="wl">
            {!items.length && <div className="t-bm c-muted" style={{ padding: 8 }}>Nothing here.</div>}
            {shown.map((it) => (
              <button key={it.key} type="button" className={cx('wl-row', it.key === sel && 'on')} onClick={() => onSelect(it.key)} aria-pressed={it.key === sel}
                onMouseEnter={() => onHover?.(it.key)} onMouseLeave={() => onHover?.(null)} onFocus={() => onHover?.(it.key)} onBlur={() => onHover?.(null)}>
                <AppMark label={it.label} domain={it.domain} app={it.app} web={it.source === 'web'} size={30} />
                <span className="name">
                  <span className="ellipsis">{it.label}</span>
                  <DeviceGlyphs item={it} devices={deviceMap} />
                </span>
                <span className="time t-num">{fmtDuration(it.seconds)}</span>
                <span className="bar"><i style={{ width: `${Math.max(1.5, (it.seconds / max) * 100)}%`, background: itemColor(it, rank.get(it.key) ?? -1, colorBy) }} /></span>
              </button>
            ))}
            {items.length > shown.length && <button type="button" className="wl-more" onClick={() => setMore(true)}>{items.length - shown.length} more</button>}
          </div>
        ) : (
          <div className="wl">
            {cats.map((c) => (
              <button key={c.id} type="button" className={cx('wl-row', `cat:${c.id}` === sel && 'on', c.depth > 0 && 'sub')} onClick={() => onSelect(`cat:${c.id}`)}>
                <span className="cat-dot" style={{ background: c.color }} />
                <span className="name"><span className="ellipsis">{c.name}</span></span>
                <span className="time t-num">{fmtDuration(c.seconds)}</span>
                <span className="bar"><i style={{ width: `${Math.max(1.5, (c.seconds / total) * 100)}%`, background: WORTH[worthOf(c.rating)].color }} /></span>
              </button>
            ))}
          </div>
        )}
      </div>
      {!sheet && (
        <div className="where-detail">
          {selItem ? <ItemDetail key={selItem.key} it={selItem} total={total} idx={idx} devices={deviceMap} period={period} onLocate={onLocate} readOnly={readOnly} />
            : selCat ? <CategoryDetail id={selCat} stats={stats} idx={idx} onPick={(k) => onSelect(k)} readOnly={readOnly} />
              : <div className="t-bm c-muted" style={{ padding: 8 }}>Pick something on the left.</div>}
        </div>
      )}
      {sheet && (selItem || selCat) && (
        <Dialog className="sheet-detail" close onClose={() => onSelect(null)}
          title={selItem ? <span className="row gap-12"><AppMark label={selItem.label} domain={selItem.domain} app={selItem.app} web={selItem.source === 'web'} size={32} /><span className="ellipsis">{selItem.label}</span></span>
            : idx.byId.get(selCat!)?.name ?? 'Not sorted'}>
          {selItem ? <ItemDetail key={selItem.key} it={selItem} total={total} idx={idx} devices={deviceMap} period={period} readOnly={readOnly} />
            : <CategoryDetail id={selCat!} stats={stats} idx={idx} onPick={(k) => onSelect(k)} readOnly={readOnly} />}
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

function ItemDetail({ it, total, idx, devices, period, onLocate, readOnly }: { it: Item; total: number; idx: CategoryIndex; devices: Map<string, Device>; period: string; onLocate?: (l: Locate | null) => void; readOnly?: boolean }) {
  const [sorting, setSorting] = useState(false)
  const [allTitles, setAllTitles] = useState(false)
  const site = it.pages?.length ? socialSite(it.domain) : null
  const titles = [...it.titles.entries()].filter(([t]) => t && t !== it.label).sort((a, b) => b[1] - a[1])
  const tmax = titles[0]?.[1] || 1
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
  const locate = (spans?: [number, number][]) => (spans?.length ? { onMouseEnter: () => onLocate?.({ key: it.key, spans }), onMouseLeave: () => onLocate?.(null) } : {})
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
            {rated ? <><span className="cat-dot" style={{ background: path[path.length - 1]?.color ?? band.color }} />{path.map((c) => c.name).join(' › ')}<span className="worth" style={{ color: band.color }}>{band.name}</span></> : 'Not sorted'}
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
      {site ? <SiteBreakdown site={site} pages={it.pages!} limit={10} onLocate={(spans) => onLocate?.(spans ? { key: it.key, spans } : null)} /> : titles.length > 0 ? (
        <div className="titles">
          {(allTitles ? titles.slice(0, 80) : titles.slice(0, 10)).map(([t, s]) => (
            <div key={t} className="tt" {...locate(it.spans?.get(t))}>
              <span className="ellipsis" title={t}>{t}</span>
              <span className="t-num">{fmtDuration(s)}</span>
              <span className="bar"><i style={{ width: `${Math.max(1.5, (s / tmax) * 100)}%` }} /></span>
            </div>
          ))}
          {titles.length > 10 && <button type="button" className="wl-more" onClick={() => setAllTitles(!allTitles)}>{allTitles ? 'Fewer' : `${titles.length - 10} more`}</button>}
        </div>
      ) : <div className="t-bm c-faint">No window or tab titles recorded.</div>}
      {sorting && <SortDialog it={it} onClose={() => setSorting(false)} />}
    </div>
  )
}

function CategoryDetail({ id, stats, idx, onPick, readOnly }: { id: string; stats: DayStats; idx: CategoryIndex; onPick: (key: string) => void; readOnly?: boolean }) {
  const nav = useNavigate()
  const isU = id === UNCATEGORIZED
  const cat = idx.byId.get(id)
  const inside = (it: Item) => (isU ? it.categoryId === UNCATEGORIZED : pathOf(it.categoryId, idx).some((c) => c.id === id))
  const list = stats.items.filter(inside)
  const s = stats.byCategory.get(id) ?? 0
  const band = bandOf(ratingOf(id, idx))
  return (
    <div className="detail">
      <div className="detail-head">
        <span className="appmark" style={{ width: 44, height: 44, borderRadius: 12 }}><span className="cat-dot" style={{ width: 16, height: 16, background: cat?.color ?? 'var(--outline-variant)' }} /></span>
        <div className="col grow" style={{ minWidth: 0 }}>
          <span className="t-tl ellipsis">{cat?.name ?? 'Not sorted'}</span>
          <span className="t-bm c-muted">{fmtDuration(s)}{!isU && <> · <span style={{ color: band.color }}>{band.name}</span></>}</span>
        </div>
        {!isU && !readOnly && <button type="button" className="ibtn state sm" aria-label="Edit category" data-tip="Edit" onClick={() => nav(`/categories/${id}`)}><Icon name="edit" /></button>}
      </div>
      <div className="wl">
        {list.map((it) => (
          <button key={it.key} type="button" className="wl-row" onClick={() => onPick(it.key)}>
            <AppMark label={it.label} domain={it.domain} app={it.app} web={it.source === 'web'} size={26} />
            <span className="name"><span className="ellipsis">{it.label}</span></span>
            <span className="time t-num">{fmtDuration(it.seconds)}</span>
          </button>
        ))}
      </div>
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

