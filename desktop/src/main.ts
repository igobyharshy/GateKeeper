/**
 * Gatekeeper for Windows. The window is the hosted web app (so it updates without reinstalling);
 * this process adds what a web page can't do: tracking the foreground app and window title,
 * storing it offline, and syncing it to Supabase.
 *
 * The web app owns the sign-in and refreshes the tokens; it hands the session over through the
 * preload bridge on every change. This process never refreshes tokens itself, so the two never
 * fight over Supabase's rotating refresh token. The window is hidden, not closed, so the web app
 * keeps running in the tray.
 */
import { app, BrowserWindow, Menu, Notification, Tray, globalShortcut, ipcMain, screen, nativeImage, net, powerMonitor, safeStorage, shell, nativeTheme } from 'electron'
import { readFileSync, writeFileSync, existsSync, mkdirSync, renameSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import os from 'node:os'
import { randomUUID } from 'node:crypto'
import * as sb from '../../shared/sbrest'
import { type BlockSet, type StrictSettings, type TrackingSettings } from '../../shared/model'
import { activeQuick, addQuick, removeQuick, untilTomorrow, type QuickBlock } from '../../shared/quickBlocks'
type ProtectionSettings = { pause?: boolean }
import { PAUSE_SECONDS, pauseOn } from '../../shared/profiles'
import { forDevice } from '../../shared/profiles'
import { computerLocked, nextHeld, type Held, type StrictComputerRow } from '../../shared/strictHold'
import { BackgroundTracker, Tracker, seenApps, type Chosen, type Ev } from './tracker'
import { Blocker, appSets, trusted, type Blocked, type InUse } from './blocker'
import { Flow, FLOW_DEFAULTS, type FlowAsk, type FlowPrefs, type FlowView } from './flow'
import { soundPlaying } from './audio'
import { cancelUpdate, checkForUpdate, checkIfStale, installUpdate, startUpdates, updateView } from './update'
import { closeWindow, endProcess, foreground, fullScreen, identities, win32Error, windowList } from './win32'
import { STORE_IDS, browserStatus, policyScript, runElevated, type Ids } from './browsers'

const POLL_MS = 2000
const AFK_MS = 3 * 60_000
/** Apps counted in the background keep counting without mouse or keys (a call, a video) this long. */
const BG_IDLE_MS = 30 * 60_000
const SYNC_MS = 60_000
const VERSION = `Build ${app.getVersion().split('.')[0]}`
const WEB = process.env.GATEKEEPER_WEB_URL || sb.WEB_APP_URL

// ---- storage ---------------------------------------------------------------------------------

const dir = app.getPath('userData')
mkdirSync(dir, { recursive: true })
const file = (n: string) => join(dir, n)

function readJson<T>(name: string, fallback: T): T {
  try {
    return JSON.parse(readFileSync(file(name), 'utf8'))
  } catch {
    return fallback
  }
}

function writeJson(name: string, value: unknown) {
  const tmp = file(name + '.tmp')
  writeFileSync(tmp, JSON.stringify(value))
  renameSync(tmp, file(name))
}

interface Config {
  deviceId: string
  registered: boolean
  openAtLogin: boolean
  paused: boolean
  /** Quick Strict's last length (minutes). */
  quickMinutes?: number
  /** Where the window was, so it opens there again. */
  window?: { x: number; y: number; width: number; height: number; max: boolean }
  /** The flow timer and the check (this PC only, like the phone's). */
  flow?: Partial<FlowPrefs>
  /** Today's seconds in each app, for the float timer (flow.ts). */
  flowToday?: { day: string; apps: Record<string, number> }
  /** Where the timer chip was dragged to (screen coordinates). */
  timerAt?: { x: number; y: number }
  /** Gatekeeper is locked in this computer's browsers by policy (browsers.ts). */
  browserLock?: boolean
}

const config: Config = { deviceId: randomUUID(), registered: false, openAtLogin: true, paused: false, ...readJson<Partial<Config>>('config.json', {}) }
const saveConfig = () => writeJson('config.json', config)
saveConfig()

let queue: Record<string, Ev> = readJson('queue.json', {})
const saveQueue = () => writeJson('queue.json', queue)

function loadSession(): sb.Session | null {
  try {
    if (!existsSync(file('session.bin'))) return null
    const raw = readFileSync(file('session.bin'))
    const text = safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(raw) : raw.toString('utf8')
    return JSON.parse(text)
  } catch {
    return null
  }
}

function saveSession(s: sb.Session | null) {
  const text = JSON.stringify(s)
  writeFileSync(file('session.bin'), safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(text) : Buffer.from(text))
}

let session: sb.Session | null = null
let lastSync: { at: number; ok: boolean; message?: string } | null = null

/** Profiles and background apps from the account, kept for offline use. */
interface Rules { sets: BlockSet[]; background: Chosen[] }
let rules: Rules = { sets: [], background: [], ...readJson<Partial<Rules>>('rules.json', {}) }
const blocker = new Blocker(readJson('allowance.json', {}))
// Which app each exe really is, so a renamed one is still blocked (identity.ts).
Object.assign(identities.table, readJson('identities.json', {}))
trusted.windowsDir = `${(process.env.SystemRoot || 'C:\\Windows').toLowerCase().replace(/\\+$/, '')}\\`
trusted.selfDir = `${dirname(process.execPath).toLowerCase()}\\`
let allowanceDirty = false

// ---- tracking --------------------------------------------------------------------------------

const tracker = new Tracker({ pollMs: POLL_MS, afkMs: AFK_MS })
const background = new BackgroundTracker({ pollMs: POLL_MS, idleMs: BG_IDLE_MS })
let locked = false
let lastTick = 0
let lastSoundAt = 0

function enqueue(evs: Ev[]) {
  if (!evs.length) return
  for (const e of evs) queue[e.id] = { ...e }
  saveQueue()
}

function poll() {
  const now = Date.now()
  const dt = lastTick && now - lastTick < POLL_MS * 5 ? (now - lastTick) / 1000 : 0
  lastTick = now
  const sample = locked ? null : foreground()
  const systemIdle = powerMonitor.getSystemIdleTime() * 1000
  const full = !!sample && fullScreen()
  // Sound playing (a video, music) is you watching or listening: away starts after the last input or sound (Build 28).
  if (sample && soundPlaying(now)) lastSoundAt = now
  const idleMs = full ? 0 : Math.min(systemIdle, lastSoundAt ? now - lastSoundAt : Infinity)
  if (!config.paused) enqueue(tracker.beat(sample, now, idleMs))
  flowStep(sample && !ownWindow(sample) ? sample : null, idleMs >= AFK_MS, full, now)

  // The window list is only needed for background apps and app blocking.
  const blocking = appSets(rules.sets).length > 0 || activeQuick(quick, now).some((x) => x.kind === 'app')
  if (locked || (!blocking && !rules.background.length)) {
    if (background.cur.size) enqueue(background.flush(now))
    return
  }
  const wins = windowList()
  if (!config.paused) enqueue(background.beat(rules.background, seenApps(wins), sample?.app ?? null, now, systemIdle))
  if (!blocking) return

  // Allowances count the app in front (while you're at the computer) and apps counted in the background.
  const inUse: InUse[] = [...background.cur.values()]
  if (sample && idleMs < AFK_MS) inUse.push(sample)
  if (dt > 0 && blocker.count(rules.sets, inUse, dt, new Date(now))) allowanceDirty = true
  if (blocker.opened(rules.sets, sample && idleMs < AFK_MS ? sample : null, new Date(now))) allowanceDirty = true
  const act = blocker.check(rules.sets, wins, new Date(now), quick)
  for (const w of act.close) closeWindow(w)
  for (const p of act.end) endProcess(p.pid)
  // A closed app gets the block window; its notification is only for when the window can't show.
  if (act.blocked.length) showBlock(act.blocked[0])
  for (const n of act.notices) if (!(act.blocked.length && n.key.startsWith('closed:'))) notify(n.title, n.body)
}

function notify(title: string, body: string) {
  try {
    if (Notification.isSupported()) new Notification({ title, body, icon: asset('icon.png'), silent: false }).show()
  } catch {
    /* no notifications on this system */
  }
}

/** Saves the open event too (it keeps its id, so it's updated in place later). */
function checkpoint() {
  const open = [tracker.cur, ...background.cur.values()].filter((c): c is Ev => !!c && c.end - c.start >= 1000)
  enqueue(open)
  if (allowanceDirty) {
    writeJson('allowance.json', blocker.usage)
    allowanceDirty = false
  }
  if (identities.dirty) {
    writeJson('identities.json', identities.table)
    identities.dirty = false
  }
}

function stopTracking() {
  const now = Date.now()
  enqueue([...tracker.flush(now), ...background.flush(now)])
}

/** Profiles (for app blocking) and the apps to count in the background, from the account. */
async function refreshRules(token: string) {
  const [sets, st] = await Promise.all([
    sb.select<BlockSet>(token, 'block_sets', 'select=id,name,enabled,position,config&order=position'),
    sb.select<{ tracking: TrackingSettings | null; strict: StrictSettings | null; protection: ProtectionSettings | null; appearance: { theme?: string; accent?: string; style?: string } | null; quick_blocks: QuickBlock[] | null; day_start_minute: number | null }>(token, 'settings', 'select=tracking,strict,protection,appearance,quick_blocks,day_start_minute'),
  ])
  // This computer's own Strict Mode (strict_computers); none yet reads as off.
  strictPcs = await sb.select<StrictComputerRow>(token, 'strict_computers', 'select=device_id,strict').catch(() => strictPcs)
  writeJson('strict-pcs.json', strictPcs)
  dayStart = st[0]?.day_start_minute ?? 0
  strict = st[0]?.strict ?? null
  protection = st[0]?.protection ?? null
  appearance = st[0]?.appearance ?? null
  updateTray()
  // Locked, this computer keeps every block it had and takes only stricter changes (shared/strictHold.ts),
  // so a change on another device can't loosen it. The held copy is on disk, so a restart keeps it.
  const fresh: Held = { sets: forDevice(sets, [config.deviceId]), quick: st[0]?.quick_blocks ?? [], distractions: {} }
  held = nextHeld(pcLocked(), held, { sets: rules.sets, quick, distractions: {} }, fresh)
  writeJson('held.json', held)
  quick = held?.quick ?? fresh.quick
  rules = { sets: held?.sets ?? fresh.sets, background: (st[0]?.tracking?.background ?? []).map((b) => ({ app: b.app.toLowerCase(), when: b.when === 'running' ? 'running' : 'visible' })) }
  writeJson('rules.json', rules)
}

// ---- sync ------------------------------------------------------------------------------------

let syncing = false
async function sync() {
  if (syncing) return
  checkpoint()
  const s = session
  // The web app refreshes tokens; wait for it if this one is stale.
  if (!s || s.expires_at - 30 < Date.now() / 1000 || !net.isOnline()) return
  syncing = true
  try {
    if (!config.registered) {
      const found = await sb.select(s.access_token, 'devices', `select=id&id=eq.${config.deviceId}`)
      if (found.length === 0) {
        await sb.upsert(s.access_token, 'devices', [
          { id: config.deviceId, user_id: s.user.id, kind: 'windows', name: os.hostname(), platform: `Windows ${os.release()}`, app_version: VERSION },
        ])
      }
      config.registered = true
      saveConfig()
    }
    await sb.patch(s.access_token, 'devices', `id=eq.${config.deviceId}`, { last_seen_at: new Date().toISOString(), app_version: VERSION })
    const evs = Object.values(queue)
    for (let i = 0; i < evs.length; i += 300) {
      const batch = evs.slice(i, i + 300)
      try {
        await sb.upsert(
          s.access_token,
          'usage_events',
          batch.map((e) => ({
            id: e.id,
            user_id: s.user.id,
            device_id: config.deviceId,
            source: e.source ?? 'window',
            app: e.app,
            app_name: e.appName,
            title: e.title,
            started_at: new Date(e.start).toISOString(),
            duration_s: Math.min(86400, Math.round((e.end - e.start) / 1000)),
          })),
        )
      } catch (e) {
        if (e instanceof sb.SbError && e.status === 409) {
          config.registered = false // removed on the web; register again
          saveConfig()
        }
        throw e
      }
      for (const e of batch) if (queue[e.id] && queue[e.id].end === e.end) delete queue[e.id]
      saveQueue()
    }
    // Profiles and background apps; a failure here keeps the last copy and doesn't fail the sync.
    await refreshRules(s.access_token).catch(() => {})
    lastSync = { at: Date.now(), ok: true }
    // Let the dashboard pick up the new numbers right away.
    if (evs.length && win && !win.isDestroyed()) win.webContents.executeJavaScript("window.dispatchEvent(new Event('gatekeeper:synced'))").catch(() => {})
  } catch (e: any) {
    lastSync = { at: Date.now(), ok: false, message: String(e?.message ?? e) }
  } finally {
    syncing = false
    updateTray()
  }
}

// ---- Quick Strict ----------------------------------------------------------------------------
// One click (or Ctrl+Alt+Shift+L anywhere) locks this computer's Strict Mode for a while, through the same
// database function as the dashboard and the extension's block page. Nothing ends it early.

/** The old account-wide Strict Mode (it still counts wherever it is on), the 10-second pause setting and the dashboard's theme, as of the last sync. */
let strict: StrictSettings | null = null
/** Each computer's own Strict Mode, as of the last sync; this one's is the row for config.deviceId. */
let strictPcs: StrictComputerRow[] = readJson<StrictComputerRow[]>('strict-pcs.json', [])
/** What this computer blocks with while it is locked; null while it isn't. */
let held: Held | null = readJson<Held | null>('held.json', null)
const ownStrict = () => strictPcs.find((r) => r.device_id === config.deviceId)?.strict ?? null
/** Is this computer locked: its own Strict Mode, or the old one for every computer. */
const pcLocked = () => computerLocked(strictPcs, config.deviceId, strict)
/** Quick blocks from any device (settings.quick_blocks), and the account's day start for "until tomorrow". */
let quick: QuickBlock[] = []
let dayStart = 0
let protection: ProtectionSettings | null = null
let appearance: { theme?: string; accent?: string; style?: string } | null = null
const QUICK_LENGTHS = [5, 15, 60, 120, 240, 480]
const QUICK_KEY = 'Control+Alt+Shift+L'
const quickMinutes = () => Math.min(1440, Math.max(1, config.quickMinutes ?? 15))
const clockAt = (t: number) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
export function fmtLen(m: number): string {
  if (m < 60) return `${m} min`
  const h = Math.floor(m / 60), r = m % 60
  return r === 0 ? (h === 1 ? '1 hour' : `${h} hours`) : `${h} h ${r} min`
}
const quickUntil = () => {
  const u = Math.max(strict?.quickUntil ?? 0, ownStrict()?.quickUntil ?? 0)
  return u > Date.now() ? u : null
}

async function quickLock(minutes = quickMinutes(), tell = true) {
  const s = session
  config.quickMinutes = minutes
  saveConfig()
  if (!s || s.expires_at - 30 < Date.now() / 1000) {
    notify('Couldn’t lock', 'Open Gatekeeper and sign in, then try again.')
    return
  }
  try {
    const own = await sb.rpc<StrictSettings>(s.access_token, 'pc_strict_quick', { p_device: config.deviceId, p_minutes: minutes })
    // Hold what it blocks right now, before the next sync.
    held = nextHeld(true, held, { sets: rules.sets, quick, distractions: {} }, { sets: rules.sets, quick, distractions: {} })
    writeJson('held.json', held)
    strictPcs = [...strictPcs.filter((r) => r.device_id !== config.deviceId), { device_id: config.deviceId, strict: own }]
    writeJson('strict-pcs.json', strictPcs)
    if (tell) notify('Strict Mode is locked', `This computer stays locked until ${clockAt(quickUntil() ?? Date.now() + minutes * 60_000)}. Nothing ends it early.`)
    // The dashboard shows the lock now, not at its next reload.
    if (win && !win.isDestroyed()) win.webContents.executeJavaScript("window.dispatchEvent(new Event('gatekeeper:synced'))").catch(() => {})
  } catch (e: any) {
    notify('Couldn’t lock', net.isOnline() ? String(e?.message ?? e) : 'You’re offline. Connect and try again.')
  }
  updateTray()
  // A running lock leaves the tray when it ends.
  const u = quickUntil()
  if (u) setTimeout(updateTray, Math.min(u - Date.now() + 1000, 2 ** 31 - 1))
}

function quickMenu(): Electron.MenuItemConstructorOptions[] {
  const until = quickUntil()
  if (until) return [{ label: `Strict Mode locked until ${clockAt(until)}`, enabled: false }]
  // Already locked another way: nothing to add.
  if (pcLocked()) return [{ label: 'Strict Mode is locked', enabled: false }]
  return [
    { label: `Lock for ${fmtLen(quickMinutes())}`, accelerator: QUICK_KEY, enabled: !!session, click: () => void quickLock() },
    { label: 'Lock for', enabled: !!session, submenu: QUICK_LENGTHS.map((m) => ({ label: fmtLen(m), type: 'radio' as const, checked: m === quickMinutes(), click: () => void quickLock(m) })) },
  ]
}

// ---- block window and pause --------------------------------------------------------------------
// The block window opens where the closed app was (its monitor's middle), says why and lets you go back;
// the same app again within a minute brings the same window back instead of another. The pause comes
// before quitting and pausing tracking, like the dashboard's before loosening a profile.

let small: BrowserWindow | null = null
let smallDone: ((ok: boolean, minutes?: number) => void) | null = null
let lastBlock = { app: '', at: 0 }

/** How wide each small window is, and a first guess at its height until its page says how tall it is. */
const SMALL = { block: [480, 230], pause: [400, 170], check: [340, 190] } as const
let smallCorner = false

/** The middle of the monitor in use, or its bottom-right corner above the timer. */
function placeSmall(w: number, h: number, corner: boolean) {
  const area = screen.getDisplayNearestPoint(small && !small.isDestroyed() ? small.getBounds() : screen.getCursorScreenPoint()).workArea
  return corner
    ? { x: area.x + area.width - w - 24, y: area.y + area.height - h - CHIP.h - 40 }
    : { x: Math.round(area.x + (area.width - w) / 2), y: Math.round(area.y + (area.height - h) / 2) }
}

function openSmall(page: 'block' | 'pause' | 'check', params: Record<string, string | number | null | undefined>, onDone?: (ok: boolean, minutes?: number) => void, opts: { corner?: boolean } = {}) {
  const query: Record<string, string> = { theme: appearance?.theme ?? 'system', accent: appearance?.accent ?? 'purple', style: appearance?.style ?? 'default' }
  for (const [k, v] of Object.entries(params)) if (v != null) query[k] = String(v)
  smallDone?.(false)
  smallDone = onDone ?? null
  // A different kind of window (the check after a block) starts afresh, sized and placed for it.
  if (small && !small.isDestroyed() && small.webContents.getURL().indexOf(`/${page}.html`) < 0) { small.removeAllListeners('closed'); small.destroy(); small = null }
  if (!small || small.isDestroyed()) {
    const [w, h] = SMALL[page]
    smallCorner = !!opts.corner
    small = new BrowserWindow({
      width: w, height: h, ...placeSmall(w, h, smallCorner), useContentSize: true, focusable: true,
      resizable: false, minimizable: false, maximizable: false, fullscreenable: false, alwaysOnTop: true, skipTaskbar: false,
      show: false, title: 'Gatekeeper', icon: asset('icon.ico'), autoHideMenuBar: true,
      backgroundColor: smallDark() ? '#1d1b20' : '#ffffff',
      webPreferences: { preload: join(__dirname, 'window-preload.cjs'), contextIsolation: true, sandbox: true },
    })
    small.on('closed', () => { small = null; const d = smallDone; smallDone = null; d?.(false) })
    // Shown once its page has said how tall it is (gk:win-fit), so it never opens at one size and jumps to another.
    const mine = small
    small.once('ready-to-show', () => setTimeout(() => { if (small === mine) revealSmall() }, 250))
    small.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    small.webContents.on('will-navigate', (e) => e.preventDefault())
  } else {
    small.show()
    small.focus()
  }
  small.loadFile(asset(`${page}.html`), { query })
}

const smallDark = () => (appearance?.theme === 'dark' ? true : appearance?.theme === 'light' ? false : nativeTheme.shouldUseDarkColors)

function revealSmall() {
  if (!small || small.isDestroyed() || small.isVisible()) return
  if (smallCorner) small.showInactive()
  else { small.show(); small.focus() }
}

ipcMain.on('gk:win-fit', (e, height: number) => {
  if (!small || small.isDestroyed() || e.sender !== small.webContents || !(height > 0)) return
  const [w, old] = small.getContentSize()
  const h = Math.min(640, Math.round(height))
  if (h !== old) {
    small.setContentSize(w, h)
    // Placed when it opens; later it grows where it is, so the buttons you're looking at don't move away.
    if (!small.isVisible()) { const [fw, fh] = small.getSize(); const at = placeSmall(fw, fh, smallCorner); small.setPosition(at.x, at.y) }
  }
  revealSmall()
})
/** Quick Strict's lengths as Windows' own menu, under the block window's button. */
ipcMain.handle('gk:win-lengths', (_e, x: number, y: number, now: number) => new Promise<number | null>((resolve) => {
  if (!small || small.isDestroyed()) { resolve(null); return }
  Menu.buildFromTemplate(QUICK_LENGTHS.map((m) => ({ label: `Lock for ${fmtLen(m)}`, type: 'radio' as const, checked: m === now, click: () => resolve(m) })))
    .popup({ window: small, x: Math.round(x), y: Math.round(y), callback: () => setTimeout(() => resolve(null), 200) })
}))

function showBlock(b: Blocked) {
  const now = Date.now()
  const again = lastBlock.app === b.app && now - lastBlock.at < 60_000 && small && !small.isDestroyed()
  lastBlock = { app: b.app, at: now }
  if (again) { small!.show(); small!.focus(); return }
  // A block you chose (Blocked for now) can be undone from its window, outside Strict Mode.
  const own = b.setName === 'Blocked for now' && !!session && !pcLocked()
  try {
    openSmall('block', {
      appName: b.appName, set: b.setName, rule: b.rule, until: b.until, allowance: b.allowanceMinutes, used: Math.round(b.usedS),
      quick: session && !pcLocked() ? 1 : 0, quickUntil: quickUntil(), minutes: quickMinutes(), unblock: own ? 1 : 0,
    }, (ok, minutes) => { if (ok && minutes === -2) void quickUnblockApp(b.app) })
  } catch {
    notify(`${b.appName} is blocked`, `${b.setName}: blocked right now.`)
  }
}

/** Runs [then] after the 10-second pause (at once when the pause is off in Settings › Blocking). */
function afterPause(title: string, line: string, then: () => void) {
  if (protection && !pauseOn(protection)) { then(); return }
  openSmall('pause', { title, line, seconds: PAUSE_SECONDS }, (ok) => { if (ok) then() })
}

ipcMain.handle('gk:win-quick', async (_e, minutes: number) => {
  await quickLock(Math.min(1440, Math.max(1, Math.round(minutes) || 15)), false)
  const u = quickUntil()
  return u ? { until: u } : { error: session ? 'Couldn’t lock. Check your connection and try again.' : 'Open Gatekeeper and sign in first.' }
})
ipcMain.on('gk:win-done', (_e, ok: boolean, minutes?: number) => {
  const d = smallDone
  smallDone = null
  d?.(ok, minutes)
  small?.close()
})

// ---- flow timer and check ----------------------------------------------------------------------
// The timer is a small chip that stays on top, never takes focus and can be dragged anywhere; a click
// opens its menu. The check is a small card in the screen's corner, shown without taking focus, so
// typing goes on where it was.

const flow = new Flow({ ...FLOW_DEFAULTS, ...config.flow })
if (config.flowToday) flow.today = config.flowToday
let flowSavedAt = 0
let chip: BrowserWindow | null = null
let chipView: FlowView | null = null
let asking: FlowAsk | null = null
const CHIP = { w: 148, h: 44 }
const ownWindow = (s: InUse) => s.app === 'gatekeeper.exe' || s.app === 'electron.exe'

function flowStep(fg: InUse | null, idle: boolean, full: boolean, now: number) {
  const { view, ask } = flow.step(fg, idle, rules.sets, blocker.usage, new Date(now), full)
  // Today's time per app survives a restart: saved every few minutes.
  if (now - flowSavedAt > 5 * 60_000) { flowSavedAt = now; config.flowToday = flow.today; saveConfig() }
  showChip(view)
  if (ask && !asking) showCheck(ask)
}

function chipPlace() {
  const area = screen.getPrimaryDisplay().workArea
  const at = config.timerAt
  const on = at && screen.getAllDisplays().some((d) => at.x >= d.workArea.x && at.y >= d.workArea.y && at.x + CHIP.w <= d.workArea.x + d.workArea.width && at.y + CHIP.h <= d.workArea.y + d.workArea.height)
  return on ? at! : { x: area.x + area.width - CHIP.w - 24, y: area.y + area.height - CHIP.h - 24 }
}

function showChip(view: FlowView | null) {
  chipView = view
  if (!view) { if (chip && !chip.isDestroyed() && chip.isVisible()) chip.hide(); return }
  if (!chip || chip.isDestroyed()) {
    const at = chipPlace()
    chip = new BrowserWindow({
      ...CHIP, ...at, frame: false, transparent: true, resizable: false, movable: true, minimizable: false, maximizable: false, fullscreenable: false,
      focusable: false, skipTaskbar: true, alwaysOnTop: true, hasShadow: false, show: false, title: 'Gatekeeper timer',
      webPreferences: { preload: join(__dirname, 'window-preload.cjs'), contextIsolation: true, sandbox: true },
    })
    chip.setAlwaysOnTop(true, 'screen-saver')
    chip.setVisibleOnAllWorkspaces(true)
    chip.loadFile(asset('timer.html'), { query: { theme: appearance?.theme ?? 'system', accent: appearance?.accent ?? 'purple', style: appearance?.style ?? 'default' } })
    chip.webContents.once('did-finish-load', () => { if (chipView) { chip?.webContents.send('gk:timer', chipView); chip?.showInactive() } })
    chip.on('closed', () => { chip = null })
    return
  }
  if (chip.webContents.isLoading()) return
  chip.webContents.send('gk:timer', view)
  if (!chip.isVisible()) chip.showInactive()
}

ipcMain.on('gk:timer-move', (_e, dx: number, dy: number) => {
  if (!chip || chip.isDestroyed()) return
  const [x, y] = chip.getPosition()
  chip.setPosition(Math.round(x + dx), Math.round(y + dy))
})
// The pill's size changes with its text: the window follows, its right edge staying put (it sits on the right).
ipcMain.on('gk:timer-size', (_e, w: number, h: number) => {
  if (!chip || chip.isDestroyed()) return
  const W = Math.max(60, Math.min(400, Math.round(w))), H = Math.max(30, Math.min(120, Math.round(h)))
  const b = chip.getBounds()
  if (b.width === W && b.height === H) return
  chip.setBounds({ x: b.x + b.width - W, y: b.y + b.height - H, width: W, height: H })
})
ipcMain.on('gk:timer-moved', () => {
  if (!chip || chip.isDestroyed()) return
  const [x, y] = chip.getPosition()
  config.timerAt = { x, y }
  saveConfig()
})
ipcMain.on('gk:timer-menu', () => {
  const v = chipView
  if (!v) return
  const until = quickUntil()
  Menu.buildFromTemplate([
    { label: v.appName, enabled: false },
    { type: 'separator' },
    until ? { label: `Strict Mode locked until ${clockAt(until)}`, enabled: false }
      : pcLocked() ? { label: 'Strict Mode is locked', enabled: false }
      : { label: `Lock Strict Mode for ${fmtLen(quickMinutes())}`, enabled: !!session, click: () => void quickLock() },
    { label: `Block ${v.appName} until tomorrow`, enabled: !!session, click: () => void quickBlockApp(v.app, v.appName) },
    { type: 'separator' },
    { label: 'Hide for 15 min', click: () => { flow.hiddenUntil = Date.now() + 15 * 60_000; showChip(null) } },
    { label: `Never show in ${v.appName}`, click: () => setFlow({ hidden: [...flow.prefs.hidden, v.app] }) },
    { label: 'Float timer settings', click: () => openDashboard('/settings/timer') },
  ]).popup()
})

function showCheck(ask: FlowAsk) {
  asking = ask
  openSmall('check', { appName: ask.appName, minutes: ask.minutes, quick: session ? 1 : 0 }, (ok, minutes) => {
    const a = asking
    asking = null
    if (!a) return
    if (ok && minutes === -1) { flow.answer(a.app, null, Date.now()); void quickBlockApp(a.app, a.appName); return }
    if (ok && minutes) { flow.answer(a.app, minutes, Date.now()); return }
    // "Close it": the app closes as a blocked one does (politely, like its X).
    flow.answer(a.app, null, Date.now())
    if (ok) for (const w of windowList().filter((w) => w.app === a.app && w.visible)) closeWindow(w)
  }, { corner: true })
}

/** Ends a quick block early, on every device (the database refuses it while Strict Mode is locked). */
async function quickUnblockApp(app: string) {
  const s = session
  if (!s) return
  try {
    const [cur] = await sb.select<{ quick_blocks: QuickBlock[] | null }>(s.access_token, 'settings', 'select=quick_blocks')
    quick = removeQuick(cur?.quick_blocks, 'app', app)
    await sb.patch(s.access_token, 'settings', `user_id=eq.${s.user.id}`, { quick_blocks: quick })
    poll()
  } catch {
    notify('Couldn’t unblock it', 'Check your connection and try again.')
  }
}

/** Blocks an app until tomorrow on every device (a quick block), then closes it here at once. */
async function quickBlockApp(app: string, appName: string) {
  const s = session
  if (!s) return
  const until = untilTomorrow(dayStart)
  try {
    const [cur] = await sb.select<{ quick_blocks: QuickBlock[] | null }>(s.access_token, 'settings', 'select=quick_blocks')
    quick = addQuick(cur?.quick_blocks, { kind: 'app', id: app, name: appName, until })
    await sb.patch(s.access_token, 'settings', `user_id=eq.${s.user.id}`, { quick_blocks: quick })
    poll()
  } catch {
    notify('Couldn’t block it', 'Check your connection and try again.')
  }
}

function setFlow(patch: Partial<FlowPrefs>) {
  flow.prefs = { ...flow.prefs, ...patch }
  config.flow = flow.prefs
  saveConfig()
  if (!flow.prefs.timer) showChip(null)
}

/** Opens the dashboard window at [path]. */
function openDashboard(path: string) {
  showWindow()
  win?.webContents.executeJavaScript(`window.gkNavigate ? window.gkNavigate(${JSON.stringify(path)}) : location.assign(${JSON.stringify(path)})`).catch(() => {})
}

// The dashboard's Settings › This computer reads and writes these.
ipcMain.on('gk:getFlow', (e) => { e.returnValue = JSON.stringify(flow.prefs) })
ipcMain.on('gk:setFlow', (e, json: string) => {
  try { setFlow(JSON.parse(json)) } catch { /* bad input */ }
  e.returnValue = JSON.stringify(flow.prefs)
})
ipcMain.on('gk:previewTimer', () => {
  flow.hiddenUntil = 0
  showChip({ app: 'preview', appName: 'Gatekeeper', text: '0:21:18 left', frac: 0.55, timer: { text: '0:21:18', word: 'left', frac: 0.55, seconds: 21 * 60 + 18 }, format: flow.prefs.format, spoken: 'Preview: 21 minutes left' })
  setTimeout(() => { if (chipView?.app === 'preview') showChip(null) }, 10_000)
})

// ---- Gatekeeper in the browsers -----------------------------------------------------------------
// Settings › This computer locks the extension in every browser here (browsers.ts): one Windows prompt for
// administrator rights. Unlocking waits for the pause and is refused while Strict Mode is locked.

/** Firefox's copy ships inside the app (resources/extensions), so it updates with the app. */
function browserIds(): Ids {
  const xpi = app.isPackaged ? join(process.resourcesPath, 'extensions', 'gatekeeper-firefox.xpi') : join(__dirname, '..', 'extensions', 'gatekeeper-firefox.xpi')
  return { ...STORE_IDS, firefoxXpi: existsSync(xpi) ? xpi : null }
}

/** The 10-second pause as a promise: true once it has passed (at once when the pause is off). */
const pausePassed = (title: string, line: string) => new Promise<boolean>((resolve) => {
  if (protection && !pauseOn(protection)) { resolve(true); return }
  openSmall('pause', { title, line, seconds: PAUSE_SECONDS }, (ok) => resolve(ok))
})

let browserBusy = false
async function setBrowserLock(on: boolean): Promise<{ ok: boolean; error?: string }> {
  if (process.platform !== 'win32') return { ok: false, error: 'Only on Windows.' }
  if (browserBusy) return { ok: false }
  if (!on && pcLocked()) return { ok: false, error: 'Strict Mode is locked, so this can only get stricter.' }
  if (!on && !(await pausePassed('Unlock Gatekeeper in browsers', 'A short pause before Gatekeeper can be turned off or removed in your browsers.'))) return { ok: false }
  browserBusy = true
  try {
    const ids = browserIds()
    const script = file('browser-lock.ps1')
    writeFileSync(script, policyScript(on, ids))
    const res = await runElevated(script)
    rmSync(script, { force: true })
    if (res !== 'done') return { ok: false, error: res === 'declined' ? 'Windows needs your OK to change browser settings.' : 'Couldn’t change your browsers. Try again.' }
    config.browserLock = on
    saveConfig()
    // Kept for the uninstaller (build/installer.nsh), so removing Gatekeeper takes it out of the browsers too.
    if (on) writeFileSync(file('browser-unlock.ps1'), policyScript(false, ids))
    else rmSync(file('browser-unlock.ps1'), { force: true })
    return { ok: true }
  } finally {
    browserBusy = false
  }
}

ipcMain.handle('gk:browsers', async () => ({
  on: !!config.browserLock,
  browsers: process.platform === 'win32' ? await browserStatus(browserIds()).catch(() => []) : [],
}))
ipcMain.handle('gk:setBrowserLock', (e, on: unknown) => (e.sender === win?.webContents ? setBrowserLock(on === true) : { ok: false }))

// ---- window and tray -------------------------------------------------------------------------

let win: BrowserWindow | null = null
let tray: Tray | null = null
let quitting = false

const asset = (n: string) => join(__dirname, '..', 'assets', n)

/** The dashboard's toolbar is the title bar (web: styles/pc.css, html.win): Windows draws only its three buttons, over it. */
const BAR_H = 48
const titleBar = (symbolColor = nativeTheme.shouldUseDarkColors ? '#e6e0e9' : '#1d1b20') => ({ color: '#00000000', symbolColor, height: BAR_H })
ipcMain.on('gk:titleBar', (e, symbolColor: unknown) => {
  if (!win || win.isDestroyed() || e.sender !== win.webContents || typeof symbolColor !== 'string' || !/^#[0-9a-f]{6}$/i.test(symbolColor)) return
  try { win.setTitleBarOverlay(titleBar(symbolColor)) } catch { /* no overlay on this system */ }
})

/** Where the window was last time, if a screen still shows enough of it to grab. */
function lastBounds() {
  const w = config.window
  if (!w || ![w.x, w.y, w.width, w.height].every(Number.isFinite)) return null
  const area = screen.getDisplayMatching(w).workArea
  const seenX = Math.min(w.x + w.width, area.x + area.width) - Math.max(w.x, area.x)
  return seenX > 200 && w.y >= area.y - 8 && w.y < area.y + area.height - BAR_H ? { x: w.x, y: w.y, width: Math.min(Math.max(w.width, 960), area.width), height: Math.min(Math.max(w.height, 600), area.height) } : null
}
let boundsTimer: ReturnType<typeof setTimeout> | undefined
function rememberBounds() {
  clearTimeout(boundsTimer)
  boundsTimer = setTimeout(() => {
    if (!win || win.isDestroyed() || win.isMinimized() || !win.isVisible()) return
    config.window = { ...win.getNormalBounds(), max: win.isMaximized() }
    saveConfig()
  }, 500)
}

function createWindow(show: boolean) {
  const at = lastBounds()
  win = new BrowserWindow({
    width: 1280,
    height: 860,
    ...at,
    // Never narrow enough for the phone layout (861 px and up is the computer's): the window stops shrinking instead.
    minWidth: 960,
    minHeight: 600,
    show: false,
    title: 'Gatekeeper',
    icon: asset('icon.ico'),
    autoHideMenuBar: true,
    // The M3 baseline surface, so the window never flashes another colour before the dashboard paints.
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#141218' : '#fdf7ff',
    titleBarStyle: 'hidden',
    titleBarOverlay: titleBar(),
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      backgroundThrottling: false,
    },
  })
  win.once('ready-to-show', () => { if (!show) return; if (config.window?.max) win?.maximize(); win?.show() })
  for (const ev of ['resize', 'move', 'maximize', 'unmaximize'] as const) win.on(ev as 'resize', rememberBounds)
  const web = win.webContents
  // Right-click in a box or on selected words: what every Windows app offers there. (The page's own rows answer with their menu.)
  web.on('context-menu', (_e, p) => {
    const can = p.editFlags
    const items: Electron.MenuItemConstructorOptions[] = p.isEditable
      ? [{ role: 'undo', enabled: can.canUndo }, { type: 'separator' }, { role: 'cut', enabled: can.canCut }, { role: 'copy', enabled: can.canCopy }, { role: 'paste', enabled: can.canPaste }, { type: 'separator' }, { role: 'selectAll', enabled: can.canSelectAll }]
      : p.selectionText.trim() ? [{ role: 'copy' }] : []
    if (items.length && win) Menu.buildFromTemplate(items).popup({ window: win })
  })
  // Ctrl + and − make everything bigger or smaller, Ctrl 0 goes back (there is no menu bar to do it for us).
  web.on('before-input-event', (e, i) => {
    if (i.type !== 'keyDown' || !i.control || i.alt || i.meta) return
    const step = i.key === '=' || i.key === '+' ? 0.5 : i.key === '-' ? -0.5 : i.key === '0' ? 0 : null
    if (step === null) return
    e.preventDefault()
    web.setZoomLevel(step === 0 ? 0 : Math.max(-2, Math.min(4, web.getZoomLevel() + step)))
  })
  win.on('close', (e) => {
    if (quitting) return
    e.preventDefault()
    win?.hide()
  })
  // Links to other sites open in the real browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (!url.startsWith(WEB)) shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(WEB) && !url.startsWith('file:')) {
      e.preventDefault()
      shell.openExternal(url)
    }
  })
  win.webContents.on('did-fail-load', (_e, code, _desc, url, isMain) => {
    if (isMain && code !== -3 && url.startsWith(WEB)) win?.loadFile(asset('offline.html'))
  })
  win.loadURL(WEB)
}

