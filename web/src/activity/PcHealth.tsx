// The PC's "something is off" card (the phone's permission card, PermissionCard.tsx, for computers): the one
// problem that stops Gatekeeper working on this computer right now, what it breaks, and one action that
// fixes it. It sits in the sidebar's free space above Strict Mode, so it never moves anything on the page,
// and shows on every page. It goes away by itself once fixed; "Not now" puts it away for three days.
//
// - In a browser: no Gatekeeper extension answers on this page (not installed, turned off, or no site
//   access), so this browser's sites are neither counted nor blocked.
// - In the Windows app: tracking is paused from the tray (blocking still works).
import { useEffect, useState } from 'react'
import { host } from '../supabase'
import { Icon, type IconName } from '../ui/Icon'
import { Btn, useNarrow } from '../ui/kit'
import { DOWNLOADS } from '../pages/SettingsPhone'

const LATER_KEY = 'gk.pchealth.later'
const LATER_MS = 3 * 24 * 3600_000
/** How long the extension gets to answer before the card shows (it answers within a few ms when there). */
const WAIT_MS = 3000

interface Problem { id: string; icon: IconName; title: string; line: string; action: string; rail: string; run: () => void }

type DesktopBridge = { info?(): string; setPaused?(on: boolean): void }
const desktop = () => (window as unknown as { GatekeeperDesktop?: DesktopBridge }).GatekeeperDesktop

const laterUntil = (id: string) => { try { return (JSON.parse(localStorage.getItem(LATER_KEY) ?? '{}') as Record<string, number>)[id] ?? 0 } catch { return 0 } }
function putAway(id: string) {
  try {
    const all = JSON.parse(localStorage.getItem(LATER_KEY) ?? '{}') as Record<string, number>
    all[id] = Date.now() + LATER_MS
    localStorage.setItem(LATER_KEY, JSON.stringify(all))
  } catch { /* private mode: it just stays */ }
}

/** Is the Gatekeeper extension running on this page? null while waiting for it to answer. */
export function useExtensionHere(): boolean | null {
  const [here, setHere] = useState<boolean | null>(null)
  useEffect(() => {
    const on = (e: MessageEvent) => { if (e.source === window && e.data?.type === 'gatekeeper:extension-here') setHere(true) }
    window.addEventListener('message', on)
    window.postMessage({ type: 'gatekeeper:extension-ping' }, location.origin)
    const t = window.setTimeout(() => setHere((h) => h ?? false), WAIT_MS)
    return () => { window.removeEventListener('message', on); window.clearTimeout(t) }
  }, [])
  return here
}

function useDesktopPaused(): [boolean, () => void] {
  const read = () => { try { const raw = desktop()?.info?.(); return raw ? JSON.parse(raw).tracking === false && !JSON.parse(raw).error : false } catch { return false } }
  const [paused, setPaused] = useState(read)
  useEffect(() => {
    if (!desktop()?.info) return
    const t = window.setInterval(() => setPaused(read()), 5000)
    const on = () => setPaused(read())
    window.addEventListener('focus', on)
    return () => { window.clearInterval(t); window.removeEventListener('focus', on) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return [paused, () => { try { desktop()?.setPaused?.(false) } catch { /* older app */ } setPaused(read()) }]
}

function useProblem(): Problem | null {
  const where = host()
  const inBrowser = where === 'web'
  const here = useExtensionHere()
  const [paused, resume] = useDesktopPaused()
  if (where === 'windows' && paused && desktop()?.setPaused) {
    return { id: 'paused', icon: 'pause', title: 'Tracking is paused', line: 'Time on this PC isn’t counted. Blocking still works.', action: 'Resume', rail: 'Resume', run: resume }
  }
  if (inBrowser && here === false) {
    const firefox = /Firefox\//.test(navigator.userAgent)
    const dl = DOWNLOADS.find((d) => d.key === (firefox ? 'firefox' : 'chrome'))
    return {
      id: 'extension', icon: 'extension', title: 'Add Gatekeeper to this browser',
      line: 'Sites in this browser aren’t counted or blocked.', action: 'Get it', rail: 'Extension',
      run: () => { if (dl) window.open(dl.href, '_blank', 'noopener') },
    }
  }
  return null
}

export function PcHealth() {
  const narrow = useNarrow()
  const p = useProblem()
  const [, redraw] = useState(0)
  if (narrow || !p || laterUntil(p.id) > Date.now()) return null
  return (
    <section className="side-health" aria-label={p.title} role="status">
      <span className="sh-head"><Icon name={p.icon} /><span className="sh-title">{p.title}</span></span>
      <span className="sh-line">{p.line}</span>
      <span className="sh-acts">
        <Btn kind="text" className="xs" onClick={() => { putAway(p.id); redraw((n) => n + 1) }}>Not now</Btn>
        <Btn kind="tonal" className="xs" onClick={p.run}>{p.action}</Btn>
      </span>
      {/* The rail (narrow windows): one item, the action itself. */}
      <button type="button" className="sh-rail state" onClick={p.run} aria-label={`${p.title}: ${p.action}`}>
        <span className="sh-rail-ico"><Icon name={p.icon} /><i className="nav-dot" /></span>{p.rail}
      </button>
    </section>
  )
}
