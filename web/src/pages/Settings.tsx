import { useState } from 'react'
import { NavLink, useParams } from 'react-router-dom'
import { useStore } from '../store'
import { supabase } from '../supabase'
import { ACCENTS } from '../accents'
import { useIsDark } from '../theme'
import { LockBanner, clock12, hashPin, useLock } from '../components/Protection'
import type { Device, Protection, ProtectionMethod, ThemeMode } from '../../../shared/model'
import { fmtDuration } from '../../../shared/stats'
import { Icon, type IconName } from '../ui/Icon'
import { Btn, Dialog, Field, IBtn, cx } from '../ui/kit'
import { deviceIcon } from '../report/parts'

const SECTIONS: { id: string; label: string; icon: IconName }[] = [
  { id: 'general', label: 'Goals and day', icon: 'tune' },
  { id: 'appearance', label: 'Appearance', icon: 'palette' },
  { id: 'protection', label: 'Protection', icon: 'shield' },
  { id: 'devices', label: 'Devices', icon: 'devices' },
  { id: 'account', label: 'Account', icon: 'person' },
]

export default function Settings() {
  const { section = 'general' } = useParams()
  return (
    <>
      <div className="page-head"><div className="title"><h1 className="t-hl">Settings</h1></div></div>
      <div className="set-layout">
        <nav className="set-nav">
          {SECTIONS.map((s) => <NavLink key={s.id} to={`/settings/${s.id}`} className={() => cx('state', section === s.id && 'on')}><Icon name={s.icon} />{s.label}</NavLink>)}
        </nav>
        <div className="col gap-16" style={{ maxWidth: 820 }}>
          {section === 'general' && <General />}
          {section === 'appearance' && <AppearanceSection />}
          {section === 'protection' && <ProtectionSection />}
          {section === 'devices' && <Devices />}
          {section === 'account' && <Account />}
        </div>
      </div>
    </>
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
        <h3 className="t-tm">Daily goals</h3>
        <span className="t-bs c-muted">They decide your stars. 5 stars at 90+ points: 50 for keeping low-rated time within its budget, 50 for screen time within its goal.</span>
        <div className="set-row">
          <div className="text"><span className="t-bl">Screen time goal</span><span className="t-bs c-muted">Time in categories you rated 6 or more doesn't count</span></div>
          <Stepper value={goals.screenMinutes} onChange={(v) => saveSettings({ goals: { ...goals, screenMinutes: v } })} fmt={(v) => fmtDuration(v * 60)} />
        </div>
        <div className="set-row">
          <div className="text"><span className="t-bl">Low-rated time budget</span><span className="t-bs c-muted">Time in categories rated below 5; a 0 counts fully, a 4 counts a fifth</span></div>
          <Stepper value={goals.distractingMinutes} step={5} onChange={(v) => saveSettings({ goals: { ...goals, distractingMinutes: v } })} fmt={(v) => fmtDuration(v * 60)} />
        </div>
      </div>
      <div className="set-card">
        <h3 className="t-tm">Your day</h3>
        <div className="set-row">
          <div className="text"><span className="t-bl">Day starts at</span><span className="t-bs c-muted">Late nights count toward the day before until {clock12(settings?.day_start_minute ?? 0)}. Time zone: {settings?.timezone}.</span></div>
          <input className="time-input" type="time" value={`${String(Math.floor((settings?.day_start_minute ?? 0) / 60)).padStart(2, '0')}:${String((settings?.day_start_minute ?? 0) % 60).padStart(2, '0')}`}
            onChange={(e) => { const [h, m] = e.target.value.split(':').map(Number); saveSettings({ day_start_minute: (h || 0) * 60 + (m || 0) }) }} />
        </div>
        <div className="set-row">
          <div className="text"><span className="t-bl">Your name</span><span className="t-bs c-muted">For the greeting on the dashboard</span></div>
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
      <span className="t-bs c-muted">Applies to the dashboard here, in the Windows and Android apps, and in the browser extension.</span>
    </div>
  )
}

