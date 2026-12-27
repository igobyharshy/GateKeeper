// Updates from inside the app. The Android app (app/…/update/AppUpdate.kt) and the Windows app
// (desktop/src/update.ts) look for a newer build; this shows it and the download, and says so after.
// In a browser, and in apps from before this, there's nothing here.
//
// The flow, the same on a phone and a computer:
//   found        → "Build 57 is ready" where snackbars appear (Update, or × for later) and a dot on Settings;
//                  it stays findable: "Update available" in the computer's navigation panel above Strict
//                  Mode, and on the phone's dashboard once the snackbar is put away (UpdateEntry)
//   Update       → (phone, once) a sheet before Android's "Install unknown apps" page
//                → "Downloading Build 57 · 9 of 21 MB" with Cancel and a bar along the foot
//                → "Installing…" (phone: Android's own Update window) / "Restarting to update…" (computer)
//   reopened     → "Updated to Build 57" for a few seconds
//   went wrong   → what happened and Try again; Cancel in Android's window just leaves the offer
// Settings › This phone / This computer › Version says the same and has the same buttons.
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocation } from 'react-router-dom'
import { Btn, Confirm, IBtn } from './ui/kit'
import { Icon } from './ui/Icon'

export interface UpdateView {
  state: 'idle' | 'checking' | 'downloading' | 'installing' | 'failed'
  current: number
  latest?: { build: number; name: string; size?: number }
  progress?: number
  done?: number
  total?: number
  /** Phone: Update first opens Android's "Install unknown apps" for Gatekeeper (once). */
  needsPermission?: boolean
  error?: string
}

interface UpdateBridge { update?(): string; checkUpdate?(): void; installUpdate?(): void; cancelUpdate?(): void; info?(): string }

function bridge(): UpdateBridge | null {
  const w = window as unknown as { GatekeeperAndroid?: UpdateBridge; GatekeeperDesktop?: UpdateBridge }
  const b = w.GatekeeperAndroid ?? w.GatekeeperDesktop
  return b?.update ? b : null
}

const onPhone = () => !!(window as unknown as { GatekeeperAndroid?: unknown }).GatekeeperAndroid

function read(): UpdateView | null {
  try {
    const raw = bridge()?.update?.()
    return raw ? (JSON.parse(raw) as UpdateView) : null
  } catch {
    return null
  }
}

const ASK = 'gatekeeper:update-ask'
export const checkForUpdate = () => { try { bridge()?.checkUpdate?.() } catch { /* older app */ } }
export const cancelUpdate = () => { try { bridge()?.cancelUpdate?.() } catch { /* older app */ } }
/** Update: on a phone that hasn't allowed it yet, the sheet that explains Android's page comes first. */
export function startUpdate() {
  if (read()?.needsPermission) { window.dispatchEvent(new Event(ASK)); return }
  try { bridge()?.installUpdate?.() } catch { /* older app */ }
}

/** This app's update state, live; null in a browser or an app that can't update itself. */
export function useUpdate(): UpdateView | null {
  const [v, setV] = useState(read)
  useEffect(() => {
    if (!bridge()) return
    const again = () => setV(read())
    const vis = () => document.visibilityState === 'visible' && again()
    window.addEventListener('gatekeeper:update', again)
    window.addEventListener('focus', again)
    document.addEventListener('visibilitychange', vis)
    return () => { window.removeEventListener('gatekeeper:update', again); window.removeEventListener('focus', again); document.removeEventListener('visibilitychange', vis) }
  }, [])
  return v
}

/** A newer build is waiting (the dot on Settings). */
export const updateReady = (v: UpdateView | null) => !!v?.latest && v.state !== 'installing'

const mb = (b: number) => `${Math.round(b / 1e6)} MB`
const soFar = (v: UpdateView) => v.total ? `${Math.min(Math.round((v.done ?? 0) / 1e6), Math.round(v.total / 1e6))} of ${mb(v.total)}` : `${Math.round((v.progress ?? 0) * 100)}%`
/** "Couldn’t download Build 57. Check your connection." → what happened, and what to do. */
const splitError = (e?: string): [string, string | null] => {
  const m = (e ?? 'Something went wrong. Try again.').match(/^(.+?\.)\s+(.+)$/)
  return m ? [m[1].replace(/\.$/, ''), m[2].replace(/\.$/, '')] : [(e ?? '').replace(/\.$/, ''), null]
}
const installingLine = (v: UpdateView) => onPhone() ? `Installing ${v.latest?.name ?? 'the update'}…` : 'Restarting to update…'

