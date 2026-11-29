import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase, shareSession } from './supabase'
import type { BlockSet, Category, Device, Goals, Protection, Settings } from '../../shared/model'
import { normalizeBlockConfig } from '../../shared/model'
import { indexCategories, type CategoryIndex } from '../../shared/stats'

const DEFAULT_GOALS: Goals = { screenMinutes: 300, distractingMinutes: 60, productiveMinutes: 240 }

interface Store {
  session: Session | null
  ready: boolean
  settings: Settings | null
  devices: Device[]
  categories: Category[]
  catIndex: CategoryIndex
  blockSets: BlockSet[]
  goals: Goals
  protection: Protection
  reload: () => Promise<void>
  saveSettings: (patch: Partial<Settings>) => Promise<void>
  toast: (msg: string) => void
  message: string | null
}

const Ctx = createContext<Store | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(false)
  const [settings, setSettings] = useState<Settings | null>(null)
  const [devices, setDevices] = useState<Device[]>([])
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
      // Follow the browser's time zone so "today" means the same everywhere.
      await supabase.from('settings').update({ timezone: tz }).eq('user_id', session.user.id)
      s = { ...s, timezone: tz }
    }
    setSettings(s)
    setDevices((dv.data ?? []) as Device[])
    setCategories(((ct.data ?? []) as Category[]).map((c) => ({ ...c, rules: c.rules ?? [] })))
    setBlockSets(((bs.data ?? []) as BlockSet[]).map((b) => ({ ...b, config: normalizeBlockConfig(b.config) })))
  }, [session])

  useEffect(() => {
    reload()
  }, [reload])

  const saveSettings = useCallback(
    async (patch: Partial<Settings>) => {
      if (!session) return
      setSettings((s) => (s ? { ...s, ...patch } : s))
      await supabase.from('settings').update(patch).eq('user_id', session.user.id)
    },
    [session],
  )

  const toast = useCallback((msg: string) => {
    setMessage(msg)
    window.setTimeout(() => setMessage((m) => (m === msg ? null : m)), 3200)
  }, [])

  const value = useMemo<Store>(
    () => ({
      session,
      ready,
      settings,
      devices,
      categories,
      catIndex: indexCategories(categories),
      blockSets,
      goals: { ...DEFAULT_GOALS, ...(settings?.goals ?? {}) },
      protection: settings?.protection ?? { method: 'none' },
      reload,
      saveSettings,
      toast,
      message,
    }),
    [session, ready, settings, devices, categories, blockSets, reload, saveSettings, toast, message],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useStore(): Store {
  const s = useContext(Ctx)
  if (!s) throw new Error('StoreProvider missing')
  return s
}
