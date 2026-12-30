/**
 * Windows, read and acted on through user32 / kernel32 / version.dll / dwmapi.dll with koffi:
 * the window in front, every top-level window (for apps counted in the background and for app
 * blocking), and closing a window or ending a process. Everything is wrapped so a failure means
 * "unknown" or "didn't work", never a crash.
 */
import { createHash } from 'node:crypto'
import { closeSync, openSync, readSync, statSync } from 'node:fs'
import { exeName, type Sample } from './tracker'
import type { AppWindow } from './blocker'
import { Identities, versionStrings, type VersionInfo } from './identity'

let api: ReturnType<typeof load> | null = null
let loadError: string | null = null

function load() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const koffi = require('koffi')
  const user32 = koffi.load('user32.dll')
  const kernel32 = koffi.load('kernel32.dll')
  const version = koffi.load('version.dll')
  const shell32 = koffi.load('shell32.dll')
  const dwmapi = koffi.load('dwmapi.dll')
  const HANDLE = koffi.pointer('HANDLE', koffi.opaque())
  koffi.alias('HWND', HANDLE)
  return {
    koffi,
    GetTopWindow: user32.func('HWND __stdcall GetTopWindow(HWND hWnd)'),
    GetWindow: user32.func('HWND __stdcall GetWindow(HWND hWnd, uint32_t uCmd)'),
    IsWindow: user32.func('int __stdcall IsWindow(HWND hWnd)'),
    IsWindowVisible: user32.func('int __stdcall IsWindowVisible(HWND hWnd)'),
    IsIconic: user32.func('int __stdcall IsIconic(HWND hWnd)'),
    GetWindowLongPtrW: user32.func('intptr_t __stdcall GetWindowLongPtrW(HWND hWnd, int nIndex)'),
    PostMessageW: user32.func('int __stdcall PostMessageW(HWND hWnd, uint32_t Msg, uintptr_t wParam, intptr_t lParam)'),
    TerminateProcess: kernel32.func('int __stdcall TerminateProcess(HANDLE hProcess, uint32_t uExitCode)'),
    DwmGetWindowAttribute: dwmapi.func('int32_t __stdcall DwmGetWindowAttribute(HWND hwnd, uint32_t dwAttribute, _Out_ uint32_t *pvAttribute, uint32_t cbAttribute)'),
    GetForegroundWindow: user32.func('HWND __stdcall GetForegroundWindow()'),
    GetWindowTextW: user32.func('int __stdcall GetWindowTextW(HWND hWnd, _Out_ uint8_t *lpString, int nMaxCount)'),
    GetWindowThreadProcessId: user32.func('uint32_t __stdcall GetWindowThreadProcessId(HWND hWnd, _Out_ uint32_t *lpdwProcessId)'),
    OpenProcess: kernel32.func('HANDLE __stdcall OpenProcess(uint32_t dwDesiredAccess, int bInheritHandle, uint32_t dwProcessId)'),
    QueryFullProcessImageNameW: kernel32.func(
      'int __stdcall QueryFullProcessImageNameW(HANDLE hProcess, uint32_t dwFlags, _Out_ uint8_t *lpExeName, _Inout_ uint32_t *lpdwSize)',
    ),
    CloseHandle: kernel32.func('int __stdcall CloseHandle(HANDLE hObject)'),
    SHQueryUserNotificationState: shell32.func('int32_t __stdcall SHQueryUserNotificationState(_Out_ int32_t *pquns)'),
    GetFileVersionInfoSizeW: version.func('uint32_t __stdcall GetFileVersionInfoSizeW(const char16_t *lptstrFilename, _Out_ uint32_t *lpdwHandle)'),
    GetFileVersionInfoW: version.func(
      'int __stdcall GetFileVersionInfoW(const char16_t *lptstrFilename, uint32_t dwHandle, uint32_t dwLen, _Out_ uint8_t *lpData)',
    ),
  }
}

function getApi() {
  if (api || loadError) return api
  try {
    api = load()
  } catch (e: any) {
    loadError = String(e?.message ?? e)
  }
  return api
}

export function win32Error(): string | null {
  getApi()
  return loadError
}

const PROCESS_QUERY_LIMITED_INFORMATION = 0x1000
const PROCESS_TERMINATE = 0x0001

