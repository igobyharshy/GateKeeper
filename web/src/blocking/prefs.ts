// How blocking behaves, as settings (Settings → Blocking). Both live in settings.protection, so they
// sync to every device: the 10-second pause (on unless false) and whether phones show Hide
// distractions on the Blocking page (off unless true; it's mostly for computer browsers).
import { useStore } from '../store'
import { useLock } from '../strict'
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

/** Whether phones show Hide distractions, and a way to save it. */
export function useDistractionsOnPhones() {
  const { settings, saveSettings } = useStore()
  const protection = settings?.protection ?? { method: 'none' as const }
  return {
    on: protection.distractionsOnPhones === true,
    save: (distractionsOnPhones: boolean) => saveSettings({ protection: { ...protection, distractionsOnPhones } }),
  }
}

/** The pause can't change while Strict Mode is locked on this device (see useLock). */
export function usePauseLocked(): boolean {
  return useLock().locked
}

export const PAUSE_TITLE = '10-second pause'
export const PAUSE_OFF_LINE = 'A short pause before you turn the pause off.'
export const DISTRACTIONS_TITLE = 'Hide distractions on phones'

/** The pause row's line. */
export function pauseLine(on: boolean, locked: boolean): string {
  return locked ? 'Strict Mode is locked, so this stays as it is' : on ? 'Before you turn off or change a profile that’s on' : 'Off: changes happen right away'
}

/** The Hide distractions row's line. */
export function distractionsLine(on: boolean): string {
  return on ? 'Shown on the Blocking page' : 'Not on the Blocking page. What you chose still works.'
}
