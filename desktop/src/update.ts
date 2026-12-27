/**
 * Updates from inside the app. electron-updater reads latest.yml from the public updates repository
 * (igobyharshy/gatekeeper-updates, release "windows"; only installers live there, never the source).
 * When a newer build is there, the dashboard offers it (web/src/update.tsx); Update downloads it,
 * then Gatekeeper closes, installs it quietly and opens again, with everything kept.
 */
import { autoUpdater } from 'electron-updater'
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
  error?: string
}

const build = (v: string) => Number(v.split('.')[0]) || 0

let state: UpdateState = 'idle'
let latest: UpdateView['latest']
let progress = 0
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
  const v: UpdateView = { state, current }
  if (latest && latest.build > current) v.latest = latest
  if (state === 'downloading') v.progress = progress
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
    if (next - progress >= 0.02 || next === 1) { progress = next; listener() }
  })
  autoUpdater.on('update-downloaded', () => {
    set('installing')
    // Quietly (the installer shows no wizard), then Gatekeeper opens again.
    setTimeout(() => autoUpdater.quitAndInstall(true, true), 500)
  })
  autoUpdater.on('error', () => {
    const wasDownloading = state === 'downloading'
    set(wasDownloading || manual ? 'failed' : 'idle',
      wasDownloading ? 'Couldn’t download the update. Check your connection.' : manual ? 'Couldn’t check for updates. Check your connection.' : undefined)
  })
  setTimeout(() => checkForUpdate(false), 30_000)
  setInterval(() => checkForUpdate(false), EVERY_MS)
}

/** [byHand]: Settings › Version's check, which says when it couldn't look. */
export function checkForUpdate(byHand: boolean) {
  if (!app.isPackaged || state === 'checking' || state === 'downloading' || state === 'installing') return
  manual = byHand
  set('checking')
  autoUpdater.checkForUpdates().catch(() => { /* reported by 'error' */ })
}

/** Update: download the newer build, then install it. */
export function installUpdate() {
  if (!app.isPackaged || !updateView().latest || state === 'downloading' || state === 'installing') return
  progress = 0
  set('downloading')
  autoUpdater.downloadUpdate().catch(() => { /* reported by 'error' */ })
}
