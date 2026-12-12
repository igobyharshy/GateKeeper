// How blocking behaves, as settings (Settings → Blocking). Lives in settings.protection, so it syncs
// to every device: the 10-second pause (on unless false). (An old "Hide distractions on phones"
// value may still be stored; it is ignored: Hide distractions is always on the phone Blocking page.)
import { useStore } from '../store'
import { useStrict } from '../strict'
import { inPhoneApp, usePhoneInfo } from '../phone'
import { useEffect } from 'react'
import { pauseOn } from '../../../shared/profiles'

/** The pause setting and a way to save it (errors come back as a message). */
export function usePauseSetting() {
  const { settings, saveSettings } = useStore()
  const protection = settings?.protection ?? { method: 'none' as const }
  return {
    on: pauseOn(protection),
    save: (pause: boolean) => saveSettings({ protection: { ...protection, pause } }),
  }
}

/** In the phone app: tells the phone the pause setting, which also pauses before Gatekeeper's App info and uninstalling. */
export function useTellPhonePause() {
  const { settings } = useStore()
  const on = settings ? pauseOn(settings.protection) : null
  useEffect(() => {
    if (on === null) return
    try { window.GatekeeperAndroid?.setPause?.(on) } catch { /* older app */ }
  }, [on])
}

/** The pause can't change while either Strict Mode is locked: your computers' (account-wide) or, in the app, this phone's own. */
export function usePauseLocked(): boolean {
  const { locked } = useStrict()
  const info = usePhoneInfo()
  return locked || !!(inPhoneApp() && info?.strict?.locked)
}

export const PAUSE_TITLE = '10-second pause'
export const PAUSE_OFF_LINE = 'A short pause before you turn the pause off.'

/** The pause row's line. */
export function pauseLine(on: boolean, locked: boolean, phone = inPhoneApp()): string {
  if (locked) return 'Strict Mode is locked, so this stays as it is'
  if (!on) return 'Off: changes happen right away'
  return phone ? 'Before you change a profile that’s on, or open Gatekeeper’s App info' : 'Before you turn off or change a profile that’s on'
}
