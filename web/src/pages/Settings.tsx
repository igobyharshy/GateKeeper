import { useEffect, useRef, useState } from 'react'
import { NavLink, Navigate, useNavigate, useParams } from 'react-router-dom'
import { useStore } from '../store'
import { supabase } from '../supabase'
import { ACCENTS } from '../accents'
import { inPhoneApp, openPhone, usePhoneInfo } from '../phone'
import { useIsDark } from '../theme'
import { STRICT_PATH, clock12, useStrict } from '../strict'
import type { BackgroundWhen, Device, NotifyMode, ThemeMode } from '../../../shared/model'
import { AppPicker, useBackgroundApps } from '../activity/apps'
import { AppMark } from '../ui/AppMark'
import { Icon, type IconName } from '../ui/Icon'
import { Btn, Dialog, Field, IBtn, Seg, Select, Skeleton, Switch, TopBar, cx, lastHeight, rememberHeight, useBack, useNarrow } from '../ui/kit'
import { deviceIcon, machinesOf, shortDevice } from '../report/parts'
import { PHONE_PAGES } from './SettingsPhone'
import { saveError } from './BlockingPhone'
import { PauseScreen } from '../blocking/PauseScreen'
import { DISTRACTIONS_TITLE, PAUSE_OFF_LINE, PAUSE_TITLE, distractionsLine, pauseLine, useDistractionsOnPhones, usePauseLocked, usePauseSetting } from '../blocking/prefs'
import { pauseOn } from '../../../shared/profiles'

const SECTIONS: { id: string; label: string; icon: IconName }[] = [
  ...(inPhoneApp() ? [{ id: 'phone', label: 'This phone', icon: 'phone' as IconName }] : []),
  { id: 'general', label: 'General', icon: 'today' },
  { id: 'devices', label: 'Devices', icon: 'devices' },
  { id: 'tracking', label: 'Tracking', icon: 'apps' },
  { id: 'blocking', label: 'Blocking', icon: 'block' },
  { id: 'notifications', label: 'Notifications', icon: 'bell' },
  { id: 'categories', label: 'Categories', icon: 'category' },
  { id: 'appearance', label: 'Appearance', icon: 'palette' },
  { id: 'account', label: 'Account', icon: 'person' },
]

export default function Settings() {
  const { section: param } = useParams()
  const phone = useNarrow()
  const toSettings = useBack('/settings')
  const raw = param ?? (phone ? '' : inPhoneApp() ? 'phone' : 'general')
  // Strict Mode moved to Blocking (the phone app and old links still open /settings/strict).
  if (raw === 'protection' || raw === 'strict') return <Navigate to={STRICT_PATH + location.search} replace />
  if (raw === 'categories') return <Navigate to="/categories" replace />
  const section = raw
  const content = (
    <>
      {section === 'phone' && <ThisPhone />}
      {section === 'general' && <General />}
      {section === 'appearance' && <AppearanceSection />}
      {section === 'devices' && <Devices />}
      {section === 'tracking' && <Tracking />}
      {section === 'blocking' && <BlockingSection />}
      {section === 'notifications' && <Notifications />}
      {section === 'account' && <Account />}
    </>
  )
  // A phone: a list of sections, each its own page (web/src/settings/ via SettingsPhone.tsx).
  if (phone) {
    // 'timer' is a page under This phone (Floating timer), not a section of its own.
    const Page = PHONE_PAGES[SECTIONS.some((x) => x.id === section) || section === 'timer' ? section : '']
    if (Page) return <Page />
    const cur = SECTIONS.find((x) => x.id === section)
    if (!cur) return <SettingsIndex />
    return (
      <>
        <TopBar title={cur.label} back={toSettings} />
        <div className="col gap-12">{content}</div>
      </>
    )
  }
  return (
    <div className="set-page" style={{ display: "contents" }}>
      <div className="page-head v2"><div className="title"><h1 className="t-hl">Settings</h1></div></div>
      <div className="set-layout">
        <nav className="set-nav">
          {SECTIONS.map((s) => <NavLink key={s.id} to={s.id === 'categories' ? '/categories' : `/settings/${s.id}`} className={() => cx('state', section === s.id && 'on')}><Icon name={s.icon} />{s.label}</NavLink>)}
        </nav>
        <div className="col gap-16" style={{ maxWidth: 820 }}>{content}</div>
      </div>
    </div>
  )
}

