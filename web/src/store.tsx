import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase, shareSession } from './supabase'
import type { Appearance, BlockSet, Category, Device, Goals, Protection, Settings } from '../../shared/model'
import { normalizeBlockConfig } from '../../shared/model'
import { indexCategories, type CategoryIndex } from '../../shared/stats'
import { normalizePhoneProfile, type PhoneProfileRow } from '../../shared/phone'

const DEFAULT_GOALS: Goals = { screenMinutes: 300, distractingMinutes: 60 }
const DEFAULT_APPEARANCE: Appearance = { theme: 'system', accent: 'purple' }

interface Store {
  session: Session | null
  ready: boolean
  settings: Settings | null
  devices: Device[]
  deviceMap: Map<string, Device>
  /** Older installs of a browser → the device they were folded into (events recorded under either). */
  aliases: Map<string, string>
  categories: Category[]
  catIndex: CategoryIndex
  blockSets: BlockSet[]
  goals: Goals
  protection: Protection
  appearance: Appearance
  reload: () => Promise<void>
  saveSettings: (patch: Partial<Settings>) => Promise<void>
  /** Updates settings here only (after a server function already changed them). */
  patchSettings: (patch: Partial<Settings>) => void
  /** Phone profiles synced from phones, by device. */
  phoneProfiles: PhoneProfileRow[]
  reloadPhoneProfiles: () => Promise<void>
  /** After block sets change: tells the extension (if it's in this browser) to pick them up now. */
  blockSetsChanged: () => Promise<void>
  toast: (msg: string) => void
  message: string | null
}

const Ctx = createContext<Store | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(false)
  const [settings, setSettings] = useState<Settings | null>(null)
  const [devices, setDevices] = useState<Device[]>([])
  const [aliases, setAliases] = useState<Map<string, string>>(new Map())
  const [categories, setCategories] = useState<Category[]>([])
  const [blockSets, setBlockSets] = useState<BlockSet[]>([])
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      shareSession(data.session)
      setReady(true)
    })
    const { data } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s)
      shareSession(s)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const reload = useCallback(async () => {
    if (!session) return
    // Work out which computer each browser runs on, so its time isn't counted twice.
    await supabase.rpc('link_browsers').then(() => {}, () => {})
    const [st, dv, ct, bs] = await Promise.all([
      supabase.from('settings').select('*').maybeSingle(),
      supabase.from('devices').select('*').order('created_at'),
      supabase.from('categories').select('*').order('position'),
      supabase.from('block_sets').select('*').order('position'),
    ])
    let s = st.data as Settings | null
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
    if (!s) {
      const ins = await supabase.from('settings').upsert({ user_id: session.user.id, timezone: tz }).select('*').single()
      s = ins.data as Settings | null
    } else if (s.timezone !== tz) {
      // Follow this device's time zone so "today" means the same everywhere.
      await supabase.from('settings').update({ timezone: tz }).eq('user_id', session.user.id)
      s = { ...s, timezone: tz }
    }
    setSettings(s)
    // Older installs of a browser folded into its current one (merge_browser_devices) aren't shown.
    const all = (dv.data ?? []) as Device[]
    const into = (d: Device) => (d.meta as { merged_into?: string } | null)?.merged_into
    setDevices(all.filter((d) => !into(d)))
    setAliases(new Map(all.filter(into).map((d) => [d.id, into(d)!])))
    setCategories(((ct.data ?? []) as Category[]).map((c) => ({ ...c, rules: c.rules ?? [], rating: c.rating ?? null })))
    setBlockSets(((bs.data ?? []) as BlockSet[]).map((b) => ({ ...b, config: normalizeBlockConfig(b.config) })))
  }, [session])

  useEffect(() => {
    reload()
    // A reinstalled extension is a new browser until link_browsers ties it to its computer, which
    // needs a few minutes of its time: keep linking while the dashboard stays open.
    const t = window.setInterval(() => { if (document.visibilityState === 'visible') reload() }, 5 * 60_000)
    return () => window.clearInterval(t)
  }, [reload])

  const [phoneProfiles, setPhoneProfiles] = useState<PhoneProfileRow[]>([])
  const reloadPhoneProfiles = useCallback(async () => {
    if (!session) return
    const { data } = await supabase.from('phone_profiles').select('*').eq('deleted', false).order('position')
    setPhoneProfiles(((data ?? []) as PhoneProfileRow[]).map((r) => ({ ...r, data: normalizePhoneProfile({ ...r.data, id: r.id }) })))
  }, [session])
  useEffect(() => { reloadPhoneProfiles() }, [reloadPhoneProfiles])
  // The Android app synced (usage, its profiles, its status): show the new state.
  useEffect(() => {
    const on = () => { reloadPhoneProfiles(); reload() }
    window.addEventListener('gatekeeper:synced', on)
    return () => window.removeEventListener('gatekeeper:synced', on)
  }, [reloadPhoneProfiles, reload])
  const patchSettings = useCallback((patch: Partial<Settings>) => setSettings((s) => (s ? { ...s, ...patch } : s)), [])

  const saveSettings = useCallback(
    async (patch: Partial<Settings>) => {
      if (!session) return
      setSettings((s) => (s ? { ...s, ...patch } : s))
      await supabase.from('settings').update(patch).eq('user_id', session.user.id)
    },
    [session],
  )

  const blockSetsChanged = useCallback(async () => {
    await reload()
    window.postMessage({ type: 'gatekeeper:block-sets-changed' }, location.origin)
  }, [reload])

  const toast = useCallback((msg: string) => {
    setMessage(msg)
    window.setTimeout(() => setMessage((m) => (m === msg ? null : m)), 3500)
  }, [])

  const deviceMap = useMemo(() => new Map(devices.map((d) => [d.id, d])), [devices])
  const uncatRating = settings?.uncategorized_rating ?? 5
  const catIndex = useMemo(() => indexCategories(categories, uncatRating), [categories, uncatRating])
  const value = useMemo<Store>(() => {
    return {
      session,
      ready,
      settings,
      devices,
      deviceMap,
      aliases,
      categories,
      catIndex,
      blockSets,
      goals: { ...DEFAULT_GOALS, ...(settings?.goals ?? {}) },
      protection: settings?.protection ?? { method: 'none' },
      appearance: { ...DEFAULT_APPEARANCE, ...(settings?.appearance ?? {}) },
      reload,
      saveSettings,
      patchSettings,
      phoneProfiles,
      reloadPhoneProfiles,
      blockSetsChanged,
      toast,
      message,
    }
  }, [session, ready, settings, devices, deviceMap, aliases, categories, catIndex, blockSets, reload, saveSettings, patchSettings, phoneProfiles, reloadPhoneProfiles, blockSetsChanged, toast, message])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useStore(): Store {
  const s = useContext(Ctx)
  if (!s) throw new Error('StoreProvider missing')
  return s
}
