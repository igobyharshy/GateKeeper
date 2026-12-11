// Which devices a profile runs on (config.devices). Every device is ticked until you untick one;
// one always stays ticked. Saved as [] when it's every device, so a device added later gets it too.
// A computer covers the browsers on it.
import type { BlockSetConfig, Device } from '../../../shared/model'
import { Icon } from '../ui/Icon'
import { cx } from '../ui/kit'
import { deviceIcon, machinesOf, shortDevice } from '../report/parts'

/** Phones, computers, and browsers not linked to a computer: what can be chosen. */
export function choosable(devices: Device[]) {
  return machinesOf(devices.filter((d) => d.kind !== 'web' && d.kind !== 'other'))
}

function ticked(list: { machine: Device }[], chosen?: string[]): Set<string> {
  const known = (chosen ?? []).filter((id) => list.some((m) => m.machine.id === id))
  return new Set(known.length ? known : list.map((m) => m.machine.id))
}

/** "Every device", "Pixel 9a", "Pixel 9a and Home PC", "3 devices". */
export function devicesLine(devices: Device[], cfg: BlockSetConfig): string {
  const list = choosable(devices)
  const set = ticked(list, cfg.devices)
  if (set.size === list.length) return 'Every device'
  const names = list.filter((m) => set.has(m.machine.id)).map((m) => shortDevice(m.machine))
  return names.length <= 2 ? names.join(' and ') : `${names.length} devices`
}

export function ProfileDevices({ devices, cfg, locked, onChange }: { devices: Device[]; cfg: BlockSetConfig; locked: boolean; onChange: (ids: string[]) => void }) {
  const list = choosable(devices)
  const set = ticked(list, cfg.devices)
  const toggle = (id: string) => {
    const next = new Set(set)
    if (next.has(id)) next.delete(id); else next.add(id)
    if (!next.size) return
    onChange(next.size === list.length ? [] : list.filter((m) => next.has(m.machine.id)).map((m) => m.machine.id))
  }
  return (
    <div className="col gap-8">
      <span className="t-bm c-muted">This profile blocks only on the devices ticked here.</span>
      <div className="spk" role="group" aria-label="Devices">
        {list.map(({ machine, browsers }) => {
          const on = set.has(machine.id)
          const last = on && set.size === 1
          return (
            <button key={machine.id} type="button" role="checkbox" aria-checked={on} disabled={locked || last} className={cx('spk-row two', on && 'on')} onClick={() => toggle(machine.id)}>
              <span className="spk-face icon-face" aria-hidden><Icon name={deviceIcon(machine.kind)} /></span>
              <span className="spk-name">
                <span className="spk-title">{shortDevice(machine)}</span>
                {browsers.length > 0 && <span className="spk-sub">With {browsers.map(shortDevice).join(', ')}</span>}
              </span>
              <Icon name={on ? 'checkBox' : 'checkBoxOff'} className="spk-box" />
            </button>
          )
        })}
      </div>
    </div>
  )
}
