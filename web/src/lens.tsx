// Whose days the dashboard shows. Normally your own; inside /partners/:id it is a partner's, read
// through share_view and the share-events function (only while they share with you, and only what
// they chose to share: Build 29).
// Everything the dashboard draws comes from here, so a partner's days look exactly like yours.
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { supabase } from './supabase'
import { useStore } from './store'
import type { BlockEvent, Category, Device } from '../../shared/model'
import { indexCategories, type CategoryIndex } from '../../shared/stats'
import type { SeenRow } from '../../shared/seen'

export interface EventRow {
  device_id: string
  source: 'app' | 'window' | 'web' | 'background'
  app: string
  app_name: string | null
  title: string | null
  domain: string | null
  url: string | null
  yt_channel: string | null
  yt_category: string | null
  started_at: string
  duration_s: number
  /** A partner's events come with their category (worked out from their rules before anything is hidden). */
  cat?: string
}

/** What a partner chose to let you see. Your own dashboard sees everything. */
export interface Scope { categories: boolean; apps: boolean; titles: boolean; addresses: boolean; devices: boolean; timeline: boolean }
export const FULL_SCOPE: Scope = { categories: true, apps: true, titles: true, addresses: true, devices: true, timeline: true }

export interface Lens {
  /** Whose events (cache identity). */
  owner: string
  /** Route prefix for this dashboard: '' for yours, /partners/<id> for a partner's. */
  base: string
  /** A partner's days: nothing can be changed from here. */
  readOnly: boolean
  name: string | null
  dsm: number
  devices: Device[]
  deviceMap: Map<string, Device>
  aliases: Map<string, string>
  catIndex: CategoryIndex
  scope: Scope
  /** One page (1000 rows) of events that started in [from, to), oldest first. */
  page: (from: string, to: string, n: number) => Promise<EventRow[]>
  /** The blocks hit in [from, to), newest first (Build 37). */
  blocks: (from: string, to: string) => Promise<BlockEvent[]>
  /** The reels and posts counted in [from, to) (Build 53), oldest first; [] where they can't be read. */
  seen: (from: string, to: string) => Promise<SeenRow[]>
}

const EV_COLS = 'device_id,source,app,app_name,title,domain,url,yt_channel,yt_category,started_at,duration_s'
const Ctx = createContext<Lens | null>(null)

/** The dashboard's lens: a partner's when inside <PartnerLens>, otherwise your own. */
export function useLens(): Lens {
  const given = useContext(Ctx)
  const { session, settings, devices, deviceMap, aliases, catIndex } = useStore()
  const own = useMemo<Lens>(() => ({
    owner: session?.user.id ?? '',
    base: '',
    readOnly: false,
    name: settings?.display_name ?? null,
    dsm: settings?.day_start_minute ?? 0,
    devices, deviceMap, aliases, catIndex,
    scope: FULL_SCOPE,
    page: async (from, to, n) => {
      const { data, error } = await supabase.from('usage_events').select(EV_COLS)
        .gte('started_at', from).lt('started_at', to).order('started_at').order('id').range(n * 1000, n * 1000 + 999)
      if (error) throw new Error(error.message)
      return (data ?? []) as EventRow[]
    },
    blocks: async (from, to) => {
      const { data } = await supabase.from('block_events').select('at,kind,what,app_name,device_id').gte('at', from).lt('at', to).order('at', { ascending: false }).limit(1000)
      return (data ?? []) as BlockEvent[]
    },
    seen: async (from, to) => {
      const out: SeenRow[] = []
      for (let n = 0; n < 50; n++) {
        const { data, error } = await supabase.from('usage_events').select('device_id,source,app,app_name,domain,url,yt_channel,title,seen,started_at')
          .not('seen', 'is', null).gte('started_at', from).lt('started_at', to).order('started_at').order('id').range(n * 1000, n * 1000 + 999)
        if (error) return out
        for (const r of (data ?? []) as (Omit<SeenRow, 'at'> & { started_at: string })[]) out.push({ ...r, at: Date.parse(r.started_at) })
        if ((data ?? []).length < 1000) break
      }
      return out
    },
  }), [session?.user.id, settings?.display_name, settings?.day_start_minute, devices, deviceMap, aliases, catIndex])
  return given ?? own
}


/** A route path inside the current lens ('/week' → '/partners/<id>/week'). */
export const lensPath = (l: Lens, p: string) => (l.base ? (p === '/' ? l.base : l.base + p) : p)

interface View {
  name: string | null
  scope?: Partial<Scope>
  settings: { timezone: string | null; day_start_minute: number | null; uncategorized_rating: number | null } | null
  categories: Category[]
  devices: Device[]
}

/** Shows a partner's days to everything inside it. Renders `fallback` until they're loaded. */
export function PartnerLens({ id, children, fallback }: { id: string; children: ReactNode; fallback: (err: string | null) => ReactNode }) {
  const [view, setView] = useState<View | null>(null)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    setView(null)
    setErr(null)
    const load = () => supabase.rpc('share_view', { p_id: id }).then(({ data, error }) => {
      if (!alive) return
      if (error) setErr(error.message)
      else setView(data as View)
    })
    void load()
    // Their categories or devices may change while you look.
    const t = window.setInterval(() => document.visibilityState === 'visible' && void load(), 5 * 60_000)
    return () => { alive = false; window.clearInterval(t) }
  }, [id])
  const lens = useMemo<Lens | null>(() => {
    if (!view) return null
    const into = (d: Device) => (d.meta as { merged_into?: string } | null)?.merged_into
    const devices = view.devices.filter((d) => !into(d))
    const cats = view.categories.map((c) => ({ ...c, rules: c.rules ?? [], rating: c.rating ?? null }))
    return {
      owner: `share:${id}`,
      base: `/partners/${id}`,
      readOnly: true,
      name: view.name,
      dsm: view.settings?.day_start_minute ?? 0,
      devices,
      deviceMap: new Map(devices.map((d) => [d.id, d])),
      aliases: new Map(view.devices.filter(into).map((d) => [d.id, into(d)!])),
      catIndex: indexCategories(cats, view.settings?.uncategorized_rating ?? 5),
      scope: { ...FULL_SCOPE, ...view.scope },
      blocks: async (from, to) => {
        const { data } = await supabase.rpc('share_blocks', { p_id: id, p_from: from, p_to: to })
        return (data ?? []) as BlockEvent[]
      },
      // Reels and posts aren't part of what a partner can be shown yet.
      seen: async () => [],
      // One call per day: categorized with their rules, then stripped of what they don't share.
      page: async (from, to, n) => {
        if (n > 0) return []
        const { data, error } = await supabase.functions.invoke('share-events', { body: { id, from, to } })
        if (error) {
          const body = await (error as { context?: Response }).context?.json?.().catch(() => null)
          throw new Error(body?.error ?? error.message)
        }
        return ((data as { events?: EventRow[] })?.events ?? [])
      },
    }
  }, [view, id])
  if (!lens) return <>{fallback(err)}</>
  return <Ctx.Provider value={lens}>{children}</Ctx.Provider>
}