const METHODS: { m: ProtectionMethod; title: string; line: string; icon: IconName }[] = [
  { m: 'none', title: 'No lock', line: 'Edit any time', icon: 'lockOpen' },
  { m: 'cooldown', title: 'Cooldown', line: 'Wait on screen before editing', icon: 'hourglass' },
  { m: 'pin', title: 'PIN', line: 'Someone else keeps the PIN', icon: 'dialpad' },
  { m: 'typing', title: 'Typing test', line: 'Type random words to edit', icon: 'keyboard' },
  { m: 'timer', title: 'Timer', line: 'Locked until a date and time', icon: 'timer' },
  { m: 'window', title: 'Editing hours', line: 'Editable only at set hours, then locks again', icon: 'schedule' },
]

function ProtectionSection() {
  const { protection, saveSettings, toast } = useStore()
  const lock = useLock()
  const [draft, setDraft] = useState<Protection>(protection)
  const [pin, setPin] = useState('')
  const [editing, setEditing] = useState(false)
  const save = async () => {
    const p: Protection = { ...draft }
    if (p.method === 'pin') {
      if (pin.length < 4) { toast('The PIN needs at least 4 digits'); return }
      p.pinHash = await hashPin(pin)
    }
    if (p.method === 'timer' && !p.lockedUntil) p.lockedUntil = Date.now() + 24 * 3600_000
    await saveSettings({ protection: p })
    lock.relock()
    setEditing(false)
    setPin('')
    toast('Protection saved')
  }
  const cur = METHODS.find((m) => m.m === protection.method)!
  return (
    <>
      <LockBanner lock={lock} />
      <div className="set-card">
        <h3 className="t-tm">What guards your block sets</h3>
        <span className="t-bs c-muted">Turning off or editing block sets, and changing this, needs an unlock. New block sets can always be added.</span>
        {!editing ? (
          <div className="set-row">
            <span className="lead-icon"><Icon name={cur.icon} /></span>
            <div className="text"><span className="t-bl">{cur.title}</span><span className="t-bs c-muted">{cur.line}</span></div>
            <Btn kind="tonal" disabled={lock.locked} onClick={() => { setDraft(protection); setEditing(true) }}>Change</Btn>
          </div>
        ) : (
          <div className="col gap-12">
            <div className="rows flat">
              {METHODS.map((m) => (
                <button key={m.m} type="button" className={cx('r click', draft.method === m.m && 'sel')} onClick={() => setDraft({ ...draft, method: m.m })} style={draft.method === m.m ? { background: 'var(--secondary-container)' } : undefined}>
                  <Icon name={m.icon} className="c-muted" />
                  <span className="text"><span className="t-bl">{m.title}</span><span className="t-bs c-muted">{m.line}</span></span>
                  {draft.method === m.m && <Icon name="checkCircle" className="c-primary" />}
                </button>
              ))}
            </div>
            {draft.method === 'cooldown' && (
              <div className="row gap-8 wrap">{[1, 2, 3, 5, 10, 15, 30].map((n) => <button key={n} type="button" className={cx('chip state', (draft.cooldownMinutes ?? 15) === n && 'sel')} onClick={() => setDraft({ ...draft, cooldownMinutes: n })}>{n} min</button>)}</div>
            )}
            {draft.method === 'pin' && <Field label="New PIN (4–8 digits)" type="password" inputMode="numeric" value={pin} onChange={(v) => setPin(v.replace(/\D/g, '').slice(0, 8))} style={{ ['--label-bg' as string]: 'var(--surface-low)', maxWidth: 280 }} />}
            {draft.method === 'typing' && (
              <div className="row gap-8 wrap">{[15, 30, 50, 100].map((n) => <button key={n} type="button" className={cx('chip state', (draft.typingWords ?? 30) === n && 'sel')} onClick={() => setDraft({ ...draft, typingWords: n })}>{n} words</button>)}</div>
            )}
            {draft.method === 'timer' && (
              <label className="col gap-4 t-bs c-muted">Locked until (can't end early)<input className="time-input" type="datetime-local" onChange={(e) => setDraft({ ...draft, lockedUntil: new Date(e.target.value).getTime() })} /></label>
            )}
            {draft.method === 'window' && (
              <div className="row gap-12 wrap">
                <label className="col gap-4 t-bs c-muted">Editable from<input className="time-input" type="time" defaultValue="20:00" onChange={(e) => { const [h, m] = e.target.value.split(':').map(Number); setDraft({ ...draft, windowFrom: h * 60 + m }) }} /></label>
                <label className="col gap-4 t-bs c-muted">Until<input className="time-input" type="time" defaultValue="20:30" onChange={(e) => { const [h, m] = e.target.value.split(':').map(Number); setDraft({ ...draft, windowTo: h * 60 + m }) }} /></label>
              </div>
            )}
            <div className="row gap-8"><span className="spacer" /><Btn kind="text" onClick={() => setEditing(false)}>Cancel</Btn><Btn onClick={save}>Save</Btn></div>
          </div>
        )}
      </div>
    </>
  )
}

const REPO = 'https://github.com/igobyharshy/GateKeeper/releases'
const DOWNLOADS: { key: string; icon: IconName; title: string; body: string; href: string; cta: string }[] = [
  { key: 'android', icon: 'phone', title: 'Android', body: 'Blocks apps, keywords and sections, and sends your app time.', href: `${REPO}/download/latest/Gatekeeper.apk`, cta: 'Download APK' },
  { key: 'windows', icon: 'pc', title: 'Windows', body: 'Tracks apps and windows, even offline, and opens this dashboard.', href: `${REPO}/download/desktop-latest/Gatekeeper-Setup.exe`, cta: 'Download for Windows' },
  { key: 'chrome', icon: 'web', title: 'Chrome, Edge, Brave, Vivaldi', body: 'Site time and block sets. Unzip, then “Load unpacked” in the extensions page with Developer mode on.', href: `${REPO}/download/extension-latest/gatekeeper-chrome.zip`, cta: 'Download extension' },
  { key: 'firefox', icon: 'web', title: 'Firefox', body: 'The same extension for Firefox.', href: `${REPO}/download/extension-latest/gatekeeper-firefox.xpi`, cta: 'Download for Firefox' },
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
  return (
    <>
      <div className="set-card">
        <h3 className="t-tm">Your devices</h3>
        <span className="t-bs c-muted">Each one keeps working offline and syncs when it's back online.</span>
        {devices.length === 0 && <span className="t-bm c-muted">Nothing connected yet.</span>}
        {devices.map((d) => (
          <div key={d.id} className="set-row">
            <span className="lead-icon"><Icon name={deviceIcon(d.kind)} /></span>
            <div className="text"><span className="t-bl">{d.name}</span><span className="t-bs c-muted">{d.platform ?? d.kind} · {d.app_version ?? ''} · {ago(d.last_seen_at)}</span></div>
            <IBtn icon="edit" label="Rename or remove" onClick={() => { setEdit(d); setName(d.name) }} />
          </div>
        ))}
      </div>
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
          <Btn kind="error-text" icon="trash" onClick={async () => { await supabase.from('devices').delete().eq('id', edit.id); setEdit(null); await reload(); toast('Device removed with its history') }}>Remove</Btn>
          <Btn kind="text" onClick={() => setEdit(null)}>Cancel</Btn>
          <Btn onClick={async () => { await supabase.from('devices').update({ name: name.trim() || edit.name }).eq('id', edit.id); setEdit(null); await reload() }}>Save</Btn>
        </>}>
          <Field label="Name" value={name} onChange={setName} style={{ ['--label-bg' as string]: 'var(--surface-high)' }} />
          <span className="t-bs c-muted">Removing a device deletes its history from your account.</span>
        </Dialog>
      )}
    </>
  )
}

function Account() {
  const { session } = useStore()
  return (
    <div className="set-card">
      <h3 className="t-tm">Account</h3>
      <div className="set-row">
        <span className="lead-icon"><Icon name="person" /></span>
        <div className="text"><span className="t-bl">{session?.user.email}</span><span className="t-bs c-muted">Signed in on this device</span></div>
        <Btn kind="outlined" icon="logout" onClick={() => supabase.auth.signOut()}>Sign out</Btn>
      </div>
    </div>
  )
}
