// The Android app hosts this web app (Build 26: every screen is the web app's own). These are the few
// things only the phone can do or know: its own Strict Mode, permissions and block screen are
// native screens, opened with openPhone('/phone/…'); phoneInfo() says how this phone is doing.
import { useEffect, useState } from 'react'

export interface PhoneInfo {
  platform: 'android'
  deviceId: string
  lastSyncAt: number
  version?: string
  /** Permissions still to grant for blocking to work everywhere. */
  permissionsLeft?: number
  strict?: import('../../shared/model').PhoneStrict
  blockSeconds?: number
  browsers?: number
  /** Accessibility or Display over apps is missing, so blocking doesn't work (newer apps; design.md §5). */
  blockingOff?: boolean
  /** The one permission problem that matters most now (app/…/util/PermissionNudge.kt); absent when all is well. */
  nudge?: PermissionNudge
}

export interface PermissionNudge {
  id: 'accessibility' | 'stopped' | 'overlay' | 'usage' | 'battery'
  title: string
  /** What doesn't work without it. */
  breaks: string
  action: string
  /** Blocking doesn't work until it's fixed: the card can't be put away. */
  critical: boolean
  /** Other problems after this one. */
  more: number
  /** Accessibility may be greyed out (sideloaded, Android 13+): how to allow it. */
  restrictedHelp?: string
}

/** Opens the phone's own screen that fixes a permission ("accessibility", "overlay", "appInfo"…). */
export const openPermission = (id: string) => {
  try { return !!(window.GatekeeperAndroid as { openPermission?: (id: string) => boolean } | undefined)?.openPermission?.(id) } catch { return false }
}

export const inPhoneApp = () => !!window.GatekeeperAndroid

export function phoneInfo(): PhoneInfo | null {
  try {
    const raw = window.GatekeeperAndroid?.info?.()
    return raw ? (JSON.parse(raw) as PhoneInfo) : null
  } catch {
    return null
  }
}

/** Live phone info: re-read when the app comes back to the front or the phone synced. */
export function usePhoneInfo(): PhoneInfo | null {
  const [info, setInfo] = useState(phoneInfo)
  useEffect(() => {
    if (!inPhoneApp()) return
    const read = () => setInfo(phoneInfo())
    const vis = () => document.visibilityState === 'visible' && read()
    window.addEventListener('gatekeeper:synced', read)
    // Back from Settings, or Accessibility switched: the app says so (Build 45+).
    window.addEventListener('gatekeeper:permissions', read)
    document.addEventListener('visibilitychange', vis)
    window.addEventListener('focus', read)
    const t = window.setInterval(read, 15_000)
    return () => { window.removeEventListener('gatekeeper:synced', read); window.removeEventListener('gatekeeper:permissions', read); document.removeEventListener('visibilitychange', vis); window.removeEventListener('focus', read); window.clearInterval(t) }
  }, [])
  return info
}

/** Opens one of the phone's own screens: '/phone/strict', '/phone/setup', '/phone/block-screen', '/phone/browsers'. */
export const openPhone = (path: string) => !!window.GatekeeperAndroid?.open?.(path)

/** Tells the phone to pick up changed profiles and settings now instead of within minutes. */
export function phoneSyncNow() {
  try { window.GatekeeperAndroid?.syncNow?.() } catch { /* older app */ }
}
