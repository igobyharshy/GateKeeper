// "All devices ▾": narrows a day or period to one computer or phone.
import { useEffect, useRef, useState } from 'react'
import { useLens } from '../lens'
import { fmtDuration, type DayStats } from '../../../shared/stats'
import { deviceIcon, machinesOf, shortDevice } from '../report/parts'
import { Icon } from '../ui/Icon'
import { Dialog, cx } from '../ui/kit'
import { ChoiceList, useDeviceChoices } from './ChoiceSheet'

/** Phones: every device and its time, as a sheet; picking one closes it (F-007). Also opened from the hero's "+N more". */
export function DeviceSheet({ value, onChange, stats, onClose }: { value: string; onChange: (v: string) => void; stats?: DayStats; onClose: () => void }) {
  const choices = useDeviceChoices(stats, value)
  return (
    <Dialog title="Devices" onClose={onClose} className="choice-sheet">
      <ChoiceList label="Devices" choices={choices} value={value} onPick={(id) => { onChange(id); onClose() }} />
    </Dialog>
  )
}

export function DeviceMenu({ value, onChange, stats, compact }: { value: string; onChange: (v: string) => void; stats?: DayStats; compact?: boolean }) {
  const { devices } = useLens()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', h)
    document.addEventListener('keydown', k)
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k) }
  }, [open])
  const machines = machinesOf(devices).map((m) => m.machine).filter((d) => !stats || (stats.byMachine.get(d.id) ?? 0) >= 60 || d.id === value)
  if (machines.length < 2 && value === 'all') return null
  const cur = devices.find((d) => d.id === value)
  // Phones: a chip as wide as the row allows (the same width whatever is chosen) that opens a sheet.
  if (compact) return (
    <>
      <button type="button" className={cx('menu-btn state dev-chip', value !== 'all' && 'set')} onClick={() => setOpen(true)} aria-haspopup="dialog"
        aria-label={`Devices: ${cur ? shortDevice(cur) : 'all devices'}`}>
        <Icon name={cur ? deviceIcon(cur.kind) : 'devices'} size={18} /><span className="dev-chip-label">{cur ? shortDevice(cur) : <><span className="dev-all-long">All devices</span><span className="dev-all-short">All</span></>}</span><Icon name="chevDown" size={18} />
      </button>
      {open && <DeviceSheet value={value} onChange={onChange} stats={stats} onClose={() => setOpen(false)} />}
    </>
  )
  return (
    <div className="pop-wrap" ref={ref}>
      <button type="button" className={cx('menu-btn state', value !== 'all' && 'set')} onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="menu">
        <Icon name={cur ? deviceIcon(cur.kind) : 'devices'} size={18} />{compact ? (cur ? shortDevice(cur) : 'All') : cur ? shortDevice(cur) : 'All devices'}<Icon name="chevDown" size={18} />
      </button>
      {open && (
        <div className={cx('menu', compact && 'right')} role="menu">
          {[{ id: 'all', label: 'All devices', icon: 'devices' as const, s: stats?.totalS }, ...machines.map((d) => ({ id: d.id, label: shortDevice(d), icon: deviceIcon(d.kind), s: stats?.byMachine.get(d.id) }))].map((o) => (
            <button key={o.id} type="button" role="menuitemradio" aria-checked={value === o.id} className={cx('menu-item', value === o.id && 'sel')} onClick={() => { onChange(o.id); setOpen(false) }}>
              <Icon name={o.icon} /><span className="grow">{o.label}</span>
              {o.s != null && <span className="t-bs c-muted t-num">{fmtDuration(o.s)}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
