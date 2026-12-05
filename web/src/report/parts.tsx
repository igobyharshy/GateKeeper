// Small pieces shared by Today, Trends, Categories and Settings.
import type { Device } from '../../../shared/model'
import { bandOf } from '../../../shared/stats'
import { Icon, type IconName } from '../ui/Icon'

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

export function RatingChip({ rating, label }: { rating: number; label?: string }) {
  const b = bandOf(rating)
  return <span className="rating-chip" title={`Rated ${rating}/10`}><i style={{ background: b.color }} />{label ?? b.name}</span>
}

export function Trend({ now, before, lowerIsBetter = true }: { now: number; before: number; lowerIsBetter?: boolean }) {
  if (!before || !now) return null
  const pct = Math.round(((now - before) / before) * 100)
  if (Math.abs(pct) < 3) return <span className="trend"><Icon name="flat" />same</span>
  const better = lowerIsBetter ? pct < 0 : pct > 0
  return <span className={`trend ${better ? 'better' : 'worse'}`}><Icon name={pct > 0 ? 'up' : 'down'} />{Math.abs(pct)}%</span>
}
