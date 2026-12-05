// The day in order: one lane per computer or phone, every app and site where it happened.
// Coloured by app (the top ones get their own colour) or by how you rated the time.
import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Device } from '../../../shared/model'
import { fmtDuration, makeCategorizer, pathOf, prettyApp, ratingOf, UNCATEGORIZED, type CategoryIndex, type Item } from '../../../shared/stats'
import { evRow, laneOf, type Activity, type Ev } from '../../../shared/overlap'
import { deviceIcon, shortDevice } from '../report/parts'
import { Icon } from '../ui/Icon'
import { cx } from '../ui/kit'
import { WORTH, worthOf } from './worth'

export type ColorBy = 'apps' | 'worth' | 'plain'
export const TOP_COLORS = 8

export function itemKeyOf(e: Pick<Ev, 'source' | 'domain' | 'app' | 'app_name'>): string {
  return e.source === 'web' ? `web:${e.domain}` : `app:${prettyApp(e.app, e.app_name).toLowerCase()}`
}

/** Colour for an item in "apps" mode: its rank among the day's top items. */
export function appColor(rank: number): string {
  return rank >= 0 && rank < TOP_COLORS ? `var(--tl-${rank + 1})` : 'var(--tl-other)'
}

interface Block {
  key: string
  start: number
  end: number
  label: string
  title: string
  cat: string
  color: string
}

const HOUR = 3600_000

function clock(ms: number) {
  return new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

export function Timeline({ act, items, idx, devices, dayStartMs, isToday, colorBy, selected, onSelect }: {
  act: Activity
  items: Item[]
  idx: CategoryIndex
  devices: Map<string, Device>
  dayStartMs: number
  isToday: boolean
  colorBy: ColorBy
  selected: string | null
  onSelect: (key: string | null) => void
}) {
  const [tip, setTip] = useState<{ b: Block; x: number; y: number } | null>(null)
  const rank = useMemo(() => new Map(items.map((it, i) => [it.key, i])), [items])

  const { lanes, from, to } = useMemo(() => {
    const cat = makeCategorizer(idx)
    const byLane = new Map<string, Block[]>()
    let lo = Infinity
    let hi = -Infinity
    // Pieces are already one thing at a time per machine (shared/overlap.ts).
    for (const p of act.pieces) {
      const e = act.events[p.i]
      const key = itemKeyOf(e)
      const c = cat(evRow(e))
      const color = colorBy === 'worth' ? WORTH[worthOf(ratingOf(c, idx))].color : appColor(rank.get(key) ?? -1)
      // Apps counted in the background get a lane of their own under their computer.
      const lane = laneOf(e, act.machine)
      const list = byLane.get(lane) ?? []
      list.push({ key, start: p.s, end: p.e, label: e.source === 'web' ? e.domain || 'Website' : prettyApp(e.app, e.app_name), title: (e.title ?? '').trim(), cat: c, color })
      byLane.set(lane, list)
      lo = Math.min(lo, p.s)
      hi = Math.max(hi, p.e)
    }
    // Back-to-back pieces of the same thing are one block.
    for (const [lane, list] of byLane) {
      list.sort((a, b) => a.start - b.start)
      const out: Block[] = []
      for (const b of list) {
        const last = out[out.length - 1]
        if (last && last.key === b.key && b.start - last.end < 90_000) {
          last.end = Math.max(last.end, b.end)
          if (!last.title && b.title) last.title = b.title
        } else out.push({ ...b })
      }
      byLane.set(lane, out)
    }
    if (isToday) hi = Math.max(hi, Date.now())
    let from = Math.max(dayStartMs, Math.floor((lo - dayStartMs) / HOUR) * HOUR + dayStartMs)
    let to = Math.min(dayStartMs + 24 * HOUR, Math.ceil((hi - dayStartMs) / HOUR) * HOUR + dayStartMs)
    if (!isFinite(from) || !isFinite(to)) return { lanes: [], from: dayStartMs, to: dayStartMs + 24 * HOUR }
    while (to - from < 6 * HOUR) {
      if (to < dayStartMs + 24 * HOUR) to += HOUR
      if (to - from < 6 * HOUR && from > dayStartMs) from -= HOUR
      if (from <= dayStartMs && to >= dayStartMs + 24 * HOUR) break
    }
    const order = (id: string) => (devices.get(id.split('#')[0])?.kind === 'android' ? 2 : 0) + (id.includes('#bg:') ? 1 : 0)
    const lanes = [...byLane.entries()].sort((a, b) => order(a[0]) - order(b[0]) || a[0].localeCompare(b[0]))
    return { lanes, from, to }
  }, [act, devices, idx, colorBy, rank, dayStartMs, isToday])

  if (!lanes.length) return <div className="tl2-empty t-bm c-muted">Nothing yet.</div>
  const span = to - from
  const pct = (t: number) => ((t - from) / span) * 100
  const hours = span / HOUR
  const step = hours <= 12 ? 1 : hours <= 18 ? 2 : 3
  const ticks: number[] = []
  for (let t = from; t <= to; t += step * HOUR) ticks.push(t)
  const now = Date.now()

  return (
    <div className="tl2" onMouseLeave={() => setTip(null)}>
      <div className="tl2-axis">
        <span />
        <div className="ticks">
          {ticks.map((t) => <span key={t} style={{ left: `${pct(t)}%` }}>{new Date(t).toLocaleTimeString([], { hour: 'numeric' })}</span>)}
        </div>
      </div>
      {lanes.map(([id, blocks]) => {
        const bg = id.includes('#bg:')
        const d = devices.get(id.split('#')[0])
        return (
          <div className={cx('tl2-lane', bg && 'bg')} key={id}>
            <div className="who" data-tip={bg ? 'Counted in the background' : undefined}>
              <Icon name={bg ? 'subdir' : deviceIcon(d?.kind)} size={16} /><span className="ellipsis">{bg ? blocks[0]?.label : shortDevice(d)}</span>
            </div>
            <div className="track">
              {ticks.map((t) => <i key={t} className="grid" style={{ left: `${pct(t)}%` }} />)}
              {blocks.map((b, i) => (
                <button type="button" key={i} className={cx('blk', selected && b.key !== selected && 'dim', selected === b.key && 'sel')}
                  style={{ left: `${pct(b.start)}%`, width: `${((b.end - b.start) / span) * 100}%`, background: b.color }}
                  onMouseMove={(e) => setTip({ b, x: e.clientX, y: e.clientY })}
                  onClick={() => onSelect(selected === b.key ? null : b.key)}
                  aria-label={`${b.label}, ${clock(b.start)} to ${clock(b.end)}`} />
              ))}
              {isToday && now > from && now < to && <i className="now" style={{ left: `${pct(now)}%` }} />}
            </div>
          </div>
        )
      })}
      {tip && createPortal(
        <div className="tl2-tip" style={{ left: Math.min(tip.x + 14, window.innerWidth - 336), top: tip.y + 16 }}>
          <div className="row gap-8"><i className="sw" style={{ background: tip.b.color }} /><b className="ellipsis">{tip.b.label}</b><span className="spacer" /><span className="t-num">{fmtDuration((tip.b.end - tip.b.start) / 1000)}</span></div>
          {tip.b.title && tip.b.title !== tip.b.label && <div className="ttl">{tip.b.title}</div>}
          <div className="meta">{clock(tip.b.start)} – {clock(tip.b.end)}{tip.b.cat !== UNCATEGORIZED ? ` · ${pathOf(tip.b.cat, idx).map((c) => c.name).join(' › ')}` : ''}</div>
        </div>,
        document.body,
      )}
    </div>
  )
}
