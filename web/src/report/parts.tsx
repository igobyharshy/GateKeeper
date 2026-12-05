import { SiteBreakdown } from './breakdown'
import { socialSite } from '../../../shared/breakdown'
import { useState, type ReactNode } from 'react'
import type { Device } from '../../../shared/model'
import { bandOf, fmtDuration, groupOf, pathOf, ratingOf, UNCATEGORIZED, type CategoryIndex, type DayStats, type Item, type Stars as StarsN } from '../../../shared/stats'
import { Icon, type IconName } from '../ui/Icon'
import { cx, Stars, Tabs } from '../ui/kit'

export function deviceIcon(kind?: string): IconName {
  if (kind === 'android') return 'phone'
  if (kind === 'chrome' || kind === 'firefox' || kind === 'edge') return 'web'
  return 'pc'
}

export function shortDevice(d?: Device): string {
  if (!d) return 'Device'
  if (d.browser_name) return d.browser_name
  return d.name.replace(/ on (Windows|Linux|macOS|Android)$/, '').replace(/^[^ ]+'s /, '')
}

/** Phones and computers; browsers linked to a computer are listed under it, not as devices. */
export function machinesOf(devices: Device[]): { machine: Device; browsers: Device[] }[] {
  const ids = new Set(devices.map((d) => d.id))
  const top = devices.filter((d) => !(d.parent_id && ids.has(d.parent_id)))
  return top.map((m) => ({ machine: m, browsers: devices.filter((d) => d.parent_id === m.id) }))
}

/** "Apps 2h 20m · Vivaldi 2h 12m · Chrome 1h 25m" for a computer with browsers. */
export function machineParts(m: { machine: Device; browsers: Device[] }, stats: DayStats): string {
  if (m.browsers.length === 0) return m.machine.kind === 'android' ? 'Phone' : m.machine.kind === 'windows' ? 'Apps and windows' : 'Websites'
  const parts = [{ label: 'Apps', s: stats.byDevice.get(m.machine.id) ?? 0 }, ...m.browsers.map((b) => ({ label: shortDevice(b), s: stats.byDevice.get(b.id) ?? 0 }))]
  return parts.filter((p) => p.s >= 60).map((p) => `${p.label} ${fmtDuration(p.s)}`).join(' · ')
}

/** Phone / PC tag next to an app, so "All devices" shows where time went. */
export function DeviceTags({ item, devices }: { item: Item; devices: Map<string, Device> }) {
  const groups = new Set([...item.devices.keys()].map((id) => groupOf(devices.get(id)?.kind)))
  return (
    <>
      {[...groups].map((g) => (
        <span key={g} className={`dev-tag ${g}`} title={g === 'phone' ? 'Phone' : 'PC'}>
          <Icon name={g === 'phone' ? 'phone' : 'pc'} />{g === 'phone' ? 'Phone' : 'PC'}
        </span>
      ))}
    </>
  )
}

export function RatingChip({ rating, label }: { rating: number; label?: string }) {
  const b = bandOf(rating)
  return <span className="rating-chip" title={`Rated ${rating}/10`}><i style={{ background: b.color }} />{label ?? b.name}</span>
}

export function CategoryLabel({ id, idx }: { id: string; idx: CategoryIndex }) {
  if (id === UNCATEGORIZED) return <span className="t-bs c-faint">Uncategorized</span>
  return <span className="t-bs c-muted ellipsis">{pathOf(id, idx).map((c) => c.name).join(' › ')}</span>
}

function initial(label: string) {
  return label.replace(/^www\./, '').charAt(0).toUpperCase()
}

/** Top apps and sites, with device tags, category and (tap) the titles inside. */
export function UsageList({ items, total, devices, idx, limit = 8, showDevices = true, emptyText = 'Nothing here yet.' }: {
  items: Item[]; total: number; devices: Map<string, Device>; idx: CategoryIndex; limit?: number; showDevices?: boolean; emptyText?: string
}) {
  const [open, setOpen] = useState<string | null>(null)
  const [all, setAll] = useState(false)
  if (!items.length) return <div className="t-bm c-muted" style={{ padding: 8 }}>{emptyText}</div>
  const shown = all ? items : items.slice(0, limit)
  return (
    <div className="col">
      {shown.map((it) => {
        const color = it.categoryId === UNCATEGORIZED ? 'var(--outline-variant)' : bandOf(it.rating).color
        const titles = [...it.titles.entries()].sort((a, b) => b[1] - a[1])
        const site = it.pages?.length ? socialSite(it.domain) : null
        const isOpen = open === it.key
        return (
          <div key={it.key}>
            <button type="button" className={cx('usage-row', titles.length > 0 && 'click')} onClick={() => titles.length && setOpen(isOpen ? null : it.key)} aria-expanded={isOpen}>
              <span className="lead-icon sm">{it.source === 'web' ? <Icon name="web" /> : initial(it.label)}</span>
              <span className="name">
                <span className="t-bl">{it.label}</span>
                {showDevices && <DeviceTags item={it} devices={devices} />}
              </span>
              <span className="time">{fmtDuration(it.seconds)}<span className="c-faint t-bs"> · {Math.round((it.seconds / (total || 1)) * 100)}%</span></span>
              <span className="bar" title="Share of the time shown here"><i style={{ width: `${Math.max(1, (it.seconds / (total || 1)) * 100)}%`, background: color }} /></span>
            </button>
            {isOpen && (
              <div className="usage-sub">
                <CategoryLabel id={it.categoryId} idx={idx} />
                {site ? <SiteBreakdown site={site} pages={it.pages!} /> : (
                  <>
                    {titles.slice(0, 12).map(([t, s]) => <div key={t} className="t"><span title={t}>{t}</span><span className="t-num">{fmtDuration(s)}</span></div>)}
                    {titles.length > 12 && <div className="t-bs c-faint">and {titles.length - 12} more</div>}
                  </>
                )}
              </div>
            )}
          </div>
        )
      })}
      {items.length > limit && (
        <button type="button" className="btn text" style={{ alignSelf: 'flex-start', marginTop: 4 }} onClick={() => setAll(!all)}>
          {all ? 'Show less' : `Show all ${items.length}`}
        </button>
      )}
    </div>
  )
}

/** What exactly: the window and tab titles that took the most time (videos, threads, files). */
export function TopTitles({ stats, idx, limit = 10 }: { stats: DayStats; idx: CategoryIndex; limit?: number }) {
  const total = stats.totalS || 1
  const [all, setAll] = useState(false)
  const list = stats.items
    .flatMap((it) => [...it.titles.entries()].map(([t, s]) => ({ t, s, it })))
    .filter((x) => x.t.length > 1)
    .sort((a, b) => b.s - a.s)
  if (!list.length) return <div className="t-bm c-muted" style={{ padding: 8 }}>No titles yet. The Windows app and the browser extension record window and tab titles.</div>
  const shown = all ? list.slice(0, 60) : list.slice(0, limit)
  return (
    <div className="col">
      {shown.map((x, i) => (
        <div key={i} className="usage-row">
          <span className="lead-icon sm">{x.it.source === 'web' ? <Icon name="web" /> : initial(x.it.label)}</span>
          <span className="name"><span className="t-bl" title={x.t}>{x.t}</span>{x.it.label !== x.t && <span className="t-bs c-faint ellipsis">{x.it.label}</span>}</span>
          <span className="time">{fmtDuration(x.s)}<span className="c-faint t-bs"> · {Math.round((x.s / total) * 100)}%</span></span>
          <span className="bar" title="Share of the time shown here"><i style={{ width: `${Math.max(1, (x.s / total) * 100)}%`, background: x.it.categoryId === UNCATEGORIZED ? 'var(--outline-variant)' : bandOf(ratingOf(x.it.categoryId, idx)).color }} /></span>
        </div>
      ))}
      {list.length > limit && <button type="button" className="btn text" style={{ alignSelf: 'flex-start' }} onClick={() => setAll(!all)}>{all ? 'Show less' : 'Show more'}</button>}
    </div>
  )
}

/** Category tree with time, ActivityWatch-style, colour by your rating. */
export function CategoryBreakdown({ stats, idx }: { stats: DayStats; idx: CategoryIndex }) {
  const [open, setOpen] = useState<Set<string>>(new Set())
  const total = stats.totalS || 1
  const node = (id: string, name: string, color: string, depth: number): ReactNode => {
    const s = stats.byCategory.get(id) ?? 0
    if (!s) return null
    const kids = (idx.children.get(id) ?? []).filter((c) => (stats.byCategory.get(c.id) ?? 0) > 0)
    const isOpen = open.has(id)
    return (
      <div key={id}>
        <button type="button" className="usage-row click" style={{ paddingLeft: 8 + depth * 20 }} onClick={() => {
          if (!kids.length) return
          const n = new Set(open)
          if (isOpen) n.delete(id)
          else n.add(id)
          setOpen(n)
        }}>
          <span className="lead-icon sm" style={{ background: 'transparent' }}>{kids.length ? <Icon name={isOpen ? 'chevDown' : 'chevRight'} /> : <span className="dot" style={{ background: color }} />}</span>
          <span className="name"><span className="t-bl">{name}</span>{id !== UNCATEGORIZED && <RatingChip rating={ratingOf(id, idx)} />}</span>
          <span className="time">{fmtDuration(s)}<span className="c-faint t-bs"> · {Math.round((s / total) * 100)}%</span></span>
          <span className="bar"><i style={{ width: `${(s / total) * 100}%`, background: color }} /></span>
        </button>
        {isOpen && kids.sort((a, b) => (stats.byCategory.get(b.id) ?? 0) - (stats.byCategory.get(a.id) ?? 0)).map((k) => node(k.id, k.name, k.color ?? bandOf(ratingOf(k.id, idx)).color, depth + 1))}
      </div>
    )
  }
  const tops = (idx.children.get(null) ?? []).slice().sort((a, b) => (stats.byCategory.get(b.id) ?? 0) - (stats.byCategory.get(a.id) ?? 0))
  return (
    <div className="col">
      {tops.map((c) => node(c.id, c.name, c.color ?? bandOf(ratingOf(c.id, idx)).color, 0))}
      {node(UNCATEGORIZED, 'Uncategorized', 'var(--outline-variant)', 0)}
    </div>
  )
}

/** Time split by rating band as one bar. */
export function RatingSplit({ stats }: { stats: DayStats }) {
  const total = stats.totalS || 1
  return (
    <div className="split" aria-label="Time by rating">
      {stats.byRating.map((s, r) => (s > 0 ? <i key={r} style={{ width: `${(s / total) * 100}%`, background: bandOf(r).color }} title={`${bandOf(r).name} (${r}/10) · ${fmtDuration(s)}`} /> : null))}
    </div>
  )
}

export function DeviceTabs({ devices, value, onChange, stats }: { devices: Device[]; value: string; onChange: (v: string) => void; stats?: DayStats }) {
  const used = machinesOf(devices).map((m) => m.machine).filter((d) => !stats || (stats.byMachine.get(d.id) ?? 0) >= 60)
  return (
    <Tabs
      value={value}
      onChange={onChange}
      items={[
        { value: 'all', label: <span className="row gap-6"><Icon name="devices" size={18} />All devices</span> },
        ...used.map((d) => ({ value: d.id, label: <span className="row gap-6"><Icon name={deviceIcon(d.kind)} size={18} />{shortDevice(d)}{stats && <span className="c-faint">{fmtDuration(stats.byMachine.get(d.id) ?? 0)}</span>}</span> })),
      ]}
    />
  )
}

export function StarLine({ stars, score, size = 18 }: { stars: StarsN | null; score?: number; size?: number }) {
  return (
    <span className="row gap-8">
      <Stars n={stars} size={size} />
      {score != null && <span className="t-bs c-muted">{score}/100</span>}
    </span>
  )
}

export function Trend({ now, before, lowerIsBetter = true }: { now: number; before: number; lowerIsBetter?: boolean }) {
  if (!before || !now) return null
  const pct = Math.round(((now - before) / before) * 100)
  if (Math.abs(pct) < 3) return <span className="trend"><Icon name="flat" />same</span>
  const better = lowerIsBetter ? pct < 0 : pct > 0
  return <span className={`trend ${better ? 'better' : 'worse'}`}><Icon name={pct > 0 ? 'up' : 'down'} />{Math.abs(pct)}%</span>
}
