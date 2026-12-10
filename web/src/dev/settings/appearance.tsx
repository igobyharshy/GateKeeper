import { useState } from 'react'
import { ACCENTS } from '../../accents'
import { AppearancePage, type AccentOption } from '../../settings/You'
import type { ThemeMode } from '../../../../shared/model'
import type { DevScreen } from '../DevSettings'
import { failing } from '../fake'

function Appearance({ state, toast }: { state: string; toast: (m: string) => void }) {
  const [theme, setTheme] = useState<ThemeMode>('system')
  const [accent, setAccent] = useState('purple')
  const [err, setErr] = useState<string | null>(null)
  const set = (f: () => void) => (failing(state) ? setErr('Failed to fetch') : f())
  return <AppearancePage theme={theme} accent={accent} accents={ACCENTS as unknown as AccentOption[]} dark={document.documentElement.dataset.theme === 'dark'}
    onBack={() => toast('Back')} save={{ error: err, onRetry: () => setErr(null) }}
    onTheme={(t) => set(() => setTheme(t))} onAccent={(a) => set(() => setAccent(a))} />
}

const screen: DevScreen = {
  title: 'Appearance',
  states: ['one', 'error'],
  render: (state, kit) => <Appearance state={state} toast={kit.toast} />,
}
export default screen
