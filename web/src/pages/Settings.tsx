import { useState } from 'react'
import { NavLink, Navigate, useParams } from 'react-router-dom'
import { useStore } from '../store'
import { supabase } from '../supabase'
import { ACCENTS } from '../accents'
import { useIsDark } from '../theme'
import { STRICT_PATH, clock12, useStrict } from '../strict'
import type { BackgroundWhen, Device, ThemeMode } from '../../../shared/model'
import { AppPicker, useBackgroundApps } from '../activity/apps'
import { AppMark } from '../ui/AppMark'
import { fmtDuration } from '../../../shared/stats'
import { Icon, type IconName } from '../ui/Icon'
import { Btn, Dialog, Field, IBtn, Select, cx } from '../ui/kit'
import { deviceIcon, machinesOf, shortDevice } from '../report/parts'

const SECTIONS: { id: string; label: string; icon: IconName }[] = [
  { id: 'general', label: 'Goals', icon: 'flag' },
  { id: 'devices', label: 'Devices', icon: 'devices' },
  { id: 'tracking', label: 'Background apps', icon: 'apps' },
  { id: 'categories', label: 'Categories', icon: 'category' },
  { id: 'appearance', label: 'Appearance', icon: 'palette' },
  { id: 'account', label: 'Account', icon: 'person' },
]

export default function Settings() {
  const { section: raw = 'general' } = useParams()
  // Strict Mode moved to Blocking (the phone app and old links still open /settings/strict).
  if (raw === 'protection' || raw === 'strict') return <Navigate to={STRICT_PATH + location.search} replace />
  if (raw === 'categories') return <Navigate to="/categories" replace />
  const section = raw
  return (
    <div className="set-page" style={{ display: "contents" }}>
      <div className="page-head v2"><div className="title"><h1 className="t-hl">Settings</h1></div></div>
      <div className="set-layout">
        <nav className="set-nav">
          {SECTIONS.map((s) => <NavLink key={s.id} to={s.id === 'categories' ? '/categories' : `/settings/${s.id}`} className={() => cx('state', section === s.id && 'on')}><Icon name={s.icon} />{s.label}</NavLink>)}
        </nav>
        <div className="col gap-16" style={{ maxWidth: 820 }}>
          {section === 'general' && <General />}
          {section === 'appearance' && <AppearanceSection />}
          {section === 'devices' && <Devices />}
          {section === 'tracking' && <Tracking />}
          {section === 'account' && <Account />}
        </div>
      </div>
    </div>
  )
}

function Stepper({ value, onChange, step = 15, fmt }: { value: number; onChange: (v: number) => void; step?: number; fmt: (v: number) => string }) {
  return (
    <div className="stepper">
      <IBtn icon="remove" label="Less" kind="tonal" onClick={() => onChange(Math.max(step, value - step))} />
      <span className="v">{fmt(value)}</span>
      <IBtn icon="add" label="More" kind="tonal" onClick={() => onChange(value + step)} />
    </div>
  )
}

function General() {
  const { settings, saveSettings, goals } = useStore()
  return (
    <>
      <div className="set-card">
        <h3 className="t-tm">Daily limits</h3>
        <div className="set-row">
          <div className="text"><span className="t-bl">Wasted time</span></div>
          <Stepper value={goals.distractingMinutes} step={5} onChange={(v) => saveSettings({ goals: { ...goals, distractingMinutes: v } })} fmt={(v) => fmtDuration(v * 60)} />
        </div>
        <div className="set-row">
          <div className="text"><span className="t-bl">Screen time</span><span className="t-bs c-muted">Well-spent time doesn't count</span></div>
          <Stepper value={goals.screenMinutes} onChange={(v) => saveSettings({ goals: { ...goals, screenMinutes: v } })} fmt={(v) => fmtDuration(v * 60)} />
        </div>
        <span className="t-bs c-muted">Your stars come from these two.</span>
      </div>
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
  const { devices, reload, toast } = useStore()
  const [edit, setEdit] = useState<Device | null>(null)
  const [name, setName] = useState('')
  const [parent, setParent] = useState('')
  const { locked } = useStrict()
  const isBrowser = (d: Device) => d.kind === 'chrome' || d.kind === 'firefox' || d.kind === 'edge'
  const computers = devices.filter((d) => d.kind === 'windows')
  return (
    <>
      <div className="set-card">
        <h3 className="t-tm">Your devices</h3>
        {devices.length === 0 && <span className="t-bm c-muted">Nothing connected yet.</span>}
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
function Tracking() {
  const [list, save] = useBackgroundApps()
  const [adding, setAdding] = useState(false)
  const setWhen = (app: string, when: BackgroundWhen) => save(list.map((b) => (b.app === app ? { ...b, when } : b)))
  return (
    <div className="set-card">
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
      <Btn kind="tonal" icon="add" style={{ alignSelf: 'flex-start', marginTop: 4 }} onClick={() => setAdding(true)}>Add an app</Btn>
      {adding && <AppPicker title="Count in the background" exclude={new Set(list.map((b) => b.app))} onClose={() => setAdding(false)}
        onPick={(a) => { setAdding(false); void save([...list, { app: a.app, name: a.name, when: 'visible' }]) }} />}
    </div>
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
