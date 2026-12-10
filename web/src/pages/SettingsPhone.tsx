// Settings on a phone: wires the screens in web/src/settings/ to the store and Supabase.
// Computers keep their own layout (Settings.tsx). A section missing from PHONE_PAGES falls back to
// Settings.tsx's own phone page.
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store'
import { ACCENTS } from '../accents'
import { inPhoneApp, openPhone, usePhoneInfo } from '../phone'
import { clock12 } from '../strict'
import type { NotifyMode } from '../../../shared/model'
import { useBack } from '../ui/kit'
import { SettingsHome, ThisPhone, type HomeGroup } from '../settings/Home'

const NOTIFY_WORD: Record<NotifyMode, string> = { off: 'off', app: 'in the app', phone: 'notification' }

/** The sections and what's set in each. */
function HomePhone() {
  const { settings, devices, categories, appearance, session, loaded } = useStore()
  const nav = useNavigate()
  const info = usePhoneInfo()
  const t = settings?.tracking ?? {}
  const counted = [t.calls !== false && 'calls', t.media !== false && 'background play', t.inApps !== false && 'inside apps', t.privateTabs && 'private tabs'].filter(Boolean) as string[]
  const bg = t.background?.length ?? 0
  const left = info?.permissionsLeft ?? 0
  const off = !!info?.blockingOff || left > 0
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
  const groups: HomeGroup[] = [
    ...(inPhoneApp() ? [{ rows: [{ id: 'phone', label: 'This phone', icon: 'phone' as const, alert: off,
      sub: off ? `Blocking is off${left ? ` · ${left} permission${left === 1 ? '' : 's'} to allow` : ''}` : 'Permissions, block screen, browsers' }] }] : []),
    { title: 'Your time', rows: [
      { id: 'general', label: 'Your day', icon: 'today', sub: `Starts at ${clock12(settings?.day_start_minute ?? 0)}` },
      { id: 'categories', label: 'Categories', icon: 'category', sub: `${categories.length} categor${categories.length === 1 ? 'y' : 'ies'}` },
      { id: 'tracking', label: 'Tracking', icon: 'apps', sub: [counted.length ? cap(counted.join(', ')) : 'Only the app in front', bg ? `${bg} PC app${bg === 1 ? '' : 's'}` : null].filter(Boolean).join(' · ') },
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
  return <SettingsHome groups={groups} loading={!loaded} onOpen={(id) => nav(id === 'categories' ? '/categories' : `/settings/${id}`)} />
}

function ThisPhonePhone() {
  const info = usePhoneInfo()
  const { toast } = useStore()
  const back = useBack('/settings')
  return (
    <ThisPhone onBack={back}
      status={{ permissionsLeft: info?.permissionsLeft ?? 0, blockingOff: !!info?.blockingOff, blockSeconds: info?.blockSeconds ?? 0, browsers: info?.browsers ?? 8, version: info?.version ?? null }}
      onOpen={(path) => { if (!openPhone(path)) toast('Update the Gatekeeper app to open this') }} />
  )
}

/** Phone pages by section id ('' is the list of sections). */
export const PHONE_PAGES: Record<string, () => React.ReactElement> = {
  '': HomePhone,
  phone: ThisPhonePhone,
}
