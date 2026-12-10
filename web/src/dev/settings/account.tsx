import { useState } from 'react'
import { AccountPage } from '../../settings/You'
import type { DevScreen } from '../DevSettings'
import { LONG, LONG_EMAIL, failing } from '../fake'

function Account({ state, toast }: { state: string; toast: (m: string) => void }) {
  const [name, setName] = useState(state === 'empty' ? '' : state === 'long' ? LONG : 'Sam')
  const [err, setErr] = useState<string | null>(null)
  return <AccountPage email={state === 'long' ? LONG_EMAIL : 'sam@example.com'} name={name} locked={state === 'locked'}
    onBack={() => toast('Back')} save={{ error: err, onRetry: () => setErr(null) }}
    onName={(n) => { if (failing(state)) setErr('Failed to fetch'); else { setName(n); toast('Name saved (fake)') } }}
    onSignOut={() => toast('Signed out (fake)')} />
}

const screen: DevScreen = {
  title: 'Account',
  states: ['one', 'empty', 'long', 'error', 'locked'],
  render: (state, kit) => <Account state={state} toast={kit.toast} />,
}
export default screen