/** Settings › Version: what the row says. */
export function versionLine(v: UpdateView | null, version: string | null | undefined): string {
  const now = version ?? 'Unknown'
  if (!v) return now
  switch (v.state) {
    case 'downloading': return `Downloading · ${soFar(v)}`
    case 'installing': return installingLine(v)
    case 'checking': return 'Checking for updates…'
    case 'failed': return splitError(v.error)[0]
    default: return v.latest ? `${v.latest.name} is ready${v.latest.size ? ` · ${mb(v.latest.size)}` : ''}` : `${now} · Up to date`
  }
}

/** The Version row's button, in the same place in every state. */
export function versionAction(v: UpdateView | null): { label: string; run: () => void; primary?: boolean; disabled?: boolean } | null {
  if (!v || v.state === 'installing') return null
  if (v.state === 'downloading') return { label: 'Cancel', run: cancelUpdate }
  if (v.latest) return { label: v.state === 'failed' ? 'Try again' : 'Update', run: startUpdate, primary: true }
  if (v.state === 'failed') return { label: 'Try again', run: checkForUpdate }
  return { label: 'Check', run: checkForUpdate, disabled: v.state === 'checking' }
}

const LATER = 'gk-update-later'
const LATER_EVENT = 'gatekeeper:update-later'
const SEEN = 'gk-build-seen'
/** Pages whose Version row already says it all. */
const HAS_ROW = /^\/settings(\/(phone|computer))?\/?$/

function readLater(): number {
  try { return Number(JSON.parse(localStorage.getItem(LATER) ?? '0')?.build ?? localStorage.getItem(LATER)) || 0 } catch { return 0 }
}

/** × on the offer puts it away for this build (a newer build offers itself again); "Update available" stays. */
function useLater(): [number, (build: number) => void] {
  const [later, setLater] = useState(readLater)
  useEffect(() => {
    const again = () => setLater(readLater())
    window.addEventListener(LATER_EVENT, again)
    return () => window.removeEventListener(LATER_EVENT, again)
  }, [])
  const put = (build: number) => {
    try { localStorage.setItem(LATER, JSON.stringify({ build })) } catch { /* private mode */ }
    setLater(build)
    window.dispatchEvent(new Event(LATER_EVENT))
  }
  return [later, put]
}

/** The offer, the download, "Updated to Build N", and the phone's one-time sheet. Mounted once (App.tsx). */
export function UpdateHost() {
  const v = useUpdate()
  const { pathname } = useLocation()
  const [later, putLater] = useLater()
  const [asking, setAsking] = useState(false)
  const [updated, setUpdated] = useState<number | null>(null)

  // Reopened on a newer build than last time: say so once.
  useEffect(() => {
    if (!v) return
    try {
      const seen = Number(localStorage.getItem(SEEN)) || 0
      if (seen && v.current > seen) setUpdated(v.current)
      if (v.current !== seen) localStorage.setItem(SEEN, String(v.current))
    } catch { /* private mode */ }
  }, [v?.current]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (updated == null) return
    const t = window.setTimeout(() => setUpdated(null), 5000)
    return () => window.clearTimeout(t)
  }, [updated])
  useEffect(() => {
    const ask = () => setAsking(true)
    window.addEventListener(ASK, ask)
    return () => window.removeEventListener(ASK, ask)
  }, [])

  if (!v) return null
  const sheet = asking && (
    <Confirm title="Let Gatekeeper update itself?" confirm="Open settings" onClose={() => setAsking(false)}
      body="Android asks once. Turn on Allow from this source, then come back and the update carries on."
      onConfirm={() => { try { bridge()?.installUpdate?.() } catch { /* older app */ } }} />
  )

  const busy = v.state === 'downloading' || v.state === 'installing'
  const snoozed = !!v.latest && later >= v.latest.build
  const offer = !HAS_ROW.test(pathname) && !!v.latest && (busy || (!snoozed && (v.state === 'idle' || v.state === 'failed')))
  const name = v.latest?.name ?? 'The update'
  const pct = Math.round((v.progress ?? 0) * 100)
  const snooze = () => { if (v.latest) putLater(v.latest.build) }

  let snack: React.ReactNode = null
  if (offer) {
    const [title, sub] =
      v.state === 'downloading' ? [`Downloading ${name}`, soFar(v)]
        : v.state === 'installing' ? [installingLine(v), onPhone() ? 'Tap Update if Android asks' : 'Gatekeeper opens again in a moment']
        : v.state === 'failed' ? splitError(v.error)
        : [`${name} is ready`, onPhone() ? `${v.latest?.size ? `${mb(v.latest.size)} · ` : ''}Gatekeeper reopens by itself` : 'Gatekeeper restarts to update']
    snack = (
      <div className={`snackbar update-snack ${v.state}`} role="status" aria-live="polite">
        {v.state === 'failed' && <Icon name="warn" className="lead" />}
        <span className="snack-text"><span className="snack-title">{title}</span>{sub && <span className="snack-sub">{sub}</span>}</span>
        {v.state === 'downloading' && <Btn kind="text" onClick={cancelUpdate}>Cancel</Btn>}
        {!busy && <Btn kind="text" onClick={startUpdate}>{v.state === 'failed' ? 'Try again' : 'Update'}</Btn>}
        {!busy && <IBtn icon="close" label="Later" onClick={snooze} />}
        {busy && (
          <span className={`update-bar${v.state === 'installing' || !v.progress ? ' indeterminate' : ''}`} role="progressbar" aria-label={title}
            aria-valuemin={0} aria-valuemax={100} aria-valuenow={v.state === 'downloading' ? pct : undefined}>
            <span style={v.state === 'downloading' && v.progress ? { transform: `scaleX(${v.progress})` } : undefined} />
          </span>
        )}
      </div>
    )
  } else if (updated != null) {
    snack = (
      <div className="snackbar update-snack done" role="status" aria-live="polite">
        <Icon name="checkCircle" className="lead" />
        <span className="snack-text">Updated to Build {updated}</span>
      </div>
    )
  }
  return <>{snack && createPortal(snack, document.body)}{sheet}</>
}

