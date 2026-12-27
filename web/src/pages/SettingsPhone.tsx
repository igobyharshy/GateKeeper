// Settings on a phone: wires the screens in web/src/settings/ to the store and Supabase.
// Computers keep their own layout (Settings.tsx). A section missing from PHONE_PAGES falls back to
// Settings.tsx's own phone page.
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store'
import { supabase } from '../supabase'
import { useIsDark } from '../theme'
import { ACCENTS } from '../accents'
import { inPhoneApp, openPhone, usePhoneInfo } from '../phone'
import { ThisComputerPage, hasComputerSettings } from '../settings/ThisComputer'
import { hasBrowserLock } from '../settings/BrowserLock'
import { clock12, useLock } from '../strict'
import type { Device, NotifyMode, Settings } from '../../../shared/model'
import { rememberCount, useBack } from '../ui/kit'
import { SettingsHome, ThisPhone, type HomeGroup } from '../settings/Home'
import { AccountPage, AppearancePage, DayPage, type SaveState } from '../settings/You'
import { DevicesPage, type DeviceView, type Download } from '../settings/Devices'
import { TrackingPage, type PcApp, type TrackingSwitches } from '../settings/Tracking'
import { useBackgroundApps, useComputerApps } from '../activity/apps'
import { NotificationsPage } from '../settings/Notifications'
import { BlockingSettingsPage } from '../settings/Blocking'
import { FloatingTimerPage, useFloatingTimer } from '../settings/FloatingTimer'
import { CountingPage, countsRowLine, useCounts } from '../settings/Counting'
import { usePauseLocked, usePauseSetting } from '../blocking/prefs'
import { pauseOn } from '../../../shared/profiles'
import { floatPrefs } from '../../../shared/floatTimer'
import { floatLine } from '../settings/FloatTimerDesk'
import { deviceIcon, machinesOf, shortDevice } from '../report/parts'
import { updateReady, useUpdate } from '../update'

const NOTIFY_WORD: Record<NotifyMode, string> = { off: 'off', app: 'in the app only', phone: 'phone notification' }

/** The sections in their groups, each with what's set in it: the phone's Settings list and the computer's section list. */
/** [desk]: the computer's list, which has the float timer as a section of its own. */
export function useSettingsGroups(desk = false): HomeGroup[] {
  const { settings, devices, categories, appearance, session } = useStore()
  const info = usePhoneInfo()
  const update = useUpdate()
  const ready = updateReady(update) ? `${update!.latest!.name} is ready` : null
  const t = settings?.tracking ?? {}
  const counted = [t.calls !== false && 'calls', t.media !== false && 'background play', t.inApps !== false && 'inside apps', t.privateTabs && 'private tabs'].filter(Boolean) as string[]
  const bg = t.background?.length ?? 0
  const left = info?.permissionsLeft ?? 0
  const off = !!info?.blockingOff || left > 0
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
  const protection = settings?.protection
  const blockingSub = [protection && !pauseOn(protection) ? 'No pause' : '10-second pause'].join(' · ')
  const groups: HomeGroup[] = [
    ...(inPhoneApp() ? [{ rows: [{ id: 'phone', label: 'This phone', icon: 'phone' as const, alert: off,
      sub: off ? `Blocking is off${left ? ` · ${left} permission${left === 1 ? '' : 's'} to allow` : ''}` : ready ?? 'Permissions, block screen, browsers' }] }] : []),
    ...(hasComputerSettings() ? [{ rows: [{ id: 'computer', label: 'This computer', icon: 'pc' as const, sub: ready ?? ((desk ? 'Check' : 'Float timer, check') + (hasBrowserLock() ? ', browsers' : '') + ', version') }] }] : []),
    { title: 'Tracking and blocking', rows: [
      { id: 'general', label: 'Your day', icon: 'today', sub: `Starts at ${clock12(settings?.day_start_minute ?? 0)}` },
      { id: 'categories', label: 'Categories', icon: 'category', sub: `${categories.length} categor${categories.length === 1 ? 'y' : 'ies'}` },
      { id: 'tracking', label: 'Tracking', icon: 'apps', sub: [counted.length ? cap(counted.join(', ')) : 'Only the app in front', bg ? `${bg} PC app${bg === 1 ? '' : 's'}` : null].filter(Boolean).join(' · ') },
      { id: 'blocking', label: 'Blocking', icon: 'block', sub: blockingSub },
      ...(desk && !inPhoneApp() ? [{ id: 'timer', label: 'Float timer', icon: 'timer' as const, sub: floatLine(floatPrefs(t.floatTimer)) }] : []),
    ] },
    { title: 'Devices and partners', rows: [
      { id: 'devices', label: 'Devices', icon: 'devices', sub: `${devices.length} device${devices.length === 1 ? '' : 's'}` },
      { id: 'notifications', label: 'Notifications', icon: 'bell', sub: `Partner blocks: ${NOTIFY_WORD[settings?.notify?.partnerBlocked ?? 'phone']}` },
    ] },
    { title: 'You', rows: [
      { id: 'appearance', label: 'Appearance', icon: 'palette', sub: `${cap(appearance.theme)} · ${ACCENTS.find((a) => a.id === (appearance.accent || 'purple'))?.label ?? ''}` },
      { id: 'account', label: 'Account', icon: 'person', sub: [settings?.display_name, session?.user.email].filter(Boolean).join(' · ') },
    ] },
  ]
  return groups
}

