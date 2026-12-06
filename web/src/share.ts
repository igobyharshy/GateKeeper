// Partners: accountability. A partner sees your whole dashboard; see lens.tsx for how it's read.
// Everything goes through database functions (migrations accountability_shares, partners_full_view):
// you share by inviting someone or by accepting their request, and either side can stop at any time.
import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'
import { useStore } from './store'

export interface Share {
  id: string
  /** owner: they see me. viewer: I see them. */
  role: 'owner' | 'viewer'
  status: 'pending' | 'active'
  /** I started it. */
  mine: boolean
  partner: string | null
  /** The invite code, while it's waiting for the other person. */
  code: string | null
  created_at: string
  accepted_at: string | null
}

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args ?? {})
  if (error) throw new Error(error.message)
  return data as T
}

export const shareApi = {
  invite: (kind: 'give' | 'ask') => rpc<{ id: string; code: string }>('share_invite', { p_kind: kind }),
  peek: (code: string) => rpc<{ kind: 'give' | 'ask'; from: string; mine: boolean }>('share_peek', { p_code: code }),
  accept: (code: string) => rpc<{ id: string }>('share_accept', { p_code: code }),
  end: (id: string) => rpc<void>('share_end', { p_id: id }),
}

export const inviteLink = (code: string) => `${location.origin}/join/${code}`

/** My partners and open invites. Refreshes now and then, and after anything changes. */
export function useShares() {
  const { session } = useStore()
  const [shares, setShares] = useState<Share[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const reload = useCallback(async () => {
    try {
      setShares(await rpc<Share[]>('share_list'))
      setError(null)
    } catch (e) {
      setError(String((e as Error).message))
    }
  }, [])
  useEffect(() => {
    if (!session) return
    void reload()
    const t = window.setInterval(() => document.visibilityState === 'visible' && void reload(), 60_000)
    return () => window.clearInterval(t)
  }, [session, reload])
  return { shares, error, reload }
}