/** Settings on a phone: one row per section, with what's set in it. */
function SettingsIndex() {
  const { settings, devices, categories, appearance, session, loaded } = useStore()
  const nav = useNavigate()
  const info = usePhoneInfo()
  const bg = settings?.tracking?.background?.length ?? 0
  const dsm = settings?.day_start_minute ?? 0
  const sub: Record<string, string> = {
    phone: info?.permissionsLeft ? `${info.permissionsLeft} permission${info.permissionsLeft === 1 ? '' : 's'} left` : 'Permissions, block screen, browsers',
    general: [`Day starts ${clock12(dsm)}`, settings?.display_name].filter(Boolean).join(' · '),
    devices: `${devices.length} device${devices.length === 1 ? '' : 's'}`,
    tracking: [settings?.tracking?.calls === false ? 'Calls off' : 'Calls', settings?.tracking?.privateTabs ? 'private tabs' : null, bg ? `${bg} PC app${bg === 1 ? '' : 's'}` : null].filter(Boolean).join(' · '),
    blocking: [settings?.protection && !pauseOn(settings.protection) ? 'No pause' : '10-second pause', settings?.protection?.distractionsOnPhones ? 'Hide distractions on phones' : null].filter(Boolean).join(' · '),
    notifications: `Partners' blocks: ${MODE_LABEL[settings?.notify?.partnerBlocked ?? 'phone']}`,
    categories: `${categories.filter((c) => !c.parent_id).length} categories`,
    appearance: `${appearance.theme[0].toUpperCase()}${appearance.theme.slice(1)} · ${ACCENTS.find((a) => a.id === (appearance.accent || 'purple'))?.label ?? ''}`,
    account: session?.user.email ?? '',
  }
  // Until the first load answers these would read "0 devices" and the default day start: keep the line, leave it blank.
  if (!loaded) for (const k of ['general', 'devices', 'tracking', 'notifications', 'categories']) sub[k] = '\u00A0'
  return (
    <>
      <TopBar title="Settings" />
      <div className="rows">
        {SECTIONS.map((x) => (
          <button key={x.id} type="button" className="r click" onClick={() => nav(x.id === 'categories' ? '/categories' : `/settings/${x.id}`)}>
            <span className="lead-icon"><Icon name={x.icon} /></span>
            <span className="text"><span className="t-bl">{x.label}</span><span className="t-bs c-muted ellipsis">{sub[x.id]}</span></span>
            <Icon name="chevRight" className="c-faint" />
          </button>
        ))}
      </div>
    </>
  )
}

/** The phone app's own settings: what only this phone has. Each opens the phone's screen for it. */
function ThisPhone() {
  const info = usePhoneInfo()
  const row = (icon: IconName, title: string, sub: string, path?: string) => (
    <button type="button" className="r click" disabled={!path} onClick={() => path && openPhone(path)}>
      <Icon name={icon} className="c-muted" />
      <span className="text"><span className="t-bl">{title}</span><span className="t-bs c-muted">{sub}</span></span>
      {path && <Icon name="chevRight" className="c-faint" />}
    </button>
  )
  const left = info?.permissionsLeft ?? 0
  return (
    <div className="set-card">
      <div className="rows flat">
        {row('shield', 'Permissions', left ? `${left} left` : 'All set', '/phone/setup')}
        {row('block', 'Block screen', `Close after ${info?.blockSeconds ?? 10} s`, '/phone/block-screen')}
        {row('globe', 'Browsers', `${info?.browsers ?? 8} supported`, '/phone/browsers')}
        {row('info', 'Version', info?.version ?? '—')}
      </div>
    </div>
  )
}

