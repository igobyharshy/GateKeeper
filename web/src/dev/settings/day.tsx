import { useState } from 'react'
import { DayPage } from '../../settings/You'
import type { DevScreen } from '../DevSettings'
import { failing } from '../fake'

function Day({ state, toast }: { state: string; toast: (m: string) => void }) {
  const [m, setM] = useState(state === 'empty' ? 0 : 240)
  const [err, setErr] = useState<string | null>(null)
  return <DayPage dayStart={m} onBack={() => toast('Back')} save={{ error: err, onRetry: () => setErr(null) }}
    onChange={(v) => { if (failing(state)) setErr('Failed to fetch'); else setM(v) }} />
}

const screen: DevScreen = {
  title: 'Your day',
  states: ['one', 'empty', 'error'],
  render: (state, kit) => <Day state={state} toast={kit.toast} />,
}
export default screen
