import { createClient, type Session } from '@supabase/supabase-js'
import { SUPABASE_KEY, SUPABASE_URL, WEB_APP_URL } from '../../shared/sbrest'

/**
 * Links in sign-up and password emails always come back to the hosted dashboard: the Windows and
 * Android apps load it from there, and an email link opens in the phone's or computer's browser anyway.
 */
export const EMAIL_LINK_URL = WEB_APP_URL

/**
 * What an email link brought back, read before the client below consumes the address:
 * `#access_token=…&type=recovery` after a password link, `#error=…&error_description=…` when it had
 * expired or was used already.
 */
export const emailLanding = (() => {
  const hash = new URLSearchParams(location.hash.slice(1))
  const query = new URLSearchParams(location.search)
  const failed = hash.get('error_code') || query.get('error_code') || hash.get('error') || query.get('error')
  return { recovery: hash.get('type') === 'recovery', failed: !!failed }
})()

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
})

/** The Windows and Android apps host this web app; they need the session to sync usage. */
declare global {
  interface Window {
    GatekeeperDesktop?: { setSession(json: string): void; info?(): string; setPaused?(on: boolean): void; setTitleBar?(symbol: string): void }
    GatekeeperAndroid?: { setSession(json: string): void; info?(): string; open?(path: string): boolean; syncNow?(): void; quickLock?(minutes: number): number; setPause?(on: boolean): void }
  }
}

export type Host = 'web' | 'windows' | 'android'

export function host(): Host {
  if (window.GatekeeperDesktop) return 'windows'
  if (window.GatekeeperAndroid || new URLSearchParams(location.search).get('embed') === 'android') return 'android'
  return 'web'
}

export function shareSession(s: Session | null) {
  const json = JSON.stringify(
    s ? { access_token: s.access_token, refresh_token: s.refresh_token, expires_at: s.expires_at, user: { id: s.user.id, email: s.user.email } } : null,
  )
  try {
    window.GatekeeperDesktop?.setSession(json)
    window.GatekeeperAndroid?.setSession(json)
  } catch {
    /* host not ready */
  }
}