function General() {
  const { settings, saveSettings } = useStore()
  return (
    <>
      <div className="set-card">
        <h3 className="t-tm">Your day</h3>
        <div className="set-row">
          <div className="text"><span className="t-bl">Day starts at</span><span className="t-bs c-muted">Late nights count toward the day before</span></div>
          <input className="time-input" type="time" value={`${String(Math.floor((settings?.day_start_minute ?? 0) / 60)).padStart(2, '0')}:${String((settings?.day_start_minute ?? 0) % 60).padStart(2, '0')}`}
            onChange={(e) => { const [h, m] = e.target.value.split(':').map(Number); saveSettings({ day_start_minute: (h || 0) * 60 + (m || 0) }) }} />
        </div>
        <div className="set-row">
          <div className="text"><span className="t-bl">Your name</span></div>
          <div className="field sm" style={{ width: 220 }}><input defaultValue={settings?.display_name ?? ''} placeholder="Name" onBlur={(e) => saveSettings({ display_name: e.target.value.trim() || null })} /></div>
        </div>
      </div>
    </>
  )
}

function AppearanceSection() {
  const { appearance, saveSettings } = useStore()
  const dark = useIsDark()
  const set = (p: Partial<typeof appearance>) => saveSettings({ appearance: { ...appearance, ...p } })
  const modes: { v: ThemeMode; label: string; icon: IconName }[] = [
    { v: 'light', label: 'Light', icon: 'light' }, { v: 'dark', label: 'Dark', icon: 'dark' }, { v: 'system', label: 'System', icon: 'autoTheme' },
  ]
  return (
    <div className="set-card" style={{ gap: 16 }}>
      <h3 className="t-tm">Theme</h3>
      <div className="theme-seg-big">
        {modes.map((m) => <button key={m.v} type="button" className={cx('state', appearance.theme === m.v && 'on')} onClick={() => set({ theme: m.v })}><Icon name={m.icon} />{m.label}</button>)}
      </div>
      <h3 className="t-tm">Colour</h3>
      <div className="accent-grid big" role="radiogroup" aria-label="Colour theme">
        {ACCENTS.map((a) => {
          const [pr, pc, sf] = dark ? a.dark : a.light
          const on = (appearance.accent || 'purple') === a.id
          return (
            <button key={a.id} type="button" role="radio" aria-checked={on} className={cx('accent-sw state', on && 'on')} onClick={() => set({ accent: a.id })}>
              <span className="sw" style={{ background: sf, borderColor: pc }}><i style={{ background: pr }} /><b style={{ background: pc }} />{on && <Icon name="check" style={{ color: pr }} />}</span>
              <span className="t-bs">{a.label}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

const REPO = 'https://github.com/igobyharshy/GateKeeper/releases'
const DOWNLOADS: { key: string; icon: IconName; title: string; body: string; href: string; cta: string }[] = [
  { key: 'android', icon: 'phone', title: 'Android', body: 'Phone time and blocking.', href: `${REPO}/download/latest/Gatekeeper.apk`, cta: 'Download APK' },
  { key: 'windows', icon: 'pc', title: 'Windows', body: 'App and window time.', href: `${REPO}/download/desktop-latest/Gatekeeper-Setup.exe`, cta: 'Download for Windows' },
  { key: 'chrome', icon: 'web', title: 'Chrome, Edge, Brave, Vivaldi', body: 'Site time and blocking. Unzip, then Load unpacked with Developer mode on.', href: `${REPO}/download/extension-latest/gatekeeper-chrome.zip`, cta: 'Download extension' },
  { key: 'firefox', icon: 'web', title: 'Firefox', body: 'Site time and blocking.', href: `${REPO}/download/extension-latest/gatekeeper-firefox.xpi`, cta: 'Download for Firefox' },
]

export function ago(iso?: string | null): string {
  if (!iso) return 'Never synced'
  const s = (Date.now() - new Date(iso).getTime()) / 1000
  if (s < 90) return 'Synced just now'
  if (s < 3600) return `Synced ${Math.round(s / 60)} min ago`
  if (s < 86400) return `Synced ${Math.round(s / 3600)} h ago`
  return `Synced ${Math.round(s / 86400)} d ago`
}

function Devices() {
  const { devices, reload, toast, loaded } = useStore()
  const phone = useNarrow()
  const card = useRef<HTMLDivElement>(null)
  useEffect(() => { if (loaded && card.current) rememberHeight('devices', card.current.offsetHeight) }, [loaded, devices])
  const savedHeight = lastHeight('devices')
  const [edit, setEdit] = useState<Device | null>(null)
  const [name, setName] = useState('')
  const [parent, setParent] = useState('')
  const { locked } = useStrict()
  const isBrowser = (d: Device) => d.kind === 'chrome' || d.kind === 'firefox' || d.kind === 'edge'
  const computers = devices.filter((d) => d.kind === 'windows')
  return (
    <>
      <div className="set-card" ref={card} style={!loaded && phone && savedHeight ? { minHeight: savedHeight } : undefined}>
        <h3 className="t-tm">Your devices</h3>
        {!loaded && phone && <Skeleton variant="box" height={savedHeight ? undefined : 'calc(5 * var(--skel-device-row))'} />}
        {loaded && devices.length === 0 && <span className="t-bm c-muted">Nothing connected yet.</span>}
        {machinesOf(devices).flatMap(({ machine, browsers }) => [machine, ...browsers]).map((d) => {
          const sub = !!d.parent_id && devices.some((x) => x.id === d.parent_id)
          return (
            <div key={d.id} className={cx('set-row', sub && 'sub')}>
              <span className="lead-icon"><Icon name={deviceIcon(d.kind)} /></span>
              <div className="text">
                <span className="t-bl">{sub ? `${shortDevice(d)} on ${shortDevice(devices.find((x) => x.id === d.parent_id))}` : d.name}</span>
                <span className="t-bs c-muted">{sub ? 'Browser' : `${d.platform ?? d.kind}${d.app_version ? ` · ${d.app_version}` : ''}`} · {ago(d.last_seen_at)}</span>
              </div>
              <IBtn icon="edit" label="Rename or remove" onClick={() => { setEdit(d); setName(d.name); setParent(d.parent_id ?? '') }} />
            </div>
          )
        })}
      </div>
      <h3 className="sec-label">Add a device</h3>
      <div className="grid two">
        {DOWNLOADS.map((d) => (
          <div key={d.key} className="card pad dl-card">
            <div className="row gap-12"><span className="lead-icon"><Icon name={d.icon} /></span><span className="t-tm">{d.title}</span></div>
            <span className="t-bm c-muted">{d.body}</span>
            <a className="btn tonal has-icon state" href={d.href} style={{ alignSelf: 'flex-start' }}><Icon name="download" />{d.cta}</a>
          </div>
        ))}
      </div>
      {edit && (
        <Dialog title="Device" onClose={() => setEdit(null)} actions={<>
          <Btn kind="error-text" icon="trash" disabled={locked} title={locked ? 'Strict Mode is on' : undefined} onClick={async () => { const r = await supabase.from('devices').delete().eq('id', edit.id); if (r.error) { toast(r.error.message); return } setEdit(null); await reload(); toast('Device removed with its history') }}>Remove</Btn>
          <Btn kind="text" onClick={() => setEdit(null)}>Cancel</Btn>
          <Btn onClick={async () => {
            const patch: Partial<Device> = { name: name.trim() || edit.name }
            if (isBrowser(edit) && parent !== (edit.parent_id ?? '')) Object.assign(patch, { parent_id: parent || null, link_manual: true, ...(parent ? {} : { browser: null, browser_name: null }) })
            await supabase.from('devices').update(patch).eq('id', edit.id); setEdit(null); await reload()
          }}>Save</Btn>
        </>}>
          <Field label="Name" value={name} onChange={setName} style={{ ['--label-bg' as string]: 'var(--surface-high)' }} />
          {isBrowser(edit) && computers.length > 0 && (
            <>
              <Select label="Runs on" value={parent} onChange={setParent} options={[{ value: '', label: 'Not on a computer with Gatekeeper' }, ...computers.map((c) => ({ value: c.id, label: c.name }))]} />
              <span className="t-bs c-muted">On a computer with the Windows app, a site only counts while that browser is in front, so nothing is counted twice. Gatekeeper sets this by itself.</span>
            </>
          )}
          <span className="t-bs c-muted">Removing a device deletes its history from your account.</span>
        </Dialog>
      )}
    </>
  )
}

/** Apps the Windows app counts even when they aren't the window in front. */
const MODE_LABEL: Record<NotifyMode, string> = { off: 'Off', app: 'In Gatekeeper', phone: 'Phone too' }

/** How each notice reaches you (Build 37). "Phone too" = also an Android notification on your phones. */
function Notifications() {
  const { settings, saveSettings } = useStore()
  const n = settings?.notify ?? {}
  const set = (patch: Partial<typeof n>) => saveSettings({ notify: { ...n, ...patch } })
  const all: { value: NotifyMode; label: string }[] = [{ value: 'off', label: 'Off' }, { value: 'app', label: 'In Gatekeeper' }, { value: 'phone', label: 'Phone too' }]
  return (
    <div className="set-card">
      <h3 className="t-tm">From partners</h3>
      <div className="notify-row">
        <span className="text"><span className="t-bl">A partner hits a block</span><span className="t-bs c-muted">What they tried and when. Listed in Partners; on your phone, a notification</span></span>
        <Seg items={all} value={n.partnerBlocked ?? 'phone'} onChange={(v) => void set({ partnerBlocked: v })} />
      </div>
      <div className="notify-row">
        <span className="text"><span className="t-bl">A partner asks to unlock Strict Mode</span><span className="t-bs c-muted">Always shown in Partners, since they're waiting for your answer</span></span>
        <Seg items={all.slice(1)} value={n.partnerAsks === 'app' ? 'app' : 'phone'} onChange={(v) => void set({ partnerAsks: v })} />
      </div>
    </div>
  )
}

/** How blocking behaves on phones (what's blocked stays on Blocking). Same settings as the phone's page. */
function BlockingSection() {
  const { settings, saveSettings, toast } = useStore()
  const pause = usePauseSetting()
  const show = useDistractionsOnPhones()
  const locked = usePauseLocked()
  const [waiting, setWaiting] = useState(false)
  const protection = settings?.protection ?? { method: 'none' as const }
  const save = async (patch: Partial<typeof protection>) => { const err = await saveSettings({ protection: { ...protection, ...patch } }); if (err) toast(saveError(err)) }
  return (
    <div className="set-card">
      <h3 className="t-tm">Phones</h3>
      <div className="rows flat">
        <label className={cx('r scope-r', locked && 'off')}>
          <Icon name="hourglass" className="c-muted" />
          <span className="text"><span className="t-bl">{PAUSE_TITLE}</span><span className="t-bs c-muted">{pauseLine(pause.on, locked)}</span></span>
          <Switch on={pause.on} label={PAUSE_TITLE} disabled={locked} onChange={(on) => (on ? void save({ pause: true }) : setWaiting(true))} />
        </label>
        <label className="r scope-r">
          <Icon name="visibilityOff" className="c-muted" />
          <span className="text"><span className="t-bl">{DISTRACTIONS_TITLE}</span><span className="t-bs c-muted">{distractionsLine(show.on)}</span></span>
          <Switch on={show.on} label={DISTRACTIONS_TITLE} onChange={(on) => void save({ distractionsOnPhones: on })} />
        </label>
      </div>
      {waiting && <PauseScreen title={PAUSE_TITLE} line={PAUSE_OFF_LINE} onCancel={() => setWaiting(false)} onContinue={() => { setWaiting(false); void save({ pause: false }) }} />}
    </div>
  )
}

function Tracking() {
  const { settings, saveSettings, devices } = useStore()
  const [list, save] = useBackgroundApps()
  const [adding, setAdding] = useState(false)
  const setWhen = (app: string, when: BackgroundWhen) => save(list.map((b) => (b.app === app ? { ...b, when } : b)))
  const t = settings?.tracking ?? {}
  const set = (patch: Partial<typeof t>) => saveSettings({ tracking: { ...t, ...patch } })
  const hasPc = devices.some((d) => d.kind === 'windows')
  return (
    <>
    <div className="set-card">
      <h3 className="t-tm">Phones</h3>
      <div className="rows flat">
        <label className="r scope-r">
          <Icon name="call" className="c-muted" />
          <span className="text"><span className="t-bl">Calls</span><span className="t-bs c-muted">Phone and app calls (WhatsApp, Signal…), also with the screen off</span></span>
          <Switch on={t.calls !== false} label="Calls" onChange={(on) => void set({ calls: on })} />
        </label>
        <label className="r scope-r">
          <Icon name="play" className="c-muted" />
          <span className="text"><span className="t-bl">Playing in the background</span><span className="t-bs c-muted">Music and videos playing while you’re in another app or the screen is off</span></span>
          <Switch on={t.media !== false} label="Playing in the background" onChange={(on) => void set({ media: on })} />
        </label>
        <label className="r scope-r">
          <Icon name="apps" className="c-muted" />
          <span className="text"><span className="t-bl">Inside apps</span><span className="t-bs c-muted">Each reel, Short, video and post in Instagram, YouTube, Reddit, X and Pinterest. Never messages.</span></span>
          <Switch on={t.inApps !== false} label="Inside apps" onChange={(on) => void set({ inApps: on })} />
        </label>
        <label className="r scope-r">
          <Icon name="visibilityOff" className="c-muted" />
          <span className="text"><span className="t-bl">Private tabs</span><span className="t-bs c-muted">Count incognito and private tabs in browsers too</span></span>
          <Switch on={!!t.privateTabs} label="Private tabs" onChange={(on) => void set({ privateTabs: on })} />
        </label>
      </div>
    </div>
    {hasPc && <div className="set-card">
      <h3 className="t-tm">Count in the background</h3>
      {list.length === 0 && <span className="t-bm c-muted">Only the window in front counts.</span>}
      {list.map((b) => (
        <div key={b.app} className="set-row">
          <AppMark label={b.name} app={b.app} size={32} />
          <div className="text"><span className="t-bl">{b.name}</span><span className="t-bs c-faint">{b.app}</span></div>
          <span className="mini-seg" role="radiogroup">
            <button type="button" role="radio" aria-checked={b.when === 'visible'} className={cx('state', b.when === 'visible' && 'on')} data-tip="While it’s open and not minimized, on any monitor" onClick={() => setWhen(b.app, 'visible')}>Visible</button>
            <button type="button" role="radio" aria-checked={b.when === 'running'} className={cx('state', b.when === 'running' && 'on')} data-tip="Also while it’s minimized or in the tray" onClick={() => setWhen(b.app, 'running')}>Running</button>
          </span>
          <IBtn icon="close" label="Remove" onClick={() => save(list.filter((x) => x.app !== b.app))} />
        </div>
      ))}
      <Btn kind="tonal" icon="add" style={{ alignSelf: 'flex-start', marginTop: 4 }} onClick={() => setAdding(true)}>Add a PC app</Btn>
      {adding && <AppPicker title="Count in the background" exclude={new Set(list.map((b) => b.app))} onClose={() => setAdding(false)}
        onPick={(a) => { setAdding(false); void save([...list, { app: a.app, name: a.name, when: 'visible' }]) }} />}
    </div>}
    </>
  )
}

function Account() {
  const { session } = useStore()
  const { locked } = useStrict()
  return (
    <div className="set-card">
      <h3 className="t-tm">Account</h3>
      <div className="set-row">
        <span className="lead-icon"><Icon name="person" /></span>
        <div className="text">
          <span className="t-bl">{session?.user.email}</span>
          <span className="t-bs c-muted">{locked ? 'Strict Mode is on, so you can\'t sign out until you unlock it' : 'Signed in on this device'}</span>
        </div>
        <Btn kind="outlined" icon={locked ? 'lock' : 'logout'} disabled={locked} onClick={() => supabase.auth.signOut()}>Sign out</Btn>
      </div>
    </div>
  )
}
