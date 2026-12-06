// Partners: accountability. A partner sees your dashboard, as much of it as you choose (Build 29);
// see lens.tsx for how it's read.
// Everything goes through database functions (migrations accountability_shares, partners_full_view):
// you share by inviting someone or by accepting their request, and either side can stop at any time.
import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'
import { useStore } from './store'
import { FULL_SCOPE, type Scope } from './lens'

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
  /** What the viewer sees. */
  scope?: Partial<Scope>
}

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args ?? {})
  if (error) throw new Error(error.message)
  return data as T
}

export const shareApi = {
  invite: (kind: 'give' | 'ask', scope?: Scope) => rpc<{ id: string; code: string }>('share_invite', { p_kind: kind, p_scope: scope ?? null }),
  peek: (code: string) => rpc<{ kind: 'give' | 'ask'; from: string; mine: boolean; scope?: Partial<Scope> }>('share_peek', { p_code: code }),
  accept: (code: string, scope?: Scope) => rpc<{ id: string }>('share_accept', { p_code: code, p_scope: scope ?? null }),
  setScope: (id: string, scope: Scope) => rpc<Scope>('share_set_scope', { p_id: id, p_scope: scope }),
  end: (id: string) => rpc<void>('share_end', { p_id: id }),
}

/** Ready-made levels of what a partner sees. */
export type Level = 'all' | 'categories' | 'score'
export const LEVELS: Record<Level, Scope> = {
  all: FULL_SCOPE,
  categories: { categories: true, apps: false, titles: false, addresses: false, devices: true, timeline: true },
  score: { categories: false, apps: false, titles: false, addresses: false, devices: false, timeline: false },
}
const LEVEL_LABEL: Record<Level, string> = { all: 'Everything', categories: 'Categories', score: 'Score only' }
export const fullScope = (s?: Partial<Scope> | null): Scope => ({ ...FULL_SCOPE, ...s })
export const levelOf = (s: Scope): Level | null =>
  (Object.keys(LEVELS) as Level[]).find((l) => (Object.keys(FULL_SCOPE) as (keyof Scope)[]).every((k) => LEVELS[l][k] === s[k])) ?? null
/** "Everything", "Categories", "Score only" or "Some details". */
export const scopeLabel = (s: Scope) => { const l = levelOf(s); return l ? LEVEL_LABEL[l] : 'Some details' }

/** For a row: "Sees everything", "Sees categories", "Sees your score", "Sees some details". */
export const seesLine = (s: Scope) => {
  const l = levelOf(s)
  return l === 'all' ? 'Sees everything' : l === 'categories' ? 'Sees categories' : l === 'score' ? 'Sees your score' : 'Sees some details'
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
