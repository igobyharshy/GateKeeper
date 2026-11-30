// Charts for reports: hours stacked by rating, chronological timeline lanes, category sunburst.
import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Device, UsageRow } from '../../../shared/model'
import { bandOf, ALL_BANDS, dedupeBrowsers, fmtDuration, makeCategorizer, pathOf, prettyApp, ratingOf, UNCATEGORIZED, type CategoryIndex, type DayStats } from '../../../shared/stats'
import type { RawEvent } from '../data'
import { deviceIcon, shortDevice } from './parts'
import { Icon } from '../ui/Icon'

export function eventRow(e: RawEvent): UsageRow {
  return { device_id: e.device_id, source: e.source, app: e.app, app_name: e.app_name, domain: e.domain, title: e.title, url: e.url, seconds: e.duration_s, day: 'd' }
}

// dedupeBrowsers returns the same objects it keeps, so map events to rows once.
const rowCache = new WeakMap<RawEvent[], UsageRow[]>()
function eventRowCache(events: RawEvent[], i: number): UsageRow {
  let rows = rowCache.get(events)
  if (!rows) rowCache.set(events, (rows = events.map(eventRow)))
  return rows[i]
}

export function HourChart({ events, idx, devices, dayStart = 0, nowHour }: { events: RawEvent[]; idx: CategoryIndex; devices: Map<string, Device>; dayStart?: number; nowHour?: number }) {
  const hours = useMemo(() => {
    const rows = events.map((_, i) => eventRowCache(events, i))
    const kept = new Set(dedupeBrowsers(rows, devices))
    const cat = makeCategorizer(idx)
    const h = Array.from({ length: 24 }, () => Array(11).fill(0) as number[])
    events.forEach((e, i) => {
      const r = rows[i]
      if (!kept.has(r)) return
      const rating = Math.max(0, Math.min(10, Math.round(ratingOf(cat(r), idx))))
      let t = new Date(e.started_at).getTime()
      let left = e.duration_s * 1000
      while (left > 0) {
        const local = new Date(t - dayStart * 60_000)
        const hour = local.getHours()
        const next = new Date(local)
        next.setMinutes(60, 0, 0)
        const chunk = Math.min(left, next.getTime() - local.getTime())
        h[hour][rating] += chunk / 1000
        left -= chunk
        t += chunk
      }
    })
    return h
  }, [events, idx, devices, dayStart])
  const max = Math.max(900, ...hours.map((r) => r.reduce((a, b) => a + b, 0)))
  // Phone and PC used in the same hour can add up to more than 60 minutes; the tallest bar sets the scale.
  const scale = max
  return (
    <div className="col gap-8">
      <div className="hours">
        {hours.map((r, i) => {
          const total = r.reduce((a, b) => a + b, 0)
          return (
            <div key={i} className={`col${i === nowHour ? ' now' : ''}`} data-tip={`${String((i + Math.floor(dayStart / 60)) % 24).padStart(2, '0')}:00 · ${fmtDuration(total)}`}>
              {r.map((s, rating) => (s > 0 ? <i key={rating} style={{ height: `${(s / scale) * 100}%`, background: bandOf(rating).color }} /> : null))}
            </div>
          )
        })}
      </div>
      <div className="hours-axis">
        {hours.map((_, i) => <span key={i}>{i % 3 === 0 ? String((i + Math.floor(dayStart / 60)) % 24) : ''}</span>)}
      </div>
      <RatingLegend />
    </div>
  )
}

export function RatingLegend() {
  return (
    <div className="legend">
      {ALL_BANDS.map((b) => <span key={b.id}><i style={{ background: b.color }} />{b.name}</span>)}
    </div>
  )
}

interface Block {
  left: number
  width: number
  color: string
  label: string
  sub: string
  dur: number
}

