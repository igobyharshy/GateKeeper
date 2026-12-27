import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase, shareSession } from './supabase'
import type { Appearance, BlockSet, Category, Device, Protection, Settings } from '../../shared/model'
import { normalizeBlockConfig } from '../../shared/model'
import { indexCategories, type CategoryIndex } from '../../shared/stats'
import type { StrictComputerRow } from '../../shared/strictHold'
import { phoneSyncNow } from './phone'
import type { Snack } from './ui/kit'

// Before settings load (and on the sign-in page) keep the theme this browser last used, so a
// dark-mode user isn't flashed to light, and signing out doesn't reset the saved choice.
const DEFAULT_APPEARANCE: Appearance = (() => {
  try {
    const t = localStorage.getItem('gk-theme')
    return { theme: t === 'light' || t === 'dark' ? t : 'system', accent: localStorage.getItem('gk-accent') || 'purple' }
  } catch {
    return { theme: 'system', accent: 'purple' }
  }
})()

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
  /** Each computer's own Strict Mode (strict_computers), by the computer's device id. */
  strictPcs: StrictComputerRow[]
  /** Updates one computer's Strict Mode here only (after a server function already changed it). */
  patchStrictPc: (row: StrictComputerRow) => void
  protection: Protection
  appearance: Appearance
  reload: () => Promise<void>
  /** Saves at once; resolves to the error message when the save failed (the change is then rolled back), else null. */
  saveSettings: (patch: Partial<Settings>) => Promise<string | null>
  /** Updates settings here only (after a server function already changed them). */
  patchSettings: (patch: Partial<Settings>) => void
  /** After block sets change: tells the extension (if it's in this browser) to pick them up now. */
  blockSetsChanged: () => Promise<void>
  /** Shows a snackbar; with an [action] (Undo) it stays longer. */
  /** False until the first load of settings, devices, categories and blocking profiles has answered: show a Skeleton, not an empty state. */
  loaded: boolean
  /** Returns the snackbar's id, to dismiss exactly this one later. */
  toast: (msg: string, opts?: ToastOptions) => number
  snack: Snack | null
  /** Hides the snackbar; with an [id], only if that one is still showing. */
  dismissToast: (id?: number) => void
}

export interface ToastOptions { action?: { label: string; run: () => void }; ms?: number }
const TOAST_MS = 4000
const TOAST_ACTION_MS = 8000
let snackIds = 0

const Ctx = createContext<Store | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(false)
  const [settings, setSettings] = useState<Settings | null>(null)
  const [devices, setDevices] = useState<Device[]>([])
  const [aliases, setAliases] = useState<Map<string, string>>(new Map())
  const [categories, setCategories] = useState<Category[]>([])
  const [blockSets, setBlockSets] = useState<BlockSet[]>([])
  const [strictPcs, setStrictPcs] = useState<StrictComputerRow[]>([])
  const [loaded, setLoaded] = useState(false)
  const [snack, setSnack] = useState<Snack | null>(null)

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
    // …and fold a phone's reinstalls into one device (Build 35).
    await Promise.all([
      supabase.rpc('link_browsers').then(() => {}, () => {}),
      supabase.rpc('merge_phones').then(() => {}, () => {}),
    ])
    const [st, dv, ct, bs, sp] = await Promise.all([
      supabase.from('settings').select('*').maybeSingle(),
      supabase.from('devices').select('*').order('created_at'),
      supabase.from('categories').select('*').order('position'),
      supabase.from('block_sets').select('*').order('position'),
      supabase.from('strict_computers').select('device_id,strict'),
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
    if (!sp.error) setStrictPcs((sp.data ?? []) as StrictComputerRow[])
    setLoaded(true)
  }, [session])

  useEffect(() => {
    reload()
    // A reinstalled extension is a new browser until link_browsers ties it to its computer, which
    // needs a few minutes of its time: keep linking while the dashboard stays open.
    const t = window.setInterval(() => { if (document.visibilityState === 'visible') reload() }, 5 * 60_000)
    return () => window.clearInterval(t)
  }, [reload])

  // The Android app synced (usage, its status): show the new state.
  useEffect(() => {
    const on = () => { reload() }
    window.addEventListener('gatekeeper:synced', on)
    return () => window.removeEventListener('gatekeeper:synced', on)
  }, [reload])
  const patchSettings = useCallback((patch: Partial<Settings>) => setSettings((s) => (s ? { ...s, ...patch } : s)), [])
  const patchStrictPc = useCallback((row: StrictComputerRow) => setStrictPcs((l) => [...l.filter((r) => r.device_id !== row.device_id), row]), [])

  const saveSettings = useCallback(
    async (patch: Partial<Settings>): Promise<string | null> => {
      if (!session) return null
      let before: Settings | null = null
      setSettings((s) => { before = s; return s ? { ...s, ...patch } : s })
      const res = await supabase.from('settings').update(patch).eq('user_id', session.user.id)
      if (!res.error) return null
      // Put back what was there, so nothing looks saved that isn't.
      const keys = Object.keys(patch) as (keyof Settings)[]
      setSettings((s) => (s && before ? { ...s, ...Object.fromEntries(keys.map((k) => [k, before![k]])) } : s))
      return res.error.message
    },
    [session],
  )

  const blockSetsChanged = useCallback(async () => {
    await reload()
    window.postMessage({ type: 'gatekeeper:block-sets-changed' }, location.origin)
    phoneSyncNow()
  }, [reload])

  const toast = useCallback((msg: string, opts: ToastOptions = {}) => {
    const id = ++snackIds
    setSnack({ id, msg, action: opts.action })
    window.setTimeout(() => setSnack((s) => (s?.id === id ? null : s)), opts.ms ?? (opts.action ? TOAST_ACTION_MS : TOAST_MS))
    return id
  }, [])
  const dismissToast = useCallback((id?: number) => setSnack((s) => (id === undefined || s?.id === id ? null : s)), [])
  // Dev server only: lets the screenshot harness show a snackbar (with an action) on any page.
  useEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as { gkToast?: typeof toast }
    w.gkToast = toast
    return () => { delete w.gkToast }
  }, [toast])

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
      strictPcs,
      patchStrictPc,
      protection: settings?.protection ?? { method: 'none' },
      appearance: { ...DEFAULT_APPEARANCE, ...(settings?.appearance ?? {}) },
      reload,
      saveSettings,
      patchSettings,
      blockSetsChanged,
      toast,
      loaded,
      snack,
      dismissToast,
    }
  }, [session, ready, settings, devices, deviceMap, aliases, categories, catIndex, blockSets, strictPcs, patchStrictPc, reload, saveSettings, patchSettings, blockSetsChanged, toast, loaded, snack, dismissToast])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useStore(): Store {
  const s = useContext(Ctx)
  if (!s) throw new Error('StoreProvider missing')
  return s
}
