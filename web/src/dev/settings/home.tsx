import { SettingsHome, type HomeGroup } from '../../settings/Home'
import type { DevScreen } from '../DevSettings'
import { LONG, LONG_EMAIL } from '../fake'

function groups(state: string): HomeGroup[] {
  const n = state === 'empty' ? 0 : state === 'one' ? 1 : 9
  const d = state === 'empty' ? 0 : state === 'one' ? 1 : 5
  const long = state === 'long'
  return [
    { rows: [{ id: 'phone', label: 'This phone', icon: 'phone', alert: state === 'error', sub: state === 'error' ? 'Blocking is off · 2 permissions to allow' : 'Permissions, block screen, browsers' }] },
    { title: 'Your time', rows: [
      { id: 'general', label: 'Your day', icon: 'today', sub: 'Starts at 4:00 AM' },
      { id: 'categories', label: 'Categories', icon: 'category', sub: `${n} categor${n === 1 ? 'y' : 'ies'}` },
      { id: 'tracking', label: 'Tracking', icon: 'apps', sub: long ? 'Calls, background play, inside apps, private tabs · 12 PC apps' : state === 'empty' ? 'Only the app in front' : 'Calls, background play, inside apps' },
    ] },
    { title: 'Devices and partners', rows: [
      { id: 'devices', label: 'Devices', icon: 'devices', sub: `${d} device${d === 1 ? '' : 's'}` },
      { id: 'notifications', label: 'Notifications', icon: 'bell', sub: 'Partner blocks: notification' },
    ] },
    { title: 'You', rows: [
      { id: 'appearance', label: 'Appearance', icon: 'palette', sub: 'System · Purple' },
      { id: 'account', label: 'Account', icon: 'person', sub: long ? `${LONG} · ${LONG_EMAIL}` : state === 'empty' ? 'sam@example.com' : 'Sam · sam@example.com' },
    ] },
  ]
}

const screen: DevScreen = {
  title: 'Settings (home)',
  states: ['many', 'empty', 'one', 'long', 'error', 'loading'],
  render: (state, kit) => <SettingsHome groups={groups(state)} loading={state === 'loading'} onOpen={(id) => kit.toast(`Opens ${id}`)} />,
}
export default screen
