import { useState } from 'react'
import { NotificationsPage } from '../../settings/Notifications'
import type { NotifyMode } from '../../../../shared/model'
import type { DevScreen } from '../DevSettings'
import { failing } from '../fake'

function Notifications({ state, toast }: { state: string; toast: (m: string) => void }) {
  const [blocked, setBlocked] = useState<NotifyMode>(state === 'empty' ? 'off' : 'phone')
  const [asks, setAsks] = useState<'app' | 'phone'>(state === 'empty' ? 'app' : 'phone')
  const [err, setErr] = useState<string | null>(null)
  const ok = () => { if (failing(state)) { setErr('Failed to fetch'); return false } setErr(null); return true }
  return <NotificationsPage blocked={blocked} asks={asks} onBack={() => toast('Back')} save={{ error: err, onRetry: () => setErr(null) }}
    onBlocked={(v) => ok() && setBlocked(v)} onAsks={(v) => ok() && setAsks(v)} />
}

const screen: DevScreen = {
  title: 'Notifications',
  states: ['one', 'empty', 'error'],
  render: (state, kit) => <Notifications state={state} toast={kit.toast} />,
}
export default screen