function processPath(a: NonNullable<typeof api>, pid: number): string | null {
  const h = a.OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid)
  if (!h) return null
  try {
    const buf = Buffer.alloc(2048)
    const size = [1024]
    if (!a.QueryFullProcessImageNameW(h, 0, buf, size)) return null
    return buf.toString('utf16le', 0, size[0] * 2)
  } finally {
    a.CloseHandle(h)
  }
}

/** The exe's version info, or null; never throws. */
function versionInfo(a: NonNullable<typeof api>, path: string): VersionInfo | null {
  try {
    const size = a.GetFileVersionInfoSizeW(path, [0])
    if (size > 0 && size < 1 << 20) {
      const block = Buffer.alloc(size)
      if (a.GetFileVersionInfoW(path, 0, size, block)) return versionStrings(block)
    }
  } catch {
    /* no version info */
  }
  return null
}

/** Size plus a hash of the first and last MiB: the same for a renamed or copied exe, cheap for a big game. */
export function fingerprint(path: string, size: number): string | null {
  let fd = -1
  try {
    fd = openSync(path, 'r')
    const h = createHash('sha256')
    const chunk = 1 << 20
    const head = Buffer.alloc(Math.min(chunk, size))
    readSync(fd, head, 0, head.length, 0)
    h.update(head)
    if (size > chunk) {
      const tail = Buffer.alloc(Math.min(chunk, size - chunk))
      readSync(fd, tail, 0, tail.length, size - tail.length)
      h.update(tail)
    }
    return `${size}:${h.digest('hex').slice(0, 32)}`
  } catch {
    return null
  } finally {
    if (fd >= 0) try { closeSync(fd) } catch { /* closed */ }
  }
}

/** Which app each exe really is, whatever its file is called (see identity.ts); saved by main. */
export const identities = new Identities()

interface Known { app: string; aka: string[]; appName: string; stamp: string; checked: number }
const known = new Map<string, Known>()

/**
 * The app an exe is (its first-seen name, so a renamed copy is still that app), the other names it
 * answers to, and its friendly name ("Visual Studio Code", from the version info). Cached by path,
 * and looked at again when the file changes (checked at most once a minute).
 */
function identify(a: NonNullable<typeof api>, path: string, now = Date.now()): Known {
  const hit = known.get(path)
  if (hit && now - hit.checked < 60_000) return hit
  let size = 0
  let stamp = ''
  try {
    const st = statSync(path)
    size = st.size
    stamp = `${st.size}:${st.mtimeMs}`
  } catch {
    stamp = 'unreadable'
  }
  if (hit && hit.stamp === stamp) {
    hit.checked = now
    return hit
  }
  const ver = versionInfo(a, path)
  const { app, aka } = identities.resolve({ path, size, ver, fingerprint: () => (size > 0 ? fingerprint(path, size) : null) })
  let appName = ver?.fileDescription ?? ''
  if (!appName || /^(application|launcher|program|app)$/i.test(appName)) {
    const base = app.replace(/\.exe$/, '')
    appName = base.charAt(0).toUpperCase() + base.slice(1)
  }
  const out = { app, aka, appName, stamp, checked: now }
  known.set(path, out)
  if (known.size > 2000) for (const [k, v] of known) if (now - v.checked > 600_000) known.delete(k)
  return out
}

/** What's in front, or null (nothing, the lock screen, or not on Windows). */
export function foreground(): Sample | null {
  const a = getApi()
  if (!a) return null
  try {
    const hwnd = a.GetForegroundWindow()
    if (!hwnd) return null
    const tbuf = Buffer.alloc(1024)
    const n = a.GetWindowTextW(hwnd, tbuf, 512)
    const title = n > 0 ? tbuf.toString('utf16le', 0, n * 2) : ''
    const pidOut = [0]
    a.GetWindowThreadProcessId(hwnd, pidOut)
    const path = pidOut[0] ? processPath(a, pidOut[0]) : null
    const app = path ? exeName(path) : 'unknown'
    if (app === 'lockapp.exe') return null
    // Store apps run inside ApplicationFrameHost; the title is the app's name.
    if (app === 'applicationframehost.exe') {
      const name = title || 'Windows app'
      return { app: `uwp:${name.toLowerCase()}`, appName: name, title }
    }
    if (app === 'unknown') return { app: 'unknown', appName: title || 'Unknown app', title }
    const id = identify(a, path!)
    return { app: id.app, appName: id.appName, title, path: path!, ...(id.aka.length ? { aka: id.aka } : {}) }
  } catch {
    return null
  }
}

