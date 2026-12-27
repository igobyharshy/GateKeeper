// Strict Mode, as one answer for the device you are using. No React here, so it can be tested on its own.
//
// Every device has its own Strict Mode: each phone on the phone (it reports itself in devices.meta.strict),
// each computer in strict_computers (a browser follows the computer it is on). The old account-wide one
// (settings.strict, enforced by the database) still counts everywhere while it is on.
// "Locked here" is the one question every protected control asks.
import type { Device } from '../../shared/model'

export interface PhoneLockInfo { on?: boolean; locked?: boolean }

/** What locks this device: this phone's own Strict Mode (in the phone app), this computer's own, the old one for every computer, or nothing. */
export type LockedBy = 'phone' | 'computer' | 'account' | null

export function lockedBy(i: { account: boolean; inPhoneApp: boolean; phone?: PhoneLockInfo | null; computer?: boolean }): LockedBy {
  if (i.inPhoneApp && i.phone?.locked) return 'phone'
  if (!i.inPhoneApp && i.computer) return 'computer'
  return i.account ? 'account' : null
}

/** Shown on a disabled control, and read aloud with it. */
export const LOCK_WHY = 'Strict Mode is on. Unlock it to change this.'

/** Phones other than [hereId] that report Strict Mode on and locked. A phone not seen for a month doesn't count. */
export function otherLockedPhones(devices: Device[], hereId?: string | null, now = Date.now()): Device[] {
  return devices.filter((d) => {
    if (d.kind !== 'android' || d.id === hereId) return false
    if (!d.meta?.strict?.on || !d.meta.strict.locked) return false
    const seen = d.last_seen_at ? Date.parse(d.last_seen_at) : NaN
    return !Number.isFinite(seen) || now - seen < 30 * 86_400_000
  })
}

/** One calm line for the screen being edited; null when no other device is locked. */
export function otherLockLine(locked: Device[], allPhones: Device[]): string | null {
  if (!locked.length) return null
  if (locked.length > 1) return `${locked.length} of your phones are locked. They keep blocking until you unlock them there.`
  const who = allPhones.length > 1 ? locked[0].name : 'Your phone'
  return `${who} is locked. It keeps blocking until you unlock it there.`
}

/** Props for any disabled-by-lock button: the reason, shown and read aloud. */
export const lockProps = (locked: boolean) => (locked ? { title: LOCK_WHY, 'aria-description': LOCK_WHY } : {})