/** The sections and what's set in each. */
function HomePhone() {
  const { loaded } = useStore()
  const nav = useNavigate()
  const groups = useSettingsGroups()
  return <SettingsHome groups={groups} loading={!loaded} onOpen={(id) => nav(id === 'categories' ? '/categories' : `/settings/${id}`)} />
}

function ThisPhonePhone() {
  const info = usePhoneInfo()
  const { toast } = useStore()
  const back = useBack('/settings')
  // The float timer and scroll counts moved to Blocking → Reminders (Build 47): one place for them.
  return (
    <ThisPhone onBack={back}
      status={{ permissionsLeft: info?.permissionsLeft ?? 0, blockingOff: !!info?.blockingOff, blockSeconds: info?.blockSeconds ?? 0, browsers: info?.browsers ?? 8, version: info?.version ?? null }}
      onOpen={(path) => { if (!openPhone(path)) toast('Update the Gatekeeper app to open this') }} />
  )
}

/** Blocking → Reminders → Float timer: this phone's own settings, through the app's bridge. */
function FloatingTimerPhone() {
  const back = useBack('/blocking')
  const nav = useNavigate()
  const t = useFloatingTimer()
  const c = useCounts()
  return <FloatingTimerPage value={t.value} onChange={t.set} onBack={back} native={t.native} onPreview={t.preview}
    counts={countsRowLine(c.value)} onCounts={() => nav('/settings/counts')} counter={c.value.counter} onCounter={(counter) => c.set({ counter })} />
}

/** Float timer → Counted today: today's Reels and posts on this phone, through the app's bridge. */
function CountingPhone() {
  const back = useBack('/settings/timer')
  const c = useCounts()
  return <CountingPage value={c.value} onBack={back} native={c.native} />
}

/** Saves settings and remembers a failure, with a retry of the same change. */
export function useSettingsSaver(): { save: (patch: Partial<Settings>) => Promise<void>; state: SaveState } {
  const { saveSettings } = useStore()
  const [failed, setFailed] = useState<{ msg: string; patch: Partial<Settings> } | null>(null)
  const save = async (patch: Partial<Settings>) => {
    const err = await saveSettings(patch)
    setFailed(err ? { msg: err, patch } : null)
  }
  return { save, state: { error: failed?.msg ?? null, onRetry: failed ? () => void save(failed.patch) : undefined } }
}

function DayPhone() {
  const { settings } = useStore()
  const back = useBack('/settings')
  const { save, state } = useSettingsSaver()
  return <DayPage dayStart={settings?.day_start_minute ?? 0} onChange={(m) => void save({ day_start_minute: m })} onBack={back} save={state} />
}

