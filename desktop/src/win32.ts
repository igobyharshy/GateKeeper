/**
 * The foreground window on Windows, read through user32 / kernel32 / version.dll with koffi.
 * Everything is wrapped so a failure means "unknown", never a crash.
 */
import { exeName, fileDescription, type Sample } from './tracker'

let api: ReturnType<typeof load> | null = null
let loadError: string | null = null

function load() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const koffi = require('koffi')
  const user32 = koffi.load('user32.dll')
  const kernel32 = koffi.load('kernel32.dll')
  const version = koffi.load('version.dll')
  const shell32 = koffi.load('shell32.dll')
  const HANDLE = koffi.pointer('HANDLE', koffi.opaque())
  koffi.alias('HWND', HANDLE)
  return {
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
const names = new Map<string, string>()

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

/** "Visual Studio Code" for C:\…\Code.exe, from the exe's version info; cached. */
function friendlyName(a: NonNullable<typeof api>, path: string): string {
  const hit = names.get(path)
  if (hit != null) return hit
  let name = ''
  try {
    const size = a.GetFileVersionInfoSizeW(path, [0])
    if (size > 0 && size < 1 << 20) {
      const block = Buffer.alloc(size)
      if (a.GetFileVersionInfoW(path, 0, size, block)) name = fileDescription(block) ?? ''
    }
  } catch {
    name = ''
  }
  if (!name || /^(application|launcher|program|app)$/i.test(name)) {
    const base = exeName(path).replace(/\.exe$/, '')
    name = base.charAt(0).toUpperCase() + base.slice(1)
  }
  names.set(path, name)
  return name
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
    return { app, appName: friendlyName(a, path!), title }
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