/**
 * "Update available", where it stays until it's installed. On a computer: in the navigation panel, right
 * above Strict Mode, always while there's a newer build (it follows the download too). On the phone: at
 * the top of the dashboard, once the snackbar has been put away (while it shows, it says the same).
 */
export function UpdateEntry({ where }: { where: 'side' | 'dashboard' }) {
  const v = useUpdate()
  const [later] = useLater()
  if (!v?.latest) return null
  const name = v.latest.name
  const pct = Math.round((v.progress ?? 0) * 100)
  const busy = v.state === 'downloading' || v.state === 'installing'
  const failed = v.state === 'failed'

  if (where === 'side') {
    const sub = v.state === 'downloading' ? `${pct}%` : v.state === 'installing' ? 'Restarting' : failed ? 'Try again' : name
    const label = v.state === 'downloading' ? 'Downloading' : v.state === 'installing' ? 'Updating' : failed ? 'Update stopped' : 'Update available'
    const tip = busy ? versionLine(v, null) : failed ? splitError(v.error).join('. ') : `${name} is ready. Gatekeeper restarts to update.`
    return (
      <button type="button" className={`strict-chip update-chip state ${v.state}`} onClick={busy ? undefined : startUpdate} aria-disabled={busy || undefined}
        aria-label={`${label}: ${sub}`} data-tip={tip}>
        <Icon name={failed ? 'warn' : 'download'} size={18} />
        <span className="col" style={{ minWidth: 0, padding: '6px 0' }}>
          <span className="ellipsis">{label}</span>
          <span className="ellipsis t-bs">{sub}</span>
        </span>
        {v.state === 'downloading' && <span className="update-line" aria-hidden><span style={{ transform: `scaleX(${v.progress ?? 0})` }} /></span>}
      </button>
    )
  }

  // The phone's dashboard: only once the snackbar is put away, and not while it shows the download.
  if (busy || later < v.latest.build) return null
  return (
    <section className="update-card" aria-label="Update available">
      <span className="uc-icon"><Icon name={failed ? 'warn' : 'download'} /></span>
      <span className="uc-text">
        <span className="uc-title">{failed ? splitError(v.error)[0] : 'Update available'}</span>
        <span className="uc-line">{failed ? splitError(v.error)[1] ?? name : `${name}${v.latest.size ? ` · ${mb(v.latest.size)}` : ''}`}</span>
      </span>
      <Btn kind="tonal" onClick={startUpdate}>{failed ? 'Try again' : 'Update'}</Btn>
    </section>
  )
}