/** One lane per device, every app / tab in the order it happened (ActivityWatch's daily timeline). */
export function Timeline({ events, idx, devices, dayStartMs }: { events: RawEvent[]; idx: CategoryIndex; devices: Map<string, Device>; dayStartMs: number }) {
  const [tip, setTip] = useState<{ b: Block; x: number; y: number } | null>(null)
  const lanes = useMemo(() => {
    const cat = makeCategorizer(idx)
    const span = 24 * 3600_000
    const m = new Map<string, Block[]>()
    for (const e of events) {
      const r = eventRow(e)
      const c = cat(r)
      const start = new Date(e.started_at).getTime() - dayStartMs
      const path = c === UNCATEGORIZED ? 'Uncategorized' : pathOf(c, idx).map((x) => x.name).join(' › ')
      const color = c === UNCATEGORIZED ? 'var(--outline)' : (idx.byId.get(c)?.color ?? bandOf(ratingOf(c, idx)).color)
      const name = e.source === 'web' ? e.domain || 'Website' : prettyApp(e.app, e.app_name)
      const blocks = m.get(e.device_id) ?? []
      blocks.push({ left: (start / span) * 100, width: ((e.duration_s * 1000) / span) * 100, color, label: name, sub: `${e.title ? e.title + ' · ' : ''}${path}`, dur: e.duration_s })
      m.set(e.device_id, blocks)
    }
    return [...m.entries()].sort((a, b) => (devices.get(a[0])?.kind === 'android' ? -1 : 0) - (devices.get(b[0])?.kind === 'android' ? -1 : 0))
  }, [events, idx, devices, dayStartMs])

  if (!lanes.length) return <div className="t-bm c-muted">Nothing yet.</div>
  return (
    <div className="tl" onMouseLeave={() => setTip(null)}>
      {lanes.map(([id, blocks]) => {
        const d = devices.get(id)
        return (
          <div className="tl-lane" key={id}>
            <div className="who"><Icon name={deviceIcon(d?.kind)} size={16} /><span>{shortDevice(d)}</span></div>
            <div className="tl-track">
              {blocks.map((b, i) => (
                <i key={i} style={{ left: `${b.left}%`, width: `${b.width}%`, background: b.color }}
                  onMouseMove={(e) => setTip({ b, x: e.clientX, y: e.clientY })} />
              ))}
            </div>
          </div>
        )
      })}
      <div className="tl-axis">
        <span />
        <div className="ticks">
          {[0, 3, 6, 9, 12, 15, 18, 21].map((h) => <span key={h} className={h % 6 ? 'minor' : undefined} style={{ left: `${(h / 24) * 100}%` }}>{new Date(dayStartMs + h * 3600_000).toLocaleTimeString([], { hour: 'numeric' })}</span>)}
        </div>
      </div>
      {tip && createPortal(
        <div className="tl-tip" style={{ left: Math.min(tip.x + 12, window.innerWidth - 372), top: tip.y + 14 }}>
          <b>{tip.b.label}</b> · {fmtDuration(tip.b.dur)}
          <div style={{ opacity: 0.8 }}>{tip.b.sub}</div>
        </div>,
        document.body,
      )}
    </div>
  )
}

/** Category sunburst: inner ring = top-level categories, outer ring = their children. */
export function Sunburst({ stats, idx, size = 220, onPick }: { stats: DayStats; idx: CategoryIndex; size?: number; onPick?: (id: string) => void }) {
  const total = stats.totalS
  const arcs = useMemo(() => {
    const out: { id: string; d: string; color: string; label: string; s: number }[] = []
    if (!total) return out
    const R = size / 2
    // Inner ring: top categories. Outer, thinner ring: subcategories, on a faint track so a small one
    // reads as part of a ring rather than a stray mark.
    const rings = [[R * 0.44, R * 0.78], [R * 0.82, R * 0.98]]
    const arc = (a0: number, a1: number, r0: number, r1: number) => {
      const p = (a: number, r: number) => `${R + r * Math.sin(a)},${R - r * Math.cos(a)}`
      const large = a1 - a0 > Math.PI ? 1 : 0
      return `M${p(a0, r1)}A${r1},${r1} 0 ${large} 1 ${p(a1, r1)}L${p(a1, r0)}A${r0},${r0} 0 ${large} 0 ${p(a0, r0)}Z`
    }
    let a = 0
    const tops = [...(idx.children.get(null) ?? []).map((c) => ({ id: c.id, c })), { id: UNCATEGORIZED, c: null }]
      .map((t) => ({ ...t, s: stats.byCategory.get(t.id) ?? 0 }))
      .filter((t) => t.s > 0)
      .sort((x, y) => y.s - x.s)
    for (const t of tops) {
      const span = (t.s / total) * Math.PI * 2
      const color = t.c ? (t.c.color ?? bandOf(ratingOf(t.id, idx)).color) : 'var(--outline-variant)'
      out.push({ id: t.id, d: arc(a, a + Math.max(span - 0.004, 0.004), rings[0][0], rings[0][1]), color, label: t.c?.name ?? 'Uncategorized', s: t.s })
      let b = a
      for (const ch of idx.children.get(t.id) ?? []) {
        const s = stats.byCategory.get(ch.id) ?? 0
        if (!s) continue
        const sp = (s / total) * Math.PI * 2
        if (sp > 0.012) out.push({ id: ch.id, d: arc(b, b + Math.max(sp - 0.004, 0.008), rings[1][0], rings[1][1]), color: ch.color ?? color, label: ch.name, s })
        b += sp
      }
      a += span
    }
    return out
  }, [stats, idx, size, total])
  if (!total) return null
  const outer = arcs.some((x) => idx.byId.get(x.id)?.parent_id)
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Category sunburst">
      {outer && <circle cx={size / 2} cy={size / 2} r={size / 2 * 0.9} fill="none" stroke="var(--surface-high)" strokeWidth={size / 2 * 0.16} />}
      {arcs.map((x) => (
        <path key={x.id} d={x.d} fill={x.color} onClick={() => onPick?.(x.id)}>
          <title>{`${x.label} · ${fmtDuration(x.s)} (${Math.round((x.s / total) * 100)}%)`}</title>
        </path>
      ))}
      <text x={size / 2} y={size / 2 - 2} textAnchor="middle" fill="var(--on-surface)" style={{ font: '500 18px var(--font)' }}>{fmtDuration(total)}</text>
      <text x={size / 2} y={size / 2 + 16} textAnchor="middle" fill="var(--on-surface-variant)" style={{ font: '400 11px var(--font)' }}>total</text>
    </svg>
  )
}

