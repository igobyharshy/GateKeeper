// "All devices ▾": narrows a day or period to one computer or phone. A dropdown on desktop; a
// bottom sheet on phones (F-007), which the hero's "+N more" opens too.
import { useEffect, useRef, useState } from 'react'
import { useLens } from '../lens'
import { fmtDuration, type DayStats } from '../../../shared/stats'
import type { Device } from '../../../shared/model'
import { deviceIcon, machinesOf, shortDevice } from '../report/parts'
import { Icon, type IconName } from '../ui/Icon'
import { cx, Dialog } from '../ui/kit'

/** The machines worth offering: those with a minute or more in [stats], and the chosen one. */
function useMachines(stats: DayStats | undefined, value: string): Device[] {
  const { devices } = useLens()
  return machinesOf(devices).map((m) => m.machine).filter((d) => !stats || (stats.byMachine.get(d.id) ?? 0) >= 60 || d.id === value)
}

export function DeviceMenu({ value, onChange, stats, compact }: { value: string; onChange: (v: string) => void; stats?: DayStats; compact?: boolean }) {
  const { devices } = useLens()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open || compact) return
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', h)
    document.addEventListener('keydown', k)
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k) }
  }, [open, compact])
  const machines = useMachines(stats, value)
  if (machines.length < 2 && value === 'all') return null
  const cur = devices.find((d) => d.id === value)
  const name = cur ? shortDevice(cur) : 'All devices'
  if (compact) {
    // Phones: a chip of fixed width (a long name ends in "…", the sheet shows it whole) and a sheet.
    return (
      <>
        <button type="button" className={cx('menu-btn state dev-btn', value !== 'all' && 'set')} onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={`Devices: ${name}`}>
          <Icon name={cur ? deviceIcon(cur.kind) : 'devices'} size={18} /><span className="dev-btn-label">{cur ? name : 'All'}</span><Icon name="chevDown" size={18} />
        </button>
        {open && <DeviceSheet value={value} stats={stats} onPick={(v) => { onChange(v); setOpen(false) }} onClose={() => setOpen(false)} />}
      </>
    )
  }
  return (
    <div className="pop-wrap" ref={ref}>
      <button type="button" className={cx('menu-btn state', value !== 'all' && 'set')} onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="menu">
        <Icon name={cur ? deviceIcon(cur.kind) : 'devices'} size={18} />{name}<Icon name="chevDown" size={18} />
      </button>
      {open && (
        <div className="menu" role="menu">
          {/* As on the phone: busiest first, each with a thin bar for its share of the whole. */}
          {[{ id: 'all', label: 'All devices', icon: 'devices' as const, s: stats?.totalS, share: undefined as number | undefined },
            ...[...machines].sort((a, b) => (stats?.byMachine.get(b.id) ?? 0) - (stats?.byMachine.get(a.id) ?? 0))
              .map((d) => ({ id: d.id, label: shortDevice(d), icon: deviceIcon(d.kind), s: stats?.byMachine.get(d.id), share: stats?.totalS ? (stats.byMachine.get(d.id) ?? 0) / stats.totalS : undefined }))].map((o) => (
            <button key={o.id} type="button" role="menuitemradio" aria-checked={value === o.id} className={cx('menu-item dev-item', value === o.id && 'sel')} onClick={() => { onChange(o.id); setOpen(false) }}>
              <Icon name={o.icon} />
              <span className="grow dev-item-text">
                <span className="ellipsis">{o.label}</span>
                {o.share != null && <i className="pick-bar" aria-hidden><b style={{ width: `${Math.min(100, o.share * 100)}%` }} /></i>}
              </span>
              {o.s != null && <span className="t-bs c-muted t-num">{fmtDuration(o.s)}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/**
 * Phones: every device with its time, busiest first, under "All devices"; a thin bar under each name
 * shows its share of the whole. Tapping one picks it and closes; Back closes.
 */
export function DeviceSheet({ value, stats, onPick, onClose, note }: { value: string; stats?: DayStats; onPick: (v: string) => void; onClose: () => void; note?: string }) {
  const machines = useMachines(stats, value)
  const total = stats?.totalS ?? 0
  const of = (d: Device) => stats?.byMachine.get(d.id) ?? 0
  const rows = [...machines].sort((a, b) => of(b) - of(a))
  return (
    <Dialog title="Devices" onClose={onClose}>
      <div className="pick-list" role="radiogroup" aria-label="Devices">
        <PickRow icon="devices" label="All devices" sel={value === 'all'} time={stats ? total : undefined} onClick={() => onPick('all')} />
        {rows.map((d) => <PickRow key={d.id} icon={deviceIcon(d.kind)} label={shortDevice(d)} sel={value === d.id} time={stats ? of(d) : undefined} share={total ? of(d) / total : undefined} onClick={() => onPick(d.id)} />)}
      </div>
      {note && <p className="pick-note">{note}</p>}
    </Dialog>
  )
}

/** One choice in a phone sheet: icon, name (up to two lines), time on the right, a check when chosen. */
export function PickRow({ icon, label, sel, time, share, onClick }: { icon: IconName; label: string; sel: boolean; time?: number; share?: number; onClick: () => void }) {
  return (
    <button type="button" role="radio" aria-checked={sel} className={cx('pick-row state', sel && 'sel')} onClick={onClick}>
      <Icon name={icon} />
      <span className="pick-text">
        <span className="pick-name">{label}</span>
        {share != null && <i className="pick-bar" aria-hidden><b style={{ width: `${Math.min(100, share * 100)}%` }} /></i>}
      </span>
      {time != null && <span className="pick-time t-num">{fmtDuration(time)}</span>}
      <span className="pick-check" aria-hidden>{sel && <Icon name="check" />}</span>
    </button>
  )
}
