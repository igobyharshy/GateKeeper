// Updates from inside the app. The Android app (app/…/update/AppUpdate.kt) and the Windows app
// (desktop/src/update.ts) look for a newer build; this offers it and shows the download. In a
// browser, and in apps from before this, there's nothing here.
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Btn } from './ui/kit'

export interface UpdateView {
  state: 'idle' | 'checking' | 'downloading' | 'installing' | 'failed'
  current: number
  latest?: { build: number; name: string; size?: number }
  progress?: number
  error?: string
}

interface UpdateBridge { update?(): string; checkUpdate?(): void; installUpdate?(): void }

function bridge(): UpdateBridge | null {
  const w = window as unknown as { GatekeeperAndroid?: UpdateBridge; GatekeeperDesktop?: UpdateBridge }
  const b = w.GatekeeperAndroid ?? w.GatekeeperDesktop
  return b?.update ? b : null
}

function read(): UpdateView | null {
  try {
    const raw = bridge()?.update?.()
    return raw ? (JSON.parse(raw) as UpdateView) : null
  } catch {
    return null
  }
}

export const checkForUpdate = () => { try { bridge()?.checkUpdate?.() } catch { /* older app */ } }
export const installUpdate = () => { try { bridge()?.installUpdate?.() } catch { /* older app */ } }

/** This app's update state, live; null in a browser or an app that can't update itself. */
export function useUpdate(): UpdateView | null {
  const [v, setV] = useState(read)
  useEffect(() => {
    if (!bridge()) return
    const again = () => setV(read())
    window.addEventListener('gatekeeper:update', again)
    window.addEventListener('focus', again)
    return () => { window.removeEventListener('gatekeeper:update', again); window.removeEventListener('focus', again) }
  }, [])
  return v
}

/** Settings › Version: what the row says. */
export function versionLine(v: UpdateView | null, version: string | null | undefined): string {
  const now = version ?? 'Unknown'
  if (!v) return now
  if (v.state === 'downloading') return `Downloading ${v.latest?.name ?? 'update'} · ${Math.round((v.progress ?? 0) * 100)}%`
  if (v.state === 'installing') return `Installing ${v.latest?.name ?? 'update'}…`
  if (v.state === 'checking') return `${now} · Checking…`
  if (v.state === 'failed' && v.error) return v.error
  if (v.latest) return `${now} · ${v.latest.name} is ready`
  return `${now} · Up to date`
}

/** The Version row's button: Update when there is one, otherwise Check. */
export function versionAction(v: UpdateView | null): { label: string; run: () => void } | null {
  if (!v || v.state === 'downloading' || v.state === 'installing' || v.state === 'checking') return null
  return v.latest ? { label: 'Update', run: installUpdate } : { label: 'Check', run: checkForUpdate }
}

const LATER = 'gk-update-later'

/**
 * "Build 56 is ready · Later · Update", where snackbars appear, until you choose. Later hides it
 * until the next build; Settings › Version still offers it. While it downloads and installs, it
 * shows how far it is.
 */
export function UpdateOffer() {
  const v = useUpdate()
  const [later, setLater] = useState(() => { try { return Number(localStorage.getItem(LATER)) || 0 } catch { return 0 } })
  if (!v) return null
  const busy = v.state === 'downloading' || v.state === 'installing'
  if (!busy && (!v.latest || later >= v.latest.build)) return null
  const name = v.latest?.name ?? 'The update'
  const pct = Math.round((v.progress ?? 0) * 100)
  const dismiss = () => {
    if (!v.latest) return
    try { localStorage.setItem(LATER, String(v.latest.build)) } catch { /* private mode */ }
    setLater(v.latest.build)
  }
  return createPortal(
    <div className="snackbar update-snack" role="status" aria-live="polite">
      <span className="snack-text">
        {v.state === 'downloading' ? `Downloading ${name} · ${pct}%`
          : v.state === 'installing' ? `Installing ${name}…`
          : v.state === 'failed' && v.error ? v.error
          : `${name} is ready`}
      </span>
      {!busy && <Btn kind="text" onClick={dismiss}>Later</Btn>}
      {!busy && <Btn kind="text" onClick={installUpdate}>{v.state === 'failed' ? 'Try again' : 'Update'}</Btn>}
      {v.state === 'downloading' && (
        <span className="update-bar" role="progressbar" aria-label={`Downloading ${name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
          <span style={{ width: `${pct}%` }} />
        </span>
      )}
    </div>,
    document.body,
  )
}
