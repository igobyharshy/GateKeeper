// Shareables: accountability partners. A partner sees a summary of your days (totals, how green they
// were, and what you allow), never your sites or window titles unless you tick "Apps and sites".
// Everything goes through database functions (migration accountability_shares); consent is built in:
// you share by inviting someone or by accepting their request, and you can stop at any time.
import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from './supabase'
import { useStore } from './store'
import { addKey, parseIso, todayKey, useActivity, type ActDay } from './data'
import { makeCategorizer, ratingOf, UNCATEGORIZED } from '../../shared/stats'
import { evRow } from '../../shared/overlap'
import { split, worthOf } from './activity/worth'

export interface Scope { categories: boolean; hours: boolean; apps: boolean }
export const DEFAULT_SCOPE: Scope = { categories: true, hours: true, apps: false }

export interface Share {
  id: string
  /** owner: they see me. viewer: I see them. */
  role: 'owner' | 'viewer'
  status: 'pending' | 'active'
  /** I started it. */
  mine: boolean
  scope: Scope
  partner: string | null
  /** The invite code, while it's waiting for the other person. */
  code: string | null
  created_at: string
  accepted_at: string | null
}

export interface PartnerDay {
  day: string
  total_s: number
  good_s: number
  neutral_s: number
  wasted_s: number
  score: number | null
  stars: number | null
  /** 24 × [good, neutral, wasted] seconds. */
  hours: [number, number, number][] | null
  cats: { name: string; rating: number; s: number }[] | null
  apps: { label: string; rating: number; s: number }[] | null
  updated_at: string
}

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args ?? {})
  if (error) throw new Error(error.message)
  return data as T
}

export const shareApi = {
  invite: (kind: 'give' | 'ask', scope?: Scope) => rpc<{ id: string; code: string }>('share_invite', { p_kind: kind, ...(scope ? { p_scope: scope } : {}) }),
  peek: (code: string) => rpc<{ kind: 'give' | 'ask'; from: string; scope: Scope; mine: boolean }>('share_peek', { p_code: code }),
  accept: (code: string, scope?: Scope) => rpc<{ id: string }>('share_accept', { p_code: code, ...(scope ? { p_scope: scope } : {}) }),
  end: (id: string) => rpc<void>('share_end', { p_id: id }),
  setScope: (id: string, scope: Scope) => rpc<Scope>('share_set_scope', { p_id: id, p_scope: scope }),
  days: (id: string, from: string, to: string) => rpc<PartnerDay[]>('share_days_for', { p_id: id, p_from: from, p_to: to }),
}

export const inviteLink = (code: string) => `${location.origin}/join/${code}`

/** My shares. Refreshes now and then, and after anything changes. */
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

// What I publish ------------------------------------------------------------------------------

/** One day, cut down to what a partner may see. */
export function summarize(d: ActDay, dsm: number, idx: Parameters<typeof makeCategorizer>[0], withApps: boolean) {
  const st = d.stats
  const parts = split(st)
  const base = parseIso(d.key).getTime() + dsm * 60_000
  const cat = makeCategorizer(idx)
  const hours: [number, number, number][] = Array.from({ length: 24 }, () => [0, 0, 0])
  const slot = { good: 0, neutral: 1, wasted: 2 } as const
  for (const p of d.act.across) {
    const w = slot[worthOf(ratingOf(cat(evRow(d.act.events[p.i])), idx))]
    for (let t = Math.max(p.s, base); t < Math.min(p.e, base + 24 * 3600_000);) {
      const h = Math.floor((t - base) / 3600_000)
      const end = Math.min(p.e, base + (h + 1) * 3600_000)
      hours[h][w] += (end - t) / 1000
      t = end
    }
  }
  const tops = (idx.children.get(null) ?? []).filter((c) => (st.byCategory.get(c.id) ?? 0) > 0)
    .map((c) => ({ name: c.name, rating: ratingOf(c.id, idx), s: Math.round(st.byCategory.get(c.id) ?? 0) }))
  const u = st.byCategory.get(UNCATEGORIZED) ?? 0
  if (u > 0) tops.push({ name: 'Not sorted', rating: idx.uncategorizedRating, s: Math.round(u) })
  tops.sort((a, b) => b.s - a.s)
  return {
    day: d.key,
    total_s: Math.round(st.totalS),
    good_s: Math.round(parts.good),
    neutral_s: Math.round(parts.neutral),
    wasted_s: Math.round(parts.wasted),
    score: d.score?.score ?? null,
    stars: d.score?.stars ?? null,
    hours: hours.map((h) => h.map(Math.round)),
    cats: tops.slice(0, 12),
    apps: withApps ? st.items.slice(0, 8).map((it) => ({ label: it.label, rating: it.rating, s: Math.round(it.seconds) })) : null,
  }
}

const sent = new Map<string, string>()

/** Mounted while someone can see me: keeps my last two weeks of summaries up to date. */
export function SharePublisher({ withApps }: { withApps: boolean }) {
  const { session, settings, catIndex } = useStore()
  const dsm = settings?.day_start_minute ?? 0
  const today = todayKey(dsm)
  const { days } = useActivity(addKey(today, -13), addKey(today, 1))
  const busy = useRef(false)
  useEffect(() => {
    const uid = session?.user.id
    if (!uid || !days.length || busy.current) return
    const rows = days.filter((d) => d.stats.totalS > 0).map((d) => summarize(d, dsm, catIndex, withApps))
      .filter((r) => { const h = JSON.stringify(r); const key = `${uid}|${r.day}`; if (sent.get(key) === h) return false; sent.set(key, h); return true })
    if (!rows.length) return
    busy.current = true
    supabase.from('share_days').upsert(rows.map((r) => ({ ...r, owner_id: uid, updated_at: new Date().toISOString() })), { onConflict: 'owner_id,day' })
      .then(({ error }) => { if (error) rows.forEach((r) => sent.delete(`${uid}|${r.day}`)) })
      .then(() => { busy.current = false })
  }, [days, dsm, catIndex, withApps, session?.user.id])
  return null
}
