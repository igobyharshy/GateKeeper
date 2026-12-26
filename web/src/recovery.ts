import { useSyncExternalStore } from 'react'
import { emailLanding, supabase } from './supabase'

/**
 * True while someone signed in through a password link or code and still has to pick a new password.
 * Kept for this tab, so a reload doesn't skip the step.
 */
const KEY = 'gk-recovering'
let recovering = emailLanding.recovery || sessionStorage.getItem(KEY) === '1'
const subs = new Set<() => void>()

export function setRecovering(on: boolean) {
  recovering = on
  try { on ? sessionStorage.setItem(KEY, '1') : sessionStorage.removeItem(KEY) } catch { /* private mode */ }
  subs.forEach((f) => f())
}
if (recovering) setRecovering(true)

supabase.auth.onAuthStateChange((event) => {
  if (event === 'PASSWORD_RECOVERY') setRecovering(true)
  if (event === 'SIGNED_OUT') setRecovering(false)
})

export function useRecovering() {
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f) } }, () => recovering)
}
