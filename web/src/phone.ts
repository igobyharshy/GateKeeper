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
  strict?: { on: boolean; locked: boolean; method?: string; unlockedUntil?: number | null; quickUntil?: number | null }
  blockSeconds?: number
  browsers?: number
  /** Accessibility or Display over apps is missing, so blocking doesn't work (newer apps; design.md §5). */
  blockingOff?: boolean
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
    document.addEventListener('visibilitychange', vis)
    window.addEventListener('focus', read)
    const t = window.setInterval(read, 15_000)
    return () => { window.removeEventListener('gatekeeper:synced', read); document.removeEventListener('visibilitychange', vis); window.removeEventListener('focus', read); window.clearInterval(t) }
  }, [])
  return info
}

/** Opens one of the phone's own screens: '/phone/strict', '/phone/setup', '/phone/block-screen', '/phone/browsers'. */
export const openPhone = (path: string) => !!window.GatekeeperAndroid?.open?.(path)

/** Tells the phone to pick up changed profiles and settings now instead of within minutes. */
export function phoneSyncNow() {
  try { window.GatekeeperAndroid?.syncNow?.() } catch { /* older app */ }
}