/**
 * True while something runs full screen (a video, a game, a presentation). Watching a film
 * without touching the mouse is still screen time, so the away timer doesn't apply then.
 */
export function fullScreen(): boolean {
  const a = getApi()
  if (!a) return false
  try {
    const out = [0]
    if (a.SHQueryUserNotificationState(out) !== 0) return false
    // 2 busy (full-screen app), 3 Direct3D full screen, 4 presentation mode
    return out[0] === 2 || out[0] === 3 || out[0] === 4
  } catch {
    return false
  }
}

// Every window --------------------------------------------------------------------------------

const GW_HWNDNEXT = 2
const GW_OWNER = 4
const GWL_EXSTYLE = -20
const WS_EX_TOOLWINDOW = 0x80
const DWMWA_CLOAKED = 14
const WM_CLOSE = 0x0010

/** The exe of a process, cached for a minute (process ids get reused, but not that fast). */
const pidPaths = new Map<number, { path: string | null; at: number }>()
function pathOf(a: NonNullable<typeof api>, pid: number, now: number): string | null {
  const hit = pidPaths.get(pid)
  if (hit && now - hit.at < 60_000) return hit.path
  const path = processPath(a, pid)
  pidPaths.set(pid, { path, at: now })
  if (pidPaths.size > 2000) for (const [k, v] of pidPaths) if (now - v.at > 60_000) pidPaths.delete(k)
  return path
}

/**
 * Every top-level app window, front to back: its process, exe, title and whether you can see it
 * (shown, not minimized, not cloaked on another virtual desktop). Tool windows and owned popups
 * are left out; hidden windows are kept so an app sitting in the tray still counts as running.
 */
export function windowList(): AppWindow[] {
  const a = getApi()
  if (!a) return []
  const out: AppWindow[] = []
  const now = Date.now()
  try {
    let h = a.GetTopWindow(null)
    for (let n = 0; h && n < 4000; n++) {
      try {
        const ex = Number(a.GetWindowLongPtrW(h, GWL_EXSTYLE))
        if (!(ex & WS_EX_TOOLWINDOW) && !a.GetWindow(h, GW_OWNER)) {
          const tbuf = Buffer.alloc(512)
          const len = a.GetWindowTextW(h, tbuf, 256)
          const title = len > 0 ? tbuf.toString('utf16le', 0, len * 2) : ''
          const pidOut = [0]
          a.GetWindowThreadProcessId(h, pidOut)
          const pid = pidOut[0]
          const path = pid ? pathOf(a, pid, now) : null
          if (path) {
            const cloaked = [0]
            const isCloaked = a.DwmGetWindowAttribute(h, DWMWA_CLOAKED, cloaked, 4) === 0 && cloaked[0] !== 0
            const shown = !!a.IsWindowVisible(h) && !a.IsIconic(h) && !isCloaked && title.length > 0
            const exe = exeName(path)
            const uwp = exe === 'applicationframehost.exe'
            const id = uwp ? null : identify(a, path, now)
            out.push({
              handle: h, pid, title, visible: shown, path,
              app: id ? id.app : `uwp:${(title || 'windows app').toLowerCase()}`,
              appName: id ? id.appName : title || 'Windows app',
              host: uwp,
              ...(id?.aka.length ? { aka: id.aka } : {}),
            })
          }
        }
      } catch {
        /* a window that went away while we looked */
      }
      h = a.GetWindow(h, GW_HWNDNEXT)
    }
  } catch {
    return out
  }
  return out
}

/** Asks a window to close, like clicking its X. */
export function closeWindow(w: AppWindow): boolean {
  const a = getApi()
  if (!a) return false
  try {
    return !!a.IsWindow(w.handle) && !!a.PostMessageW(w.handle, WM_CLOSE, 0, 0)
  } catch {
    return false
  }
}

/** Ends a process that didn't close when asked. False when Windows refuses (e.g. it runs as admin). */
export function endProcess(pid: number): boolean {
  const a = getApi()
  if (!a) return false
  const h = a.OpenProcess(PROCESS_TERMINATE, 0, pid)
  if (!h) return false
  try {
    pidPaths.delete(pid)
    return !!a.TerminateProcess(h, 1)
  } finally {
    a.CloseHandle(h)
  }
}
