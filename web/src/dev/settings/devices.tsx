import { useState } from 'react'
import { DevicesPage, type DeviceView, type Download } from '../../settings/Devices'
import type { DevScreen } from '../DevSettings'
import { LONG, failing } from '../fake'

const PC = 'pc-1'
const ALL: DeviceView[] = [
  { id: PC, icon: 'pc', title: 'Home PC', name: 'Home PC', sub: false, isBrowser: false, parentId: null, detail: 'Windows 11 · 8.0.0', synced: 'Synced just now', stale: false },
  { id: 'b-1', icon: 'web', title: 'Vivaldi on Home PC', name: 'Chrome on Windows', sub: true, isBrowser: true, parentId: PC, detail: 'Browser · 8.12', synced: 'Synced just now', stale: false },
  { id: 'b-2', icon: 'web', title: 'Google Chrome on Home PC', name: 'Chrome on Windows', sub: true, isBrowser: true, parentId: PC, detail: 'Browser · 8.12', synced: 'Synced 3 h ago', stale: false },
  { id: 'ph-1', icon: 'phone', title: 'Pixel 9a', name: 'Pixel 9a', sub: false, isBrowser: false, parentId: null, detail: 'Android 16 · Build 37', synced: 'Synced 4 min ago', stale: false },
  { id: 'b-3', icon: 'web', title: 'Firefox on Windows', name: 'Firefox on Windows', sub: false, isBrowser: true, parentId: null, detail: 'Browser · 8.12', synced: 'Not synced for 9 days', stale: true },
]
const DL: Download[] = [
  { key: 'android', icon: 'phone', title: 'Android', line: 'Phone time and blocking', href: '#android' },
  { key: 'windows', icon: 'pc', title: 'Windows', line: 'App and window time', href: '#windows' },
  { key: 'chrome', icon: 'web', title: 'Chrome, Edge, Brave, Vivaldi', line: 'Site time and blocking. Unzip, then add it on the browser’s Extensions page.', href: '#chrome' },
  { key: 'firefox', icon: 'web', title: 'Firefox', line: 'Site time and blocking', href: '#firefox' },
]

function start(state: string): DeviceView[] {
  if (state === 'empty' || state === 'loading') return []
  if (state === 'one') return [ALL[3]]
  if (state === 'long') return ALL.map((d, i) => (i === 0 ? { ...d, title: LONG, name: LONG } : i === 1 ? { ...d, title: `Vivaldi on ${LONG}` } : d))
  return ALL
}

function Devices({ state, toast }: { state: string; toast: (m: string, a?: { label: string; run: () => void }) => void }) {
  const [list, setList] = useState(() => start(state))
  const [err, setErr] = useState<string | null>(null)
  const change = (id: string, patch: Partial<DeviceView>) => {
    if (failing(state)) { setErr('Failed to fetch'); return }
    setErr(null)
    setList((l) => l.map((d) => (d.id === id ? { ...d, ...patch } : d)))
  }
  return (
    <DevicesPage devices={list} computers={[{ id: PC, name: 'Home PC' }]} downloads={DL} loading={state === 'loading'} locked={state === 'locked'}
      onBack={() => toast('Back')} save={{ error: err, onRetry: () => setErr(null) }}
      onRename={(id, name) => change(id, { name, title: list.find((d) => d.id === id)?.sub ? list.find((d) => d.id === id)!.title : name })}
      onLink={(id, parent) => change(id, { parentId: parent, sub: !!parent })}
      onRemove={(id) => { setList((l) => l.filter((d) => d.id !== id)); toast('Device removed with its history') }} />
  )
}

const screen: DevScreen = {
  title: 'Devices',
  states: ['many', 'empty', 'one', 'long', 'error', 'locked', 'loading'],
  render: (state, kit) => <Devices state={state} toast={kit.toast} />,
}
export default screen