function showWindow() {
  if (!win || win.isDestroyed()) createWindow(true)
  else {
    if (win.webContents.getURL().startsWith('file:') && net.isOnline()) win.loadURL(WEB)
    win.show()
    win.focus()
    checkIfStale()
  }
}

function updateTray() {
  if (!tray) return
  const pending = Object.keys(queue).length
  const status = config.paused
    ? 'Tracking paused'
    : !session
      ? 'Sign in to sync'
      : lastSync && !lastSync.ok
        ? `Offline · ${pending} waiting to sync`
        : lastSync
          ? `Synced ${new Date(lastSync.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
          : 'Tracking'
  tray.setToolTip(`Gatekeeper · ${status}`)
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Open Gatekeeper', click: showWindow },
      { label: status, enabled: false },
      { type: 'separator' },
      ...quickMenu(),
      { type: 'separator' },
      {
        label: 'Pause tracking',
        type: 'checkbox',
        checked: config.paused,
        click: (i) => {
          const set = (on: boolean) => {
            if (on) stopTracking()
            config.paused = on
            saveConfig()
            updateTray()
          }
          // Resuming never waits; pausing waits for the 10-second pause.
          if (!i.checked) return set(false)
          updateTray() // leave it unchecked until the pause is passed
          afterPause('Pause tracking', 'A short pause before tracking stops. Blocking keeps working.', () => set(true))
        },
      },
      { label: 'Sync now', click: () => sync() },
      {
        label: 'Start with Windows',
        type: 'checkbox',
        checked: config.openAtLogin,
        click: (i) => {
          config.openAtLogin = i.checked
          saveConfig()
          applyLoginItem()
        },
      },
      { type: 'separator' },
      // Restart: Gatekeeper closes and opens again at once, so blocking carries on (and a fresh start looks for updates).
      {
        label: 'Restart Gatekeeper',
        click: () => {
          quitting = true
          app.relaunch({ args: process.argv.slice(1).filter((a) => a !== '--hidden') })
          app.quit()
        },
      },
      // Quitting stops app blocking until Gatekeeper starts again: not while Strict Mode is locked, and after the pause.
      pcLocked()
        ? { label: 'Quit Gatekeeper (Strict Mode is locked)', enabled: false }
        : {
            label: 'Quit Gatekeeper',
            click: () => afterPause('Quit Gatekeeper', 'A short pause before you quit. Apps stop being blocked until Gatekeeper starts again.', () => {
              quitting = true
              app.quit()
            }),
          },
    ]),
  )
}

function applyLoginItem() {
  if (!app.isPackaged) return
  app.setLoginItemSettings({ openAtLogin: config.openAtLogin, args: ['--hidden'] })
}

// ---- bridge from the web app -----------------------------------------------------------------

ipcMain.on('gk:setSession', (_e, json: string) => {
  let next: sb.Session | null = null
  try {
    next = JSON.parse(json)
  } catch {
    return
  }
  if (next && !next.access_token) next = null
  const signedOut = !!session && !next
  const switched = !!session && !!next && session.user.id !== next.user.id
  session = next
  saveSession(next)
  if (signedOut || switched) {
    // Don't upload one account's history to another.
    queue = {}
    saveQueue()
    config.registered = false
    saveConfig()
  }
  updateTray()
  if (next) sync()
})

ipcMain.on('gk:info', (e) => {
  e.returnValue = JSON.stringify({
    version: VERSION,
    deviceId: config.deviceId,
    pending: Object.keys(queue).length,
    tracking: !config.paused && !win32Error(),
    error: win32Error(),
  })
})

ipcMain.on('gk:retry', () => win?.loadURL(WEB))

// Updates from inside the app (update.ts): the dashboard shows the offer and the download.
ipcMain.on('gk:update', (e) => { e.returnValue = JSON.stringify(updateView()) })
ipcMain.on('gk:checkUpdate', () => checkForUpdate(true))
ipcMain.on('gk:installUpdate', () => installUpdate())
ipcMain.on('gk:cancelUpdate', () => cancelUpdate())

// The dashboard's health card resumes tracking at once; pausing from the page waits for the pause, as in the tray.
ipcMain.on('gk:setPaused', (_e, on: boolean) => {
  const set = (v: boolean) => { if (v) stopTracking(); config.paused = v; saveConfig(); updateTray() }
  if (!on) set(false)
  else afterPause('Pause tracking', 'A short pause before tracking stops. Blocking keeps working.', () => set(true))
})

// The dashboard changed a profile or the background apps: pick it up now, not at the next sync.
ipcMain.on('gk:refresh', () => {
  const s = session
  if (s && s.expires_at - 30 > Date.now() / 1000) refreshRules(s.access_token).catch(() => {})
})

// ---- app lifecycle ---------------------------------------------------------------------------

// CI check of the packaged app: can it load the Win32 functions from inside the installer build?
const selfTest = process.argv.find((a) => a.startsWith('--self-test='))?.slice('--self-test='.length)
if (selfTest) {
  app.whenReady().then(() => {
    const error = win32Error()
    const wins = error ? [] : windowList()
    writeFileSync(selfTest, JSON.stringify({ error, sample: foreground(), windows: wins.length, visible: wins.filter((w) => w.visible).map((w) => w.app), version: VERSION }))
    app.exit(error ? 1 : 0)
  })
} else if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', showWindow)
  app.setAppUserModelId('app.gatekeeper.desktop')
  Menu.setApplicationMenu(null)

  app.whenReady().then(() => {
    session = loadSession()
    applyLoginItem()
    const hidden = process.argv.includes('--hidden')
    createWindow(!hidden)

    const icon = nativeImage.createFromPath(asset('tray.png'))
    tray = new Tray(icon.isEmpty() ? nativeImage.createEmpty() : icon)
    tray.on('click', showWindow)
    updateTray()
    // Taken by another app: the tray item still works, it just shows no shortcut.
    if (!globalShortcut.register(QUICK_KEY, () => void quickLock())) console.warn(`Quick Strict: ${QUICK_KEY} is taken`)

    setInterval(poll, POLL_MS)
    setInterval(checkpoint, 60_000)
    setInterval(sync, SYNC_MS)
    setTimeout(sync, 5000)
    startUpdates(() => { if (win && !win.isDestroyed()) win.webContents.send('gk:update-changed') })

    powerMonitor.on('lock-screen', () => {
      locked = true
      stopTracking()
    })
    powerMonitor.on('unlock-screen', () => {
      locked = false
    })
    powerMonitor.on('suspend', stopTracking)
    powerMonitor.on('resume', () => setTimeout(sync, 10_000))
    powerMonitor.on('shutdown', () => {
      stopTracking()
    })
  })

  app.on('will-quit', () => globalShortcut.unregisterAll())
  app.on('before-quit', () => {
    quitting = true
    stopTracking()
  })
  // Keep running in the tray when the window is closed.
  app.on('window-all-closed', () => {})
}