function AppearancePhone() {
  const { appearance } = useStore()
  const back = useBack('/settings')
  const dark = useIsDark()
  const { save, state } = useSettingsSaver()
  return (
    <AppearancePage theme={appearance.theme} accent={appearance.accent || 'purple'} accents={ACCENTS as unknown as AccentList} dark={dark} onBack={back} save={state}
      onTheme={(theme) => void save({ appearance: { ...appearance, theme } })} onAccent={(accent) => void save({ appearance: { ...appearance, accent } })} />
  )
}
type AccentList = Parameters<typeof AppearancePage>[0]['accents']

function AccountPhone() {
  const { settings, session } = useStore()
  const { locked } = useLock()
  const back = useBack('/settings')
  const { save, state } = useSettingsSaver()
  return (
    <AccountPage email={session?.user.email ?? ''} name={settings?.display_name ?? ''} locked={locked} onBack={back} save={state}
      onName={(name) => void save({ display_name: name || null })} onSignOut={() => void supabase.auth.signOut()} />
  )
}

const REPO = 'https://github.com/igobyharshy/GateKeeper/releases'
export const DOWNLOADS: Download[] = [
  { key: 'android', icon: 'phone', title: 'Android', line: 'Phone time and blocking', href: `${REPO}/download/latest/Gatekeeper.apk` },
  { key: 'windows', icon: 'pc', title: 'Windows', line: 'App and window time', href: `${REPO}/download/desktop-latest/Gatekeeper-Setup.exe` },
  { key: 'chrome', icon: 'web', title: 'Chrome, Edge, Brave, Vivaldi', line: 'Site time and blocking. Unzip, then add it on the browser’s Extensions page.', href: `${REPO}/download/extension-latest/gatekeeper-chrome.zip` },
  { key: 'firefox', icon: 'web', title: 'Firefox', line: 'Site time and blocking', href: `${REPO}/download/extension-latest/gatekeeper-firefox.xpi` },
]
const DAY_MS = 86_400_000
/** "Synced 4 min ago"; after 3 days without a sync, "Not synced for 9 days". */
export function syncedLine(iso: string | null | undefined): { line: string; stale: boolean } {
  if (!iso) return { line: 'Never synced', stale: false }
  const s = (Date.now() - new Date(iso).getTime()) / 1000
  if (s < 90) return { line: 'Synced just now', stale: false }
  if (s < 3600) return { line: `Synced ${Math.round(s / 60)} min ago`, stale: false }
  if (s < 86400) return { line: `Synced ${Math.round(s / 3600)} h ago`, stale: false }
  const days = Math.round((s * 1000) / DAY_MS)
  return days >= 3 ? { line: `Not synced for ${days} days`, stale: true } : { line: `Synced ${days} d ago`, stale: false }
}

function DevicesPhone() {
  const { devices, reload, toast, loaded } = useStore()
  const { locked } = useLock()
  const back = useBack('/settings')
  const [failed, setFailed] = useState<{ msg: string; retry: () => void } | null>(null)
  const isBrowser = (d: Device) => d.kind === 'chrome' || d.kind === 'firefox' || d.kind === 'edge'
  const views: DeviceView[] = machinesOf(devices).flatMap(({ machine, browsers }) => [machine, ...browsers]).map((d) => {
    const sub = !!d.parent_id && devices.some((x) => x.id === d.parent_id)
    const sync = syncedLine(d.last_seen_at)
    return {
      id: d.id, icon: deviceIcon(d.kind), name: d.name, sub, isBrowser: isBrowser(d), parentId: d.parent_id ?? null,
      title: sub ? `${shortDevice(d)} on ${shortDevice(devices.find((x) => x.id === d.parent_id))}` : d.name,
      detail: isBrowser(d) ? `Browser${d.app_version ? ` · ${d.app_version}` : ''}` : `${d.platform ?? d.kind}${d.app_version ? ` · ${d.app_version}` : ''}`,
      synced: sync.line, stale: sync.stale,
    }
  })
  useEffect(() => { if (loaded && views.length) rememberCount('devices', views.length) }, [loaded, views.length])
  const update = async (id: string, patch: Partial<Device>) => {
    const r = await supabase.from('devices').update(patch).eq('id', id)
    setFailed(r.error ? { msg: r.error.message, retry: () => void update(id, patch) } : null)
    await reload()
  }
  return (
    <DevicesPage devices={views} computers={devices.filter((d) => d.kind === 'windows').map((d) => ({ id: d.id, name: d.name }))} downloads={DOWNLOADS}
      loading={!loaded} locked={locked} onBack={back} save={{ error: failed?.msg ?? null, onRetry: failed?.retry }}
      onRename={(id, name) => void update(id, { name })}
      onLink={(id, parent) => void update(id, { parent_id: parent, link_manual: true, ...(parent ? {} : { browser: null, browser_name: null }) })}
      onRemove={async (id) => {
        const r = await supabase.from('devices').delete().eq('id', id)
        if (r.error) { toast(r.error.message); return }
        await reload()
        toast('Device removed with its history')
      }} />
  )
}

