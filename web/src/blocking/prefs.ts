// How blocking behaves, as settings (Settings → Blocking). Lives in settings.protection, so it syncs
// to every device: the 10-second pause (on unless false). (An old "Hide distractions on phones"
// value may still be stored; it is ignored: Hide distractions is always on the phone Blocking page.)
import { useStore } from '../store'
import { useStrict } from '../strict'
import { inPhoneApp, usePhoneInfo } from '../phone'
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

/** The pause can't change while either Strict Mode is locked: your computers' (account-wide) or, in the app, this phone's own. */
export function usePauseLocked(): boolean {
  const { locked } = useStrict()
  const info = usePhoneInfo()
  return locked || !!(inPhoneApp() && info?.strict?.locked)
}

export const PAUSE_TITLE = '10-second pause'
export const PAUSE_OFF_LINE = 'A short pause before you turn the pause off.'

/** The pause row's line. */
export function pauseLine(on: boolean, locked: boolean): string {
  return locked ? 'Strict Mode is locked, so this stays as it is' : on ? 'Before you turn off or change a profile that’s on' : 'Off: changes happen right away'
}
