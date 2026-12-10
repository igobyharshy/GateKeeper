import { ThisPhone, type PhoneStatus } from '../../settings/Home'
import type { DevScreen } from '../DevSettings'

const OK: PhoneStatus = { permissionsLeft: 0, blockingOff: false, blockSeconds: 10, browsers: 8, version: 'Build 37' }
const STATUS: Record<string, PhoneStatus> = {
  'all-set': OK,
  'permissions-left': { ...OK, permissionsLeft: 2 },
  'one': { ...OK, permissionsLeft: 1 },
  'error': { ...OK, blockingOff: true },
  'no-auto-close': { ...OK, blockSeconds: 0, version: null },
}

const screen: DevScreen = {
  title: 'This phone',
  states: ['all-set', 'permissions-left', 'one', 'error', 'no-auto-close', 'old-app'],
  render: (state, kit) => (
    <ThisPhone status={STATUS[state] ?? OK} onBack={() => kit.toast('Back')}
      onOpen={(path) => kit.toast(state === 'old-app' ? 'Update the Gatekeeper app to open this' : `Opens the phone's ${path} screen`)} />
  ),
}
export default screen
