// Phones (F-007): the Dashboard's two choosers, the period (Day / Week / Month / Custom range) and the
// device, as bottom sheets with the same rows: an icon, the full name, a value on the right, a check on
// the chosen one. Back closes them (kit Dialog). The device rows also show a thin bar of their share, so
// ten devices read at a glance without reading ten numbers.
import type { ReactNode } from 'react'
import { fmtDuration, type DayStats } from '../../../shared/stats'
import { useLens } from '../lens'
import { deviceIcon, machinesOf, shortDevice } from '../report/parts'
import { Icon, type IconName } from '../ui/Icon'
import { cx } from '../ui/kit'

export interface Choice { id: string; label: string; icon: IconName; value?: string; share?: number }

/** One sheet row: ≥ 56 px, a radio in a group. */
export function ChoiceRow({ c, on, onPick }: { c: Choice; on: boolean; onPick: (id: string) => void }) {
  return (
    <button type="button" role="radio" aria-checked={on} className={cx('choice-row state', on && 'on')} onClick={() => onPick(c.id)}>
      <Icon name={c.icon} className="choice-icon" />
      <span className="choice-main">
        <span className="choice-name">{c.label}</span>
        {c.share != null && <span className="choice-bar" aria-hidden><i style={{ width: `${Math.max(1, c.share * 100)}%` }} /></span>}
      </span>
      {c.value && <span className="choice-value t-num">{c.value}</span>}
      <span className="choice-check">{on && <Icon name="check" />}</span>
    </button>
  )
}

export function ChoiceList({ label, choices, value, onPick, children }: { label: string; choices: Choice[]; value: string; onPick: (id: string) => void; children?: ReactNode }) {
  return (
    <div className="choice-list" role="radiogroup" aria-label={label}>
      {choices.map((c) => <ChoiceRow key={c.id} c={c} on={c.id === value} onPick={onPick} />)}
      {children}
    </div>
  )
}

/** "All devices" first, then every computer and phone with time in the period, most time first. */
export function useDeviceChoices(stats: DayStats | undefined, value: string): Choice[] {
  const { devices } = useLens()
  const total = stats?.totalS ?? 0
  const machines = machinesOf(devices).map((m) => m.machine)
    .filter((d) => !stats || (stats.byMachine.get(d.id) ?? 0) >= 60 || d.id === value)
    .map((d) => ({ d, s: stats?.byMachine.get(d.id) ?? 0 }))
    .sort((a, b) => b.s - a.s)
  const max = Math.max(1, ...machines.map((m) => m.s))
  return [
    { id: 'all', label: 'All devices', icon: 'devices', value: stats ? fmtDuration(total) : undefined },
    ...machines.map(({ d, s }) => ({ id: d.id, label: shortDevice(d), icon: deviceIcon(d.kind), value: stats ? fmtDuration(s) : undefined, share: stats ? s / max : undefined })),
  ]
}