/** Loads the PC apps only while the picker is open (a two-week usage read), and hands them up. */
function PcAppsLoader({ onApps }: { onApps: (apps: PcApp[] | null) => void }) {
  const { apps, loading } = useComputerApps()
  useEffect(() => { onApps(loading && !apps.length ? null : apps) }, [apps, loading]) // eslint-disable-line react-hooks/exhaustive-deps
  return null
}

function TrackingPhone() {
  const { settings, devices, toast } = useStore()
  const back = useBack('/settings')
  const { save, state } = useSettingsSaver()
  const [list, saveList] = useBackgroundApps()
  const [picker, setPicker] = useState(false)
  const [apps, setApps] = useState<PcApp[] | null>(null)
  const t = settings?.tracking ?? {}
  const switches: TrackingSwitches = { calls: t.calls !== false, media: t.media !== false, inApps: t.inApps !== false, privateTabs: !!t.privateTabs }
  return (
    <>
      {picker && <PcAppsLoader onApps={setApps} />}
      <TrackingPage switches={switches} hasPc={devices.some((d) => d.kind === 'windows')} background={list} picker={{ open: picker, apps }}
        onBack={back} save={state} onPicker={setPicker}
        onSwitch={(key, on) => void save({ tracking: { ...t, [key]: on } })}
        onAdd={(a) => void saveList([...list, { app: a.app, name: a.name, when: 'visible' }])}
        onWhen={(app, when) => void saveList(list.map((b) => (b.app === app ? { ...b, when } : b)))}
        onRemove={(b) => {
          const before = list
          void saveList(list.filter((x) => x.app !== b.app))
          toast(`${b.name} stopped counting in the background`, { action: { label: 'Undo', run: () => void saveList(before) } })
        }} />
    </>
  )
}

function NotificationsPhone() {
  const { settings } = useStore()
  const back = useBack('/settings')
  const { save, state } = useSettingsSaver()
  const n = settings?.notify ?? {}
  return (
    <NotificationsPage blocked={n.partnerBlocked ?? 'phone'} asks={n.partnerAsks === 'app' ? 'app' : 'phone'} onBack={back} save={state}
      onBlocked={(partnerBlocked) => void save({ notify: { ...n, partnerBlocked } })} onAsks={(partnerAsks) => void save({ notify: { ...n, partnerAsks } })} />
  )
}

function BlockingPhone() {
  const back = useBack('/settings')
  const { save, state } = useSettingsSaver()
  const { settings } = useStore()
  const pause = usePauseSetting()
  const locked = usePauseLocked()
  const protection = settings?.protection ?? { method: 'none' as const }
  return (
    <BlockingSettingsPage pause={pause.on} pauseLocked={locked} onBack={back} save={state}
      onPause={(on) => void save({ protection: { ...protection, pause: on } })} />
  )
}

/** Phone pages by section id ('' is the list of sections). */
export const PHONE_PAGES: Record<string, () => React.ReactElement> = {
  '': HomePhone,
  phone: ThisPhonePhone,
  computer: ThisComputerPage,
  timer: FloatingTimerPhone,
  counts: CountingPhone,
  general: DayPhone,
  appearance: AppearancePhone,
  account: AccountPhone,
  devices: DevicesPhone,
  tracking: TrackingPhone,
  blocking: BlockingPhone,
  notifications: NotificationsPhone,
}
