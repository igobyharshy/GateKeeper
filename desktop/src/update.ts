/**
 * Updates from inside the app. electron-updater reads latest.yml from the public updates repository
 * (igobyharshy/gatekeeper-updates, release "windows"; only installers live there, never the source).
 * When a newer build is there, the dashboard offers it (web/src/update.tsx); Update downloads it,
 * then Gatekeeper closes, installs it quietly and opens again, with everything kept.
 */
import { CancellationToken, autoUpdater } from 'electron-updater'
import { app } from 'electron'

export const FEED = 'https://github.com/igobyharshy/gatekeeper-updates/releases/download/windows'
/** Look again this often while the app runs (it always runs, in the tray). */
const EVERY_MS = 4 * 60 * 60_000

export type UpdateState = 'idle' | 'checking' | 'downloading' | 'installing' | 'failed'

export interface UpdateView {
  state: UpdateState
  /** This app's build number. */
  current: number
  latest?: { build: number; name: string; size?: number }
  progress?: number
  /** Bytes so far and in all, while it downloads. */
  done?: number
  total?: number
  /** Updating closes and reopens Gatekeeper. */
  restarts: true
  error?: string
}

const build = (v: string) => Number(v.split('.')[0]) || 0

let state: UpdateState = 'idle'
let latest: UpdateView['latest']
let progress = 0
let done = 0
let total = 0
let token: CancellationToken | null = null
let error: string | undefined
let manual = false
let listener: () => void = () => {}

function set(s: UpdateState, err?: string) {
  state = s
  error = err
  listener()
}

export function updateView(): UpdateView {
  const current = build(app.getVersion())
  const v: UpdateView = { state, current, restarts: true }
  if (latest && latest.build > current) v.latest = latest
  if (state === 'downloading') Object.assign(v, { progress, done, total: total || latest?.size })
  if (error) v.error = error
  return v
}

/** Starts checking (now, then every few hours). [onChange]: the dashboard re-reads [updateView]. */
export function startUpdates(onChange: () => void) {
  listener = onChange
  // Only in the installed app: a dev run has no installer to update.
  if (!app.isPackaged) return
  autoUpdater.setFeedURL({ provider: 'generic', url: FEED })
  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = false
  autoUpdater.on('update-available', (info) => {
    const file = info.files?.[0]
    latest = { build: build(info.version), name: `Build ${build(info.version)}`, size: file?.size }
    set('idle')
  })
  autoUpdater.on('update-not-available', () => set('idle'))
  autoUpdater.on('download-progress', (p) => {
    const next = Math.max(0, Math.min(1, p.percent / 100))
    done = p.transferred
    total = p.total
    if (next - progress >= 0.02 || next === 1) { progress = next; listener() }
  })
  autoUpdater.on('update-downloaded', () => {
    set('installing')
    // The installer shows only its small progress window (one click, no questions), then opens Gatekeeper again.
    setTimeout(() => autoUpdater.quitAndInstall(false, true), 1200)
  })
  autoUpdater.on('error', (e) => {
    if (state === 'idle') return // cancelled
    const wasDownloading = state === 'downloading'
    const disk = /ENOSPC/i.test(String(e?.message ?? ''))
    set(wasDownloading || manual ? 'failed' : 'idle',
      disk ? 'Not enough disk space. Free some up and try again.'
        : wasDownloading ? "Download stopped. Check your connection."
        : manual ? 'Couldn’t check for updates. Check your connection.' : undefined)
  })
  // Every start looks at once (a few seconds in, once the dashboard is up), then every few hours.
  setTimeout(() => checkForUpdate(false), 4_000)
  setInterval(() => checkForUpdate(false), EVERY_MS)
}

let lastCheck = 0
/** Opening the window looks again when the last look is over an hour old. */
export function checkIfStale() {
  if (Date.now() - lastCheck > 60 * 60_000) checkForUpdate(false)
}

/** [byHand]: Settings › Version's check, which says when it couldn't look. */
export function checkForUpdate(byHand: boolean) {
  if (!app.isPackaged || state === 'checking' || state === 'downloading' || state === 'installing') return
  manual = byHand
  lastCheck = Date.now()
  set('checking')
  autoUpdater.checkForUpdates().catch(() => { /* reported by 'error' */ })
}

/** Update: download the newer build, then install it. */
export function installUpdate() {
  if (!app.isPackaged || !updateView().latest || state === 'downloading' || state === 'installing') return
  progress = 0; done = 0; total = latest?.size ?? 0
  set('downloading')
  token = new CancellationToken()
  autoUpdater.downloadUpdate(token).catch(() => { /* reported by 'error', or cancelled */ })
}

/** Cancel, while it downloads. */
export function cancelUpdate() {
  if (state !== 'downloading') return
  token?.cancel()
  token = null
  set('idle')
}
