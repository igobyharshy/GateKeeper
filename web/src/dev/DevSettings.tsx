// /dev/settings/<screen>: the phone Settings screens with fake data, for testing their states on a
// real phone. Not linked from anywhere, no sign-in, no network: App.tsx routes here before the
// store and Supabase start. Each screen lives in ./settings/<screen>.tsx; all fake data in this folder.
// Switch states with ?state=empty|one|many|long|error (and the screen's own extras), ?dark=1 for dark.
// Delete this folder (and its two lines in App.tsx) once the screens are approved.
import { useEffect, useState, type ReactNode } from 'react'
import { useLocation, useNavigate, useParams, Routes, Route } from 'react-router-dom'
import { SnackbarHost, cx, type Snack } from '../ui/kit'
import './dev.css'

export interface DevKit {
  /** The fake snackbar, with an optional action (Undo). */
  toast: (msg: string, action?: { label: string; run: () => void }) => void
}
export interface DevScreen {
  title: string
  /** The states this screen shows; the first is the default. */
  states: string[]
  render: (state: string, kit: DevKit) => ReactNode
}

const MODULES = import.meta.glob<{ default: DevScreen }>('./settings/*.tsx', { eager: true })
export const SCREENS: Record<string, DevScreen> = Object.fromEntries(
  Object.entries(MODULES).map(([path, m]) => [path.replace(/^.*\/(.+)\.tsx$/, '$1'), m.default]),
)

let snackId = 0

function Screen() {
  const { screen = '' } = useParams()
  const { search } = useLocation()
  const nav = useNavigate()
  const q = new URLSearchParams(search)
  const dev = SCREENS[screen]
  const state = dev && dev.states.includes(q.get('state') ?? '') ? q.get('state')! : dev?.states[0] ?? ''
  const dark = q.get('dark') === '1'
  const [snack, setSnack] = useState<Snack | null>(null)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const el = document.documentElement
    el.dataset.theme = dark ? 'dark' : 'light'
    delete el.dataset.accent
    el.classList.toggle('phone', window.matchMedia('(max-width: 860px)').matches)
  }, [dark])
  const kit: DevKit = {
    toast: (msg, action) => {
      const id = ++snackId
      setSnack({ id, msg, action })
      window.setTimeout(() => setSnack((s) => (s?.id === id ? null : s)), action ? 8000 : 4000)
    },
  }
  const go = (patch: Record<string, string | null>) => {
    const n = new URLSearchParams(search)
    for (const [k, v] of Object.entries(patch)) if (v == null) n.delete(k); else n.set(k, v)
    nav({ search: n.toString() }, { replace: true })
  }
  if (!dev) {
    return (
      <div className="dev-index">
        <h1>Settings screens (fake data)</h1>
        <ul>{Object.entries(SCREENS).map(([k, s]) => <li key={k}><a href={`/dev/settings/${k}`}>{s.title}</a> <code>/dev/settings/{k}</code></li>)}</ul>
      </div>
    )
  }
  return (
    <div className="app dev-app">
      <main className="main">
        {/* Remount on a state change: each state starts fresh, as a page would. */}
        <div className="content" key={`${screen}|${state}`}>{dev.render(state, kit)}</div>
      </main>
      <div className={cx('dev-states', open && 'open')}>
        <button type="button" className="dev-states-toggle" onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? 'Close' : `State: ${state}`}
        </button>
        {open && (
          <div className="dev-states-list">
            {dev.states.map((s) => <button key={s} type="button" className={cx(s === state && 'on')} onClick={() => go({ state: s })}>{s}</button>)}
            <button type="button" className={cx(dark && 'on')} onClick={() => go({ dark: dark ? null : '1' })}>dark</button>
            <a href="/dev/settings">All screens</a>
          </div>
        )}
      </div>
      <SnackbarHost snack={snack} onDismiss={() => setSnack(null)} />
    </div>
  )
}

export default function DevSettings() {
  return (
    <Routes>
      <Route path="/dev/settings" element={<Screen />} />
      <Route path="/dev/settings/:screen" element={<Screen />} />
    </Routes>
  )
}
