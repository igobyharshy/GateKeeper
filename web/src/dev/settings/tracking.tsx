import { useState } from 'react'
import { TrackingPage, type BackgroundAppView, type PcApp, type TrackingSwitches } from '../../settings/Tracking'
import type { DevScreen, DevKit } from '../DevSettings'
import { LONG, failing } from '../fake'

const APPS: PcApp[] = [
  { app: 'code.exe', name: 'Visual Studio Code', seconds: 100800 }, { app: 'figma.exe', name: 'Figma', seconds: 57540 },
  { app: 'discord.exe', name: 'Discord', seconds: 35700 }, { app: 'spotify.exe', name: 'Spotify', seconds: 20760 },
  { app: 'steam.exe', name: 'Steam', seconds: 14460 }, { app: 'obs64.exe', name: 'OBS Studio', seconds: 4000 },
]
function startBg(state: string): BackgroundAppView[] {
  if (state === 'empty' || state === 'no-computer') return []
  if (state === 'one') return [{ app: 'spotify.exe', name: 'Spotify', when: 'running' }]
  if (state === 'long') return [{ app: 'longname.exe', name: LONG, when: 'visible' }, { app: 'spotify.exe', name: 'Spotify', when: 'running' }]
  return [{ app: 'spotify.exe', name: 'Spotify', when: 'running' }, { app: 'discord.exe', name: 'Discord', when: 'visible' }, { app: 'steam.exe', name: 'Steam', when: 'visible' }]
}

function Tracking({ state, kit }: { state: string; kit: DevKit }) {
  const [sw, setSw] = useState<TrackingSwitches>({ calls: true, media: true, inApps: state !== 'empty', privateTabs: state === 'many' })
  const [bg, setBg] = useState(() => startBg(state))
  const [open, setOpen] = useState(state === 'picker')
  const [err, setErr] = useState<string | null>(null)
  const ok = () => { if (failing(state)) { setErr('Failed to fetch'); return false } setErr(null); return true }
  return (
    <TrackingPage switches={sw} hasPc={state !== 'no-computer'} background={bg} picker={{ open, apps: state === 'picker-loading' ? null : state === 'picker-empty' ? [] : APPS }}
      onBack={() => kit.toast('Back')} save={{ error: err, onRetry: () => setErr(null) }}
      onPicker={setOpen} onSwitch={(k, on) => ok() && setSw({ ...sw, [k]: on })}
      onAdd={(a) => ok() && setBg([...bg, { app: a.app, name: a.name, when: 'visible' }])}
      onWhen={(app, when) => ok() && setBg(bg.map((b) => (b.app === app ? { ...b, when } : b)))}
      onRemove={(b) => { const before = bg; setBg(bg.filter((x) => x.app !== b.app)); kit.toast(`${b.name} stopped counting in the background`, { label: 'Undo', run: () => setBg(before) }) }} />
  )
}

const screen: DevScreen = {
  title: 'Tracking',
  states: ['many', 'empty', 'one', 'long', 'error', 'no-computer', 'picker', 'picker-loading', 'picker-empty'],
  render: (state, kit) => <Tracking state={state} kit={kit} />,
}
export default screen
