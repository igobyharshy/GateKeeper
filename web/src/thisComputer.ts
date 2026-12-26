// Which computer the dashboard is running on, for "This computer" in Strict Mode: the Windows app says
// (its device id), and in a browser the Gatekeeper extension does (the computer it is on, or the browser
// itself when it isn't on one). Elsewhere (a phone, a browser without the extension) it isn't known.
import { useEffect, useState } from 'react'

let desktopId: string | null | undefined
let extensionId: string | null = null
const listeners = new Set<() => void>()

function fromDesktop(): string | null {
  if (desktopId !== undefined) return desktopId
  try {
    const raw = (window as unknown as { GatekeeperDesktop?: { info?(): string } }).GatekeeperDesktop?.info?.()
    desktopId = raw ? (JSON.parse(raw) as { deviceId?: string }).deviceId ?? null : null
  } catch { desktopId = null }
  return desktopId
}

if (typeof window !== 'undefined') {
  window.addEventListener('message', (e) => {
    if (e.source !== window || e.data?.type !== 'gatekeeper:extension-here' || typeof e.data.machine !== 'string') return
    if (extensionId === e.data.machine) return
    extensionId = e.data.machine
    listeners.forEach((l) => l())
  })
}

/** This computer's device id, or null when the dashboard can't tell. */
export const thisComputerId = (): string | null => fromDesktop() ?? extensionId

/** The same, kept current: the extension answers a moment after the page loads. */
export function useThisComputer(): string | null {
  const [id, setId] = useState(thisComputerId)
  useEffect(() => {
    const on = () => setId(thisComputerId())
    listeners.add(on)
    if (!fromDesktop()) window.postMessage({ type: 'gatekeeper:extension-ping' }, location.origin)
    return () => { listeners.delete(on) }
  }, [])
  return id
}
