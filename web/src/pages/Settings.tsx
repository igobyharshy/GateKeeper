import { Fragment, useEffect, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { useStore } from '../store'
import { host, supabase } from '../supabase'
import { ACCENTS } from '../accents'
import { inPhoneApp, openPhone, usePhoneInfo } from '../phone'
import { useIsDark } from '../theme'
import { STRICT_PATH, useLock } from '../strict'
import { lockProps } from '../strictLock'
import type { BackgroundWhen, Device, NotifyMode, ThemeMode } from '../../../shared/model'
import { AppPicker, useBackgroundApps } from '../activity/apps'
import { AppMark } from '../ui/AppMark'
import { Icon, type IconName } from '../ui/Icon'
import { Btn, Confirm, IBtn, PageBody, Seg, Select, Skeleton, Switch, cx, rememberCount, useNarrow } from '../ui/kit'
import { deviceIcon, machinesOf, shortDevice } from '../report/parts'
import { DOWNLOADS as PHONE_DOWNLOADS, PHONE_PAGES, syncedLine, useSettingsGroups, useSettingsSaver } from './SettingsPhone'
import { AutoField, Note, SaveError } from '../settings/parts'
import { PauseScreen } from '../blocking/PauseScreen'
import { ThisComputer, hasComputerSettings } from '../settings/ThisComputer'
import { PAUSE_OFF_LINE, PAUSE_TITLE, pauseLine, usePauseLocked, usePauseSetting } from '../blocking/prefs'

const SECTIONS: { id: string; label: string; icon: IconName }[] = [
  ...(inPhoneApp() ? [{ id: 'phone', label: 'This phone', icon: 'phone' as IconName }] : []),
  ...(hasComputerSettings() ? [{ id: 'computer', label: 'This computer', icon: 'pc' as IconName }] : []),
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
  const raw = param ?? (phone ? '' : inPhoneApp() ? 'phone' : 'general')
  // Strict Mode moved to Blocking (the phone app and old links still open /settings/strict).
  if (raw === 'protection' || raw === 'strict') return <Navigate to={STRICT_PATH + location.search} replace />
  if (raw === 'categories') return <Navigate to="/categories" replace />
  const section = raw
  const content = (
    <>
      {section === 'phone' && <ThisPhone />}
      {section === 'computer' && <ThisComputer />}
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
    // 'timer' and 'counts' are pages under This phone (Floating timer; Reels and posts), not sections of their own.
    const Page = PHONE_PAGES[SECTIONS.some((x) => x.id === section) || section === 'timer' || section === 'counts' ? section : '']
    return <Page />
  }
  return <SettingsDesktop section={section} content={content} />
}

/** A computer: the phone's groups and lines as the section list, the section beside it. */
function SettingsDesktop({ section, content }: { section: string; content: React.ReactNode }) {
  const groups = useSettingsGroups()
  const { loaded } = useStore()
  return (
    <div className="set-page" style={{ display: "contents" }}>
      <div className="page-head v2"><div className="title"><h1 className="t-hl">Settings</h1></div></div>
      <PageBody split className="set-desk">
        <nav className="split-list pnav set-pnav" aria-label="Settings sections">
          {groups.map((g, i) => (
            <Fragment key={g.title ?? i}>
              {g.title && <span className="pnav-label">{g.title}</span>}
              {g.rows.map((r) => (
                <Link key={r.id} to={r.id === 'categories' ? '/categories' : `/settings/${r.id}`} className={cx('pnav-row state', section === r.id && 'on')} aria-current={section === r.id ? 'page' : undefined}>
                  <Icon name={r.icon} />
                  <span className="text"><span className="t-bl">{r.label}</span><span className={cx('t-bs ellipsis', r.alert ? 'c-error' : 'c-muted')}>{loaded ? r.sub : '\u00A0'}</span></span>
                </Link>
              ))}
            </Fragment>
          ))}
        </nav>
        <section className="split-detail"><div className="pane-body"><div className="pane-in set-body">{content}</div></div></section>
      </PageBody>
    </div>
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

/** Your day: when the day starts (the PC's own time field). */
function General() {
  const { settings } = useStore()
  const { save, state } = useSettingsSaver()
  const dsm = settings?.day_start_minute ?? 0
  return (
    <>
      <SaveError {...state} />
      <div className="set-card">
        <h3 className="t-tm">Your day</h3>
        <div className="set-row">
          <div className="text"><span className="t-bl">Day starts at</span><span className="t-bs c-muted">Late nights count toward the day before</span></div>
          <input className="time-input" type="time" aria-label="Day starts at" value={`${String(Math.floor(dsm / 60)).padStart(2, '0')}:${String(dsm % 60).padStart(2, '0')}`}
            onChange={(e) => { const [h, m] = e.target.value.split(':').map(Number); void save({ day_start_minute: (h || 0) * 60 + (m || 0) }) }} />
        </div>
      </div>
    </>
  )
}

function AppearanceSection() {
  const { appearance } = useStore()
  const dark = useIsDark()
  const { save, state } = useSettingsSaver()
  const set = (p: Partial<typeof appearance>) => void save({ appearance: { ...appearance, ...p } })
  const modes: { v: ThemeMode; label: string; icon: IconName }[] = [
    { v: 'light', label: 'Light', icon: 'light' }, { v: 'dark', label: 'Dark', icon: 'dark' }, { v: 'system', label: 'System', icon: 'autoTheme' },
  ]
  return (
    <>
    <SaveError {...state} />
    <div className="set-card" style={{ gap: 16 }}>
      <h3 className="t-tm">Theme</h3>
      <div className="theme-seg-big" role="radiogroup" aria-label="Theme">
        {modes.map((m) => <button key={m.v} type="button" role="radio" aria-checked={appearance.theme === m.v} className={cx('state', appearance.theme === m.v && 'on')} onClick={() => set({ theme: m.v })}><Icon name={m.icon} />{m.label}</button>)}
      </div>
      <h3 className="t-tm">Colour</h3>
      <div className="accent-grid big" role="radiogroup" aria-label="Colour">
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
    </>
  )
}

/** Your devices: a click opens one in place (name, Runs on, Remove device); the downloads below. */
function Devices() {
  const { devices, reload, toast, loaded } = useStore()
  const { locked } = useLock()
  const [open, setOpen] = useState<string | null>(null)
  const [asking, setAsking] = useState<{ id: string; title: string } | null>(null)
  const [failed, setFailed] = useState<{ msg: string; retry: () => void } | null>(null)
  const isBrowser = (d: Device) => d.kind === 'chrome' || d.kind === 'firefox' || d.kind === 'edge'
  const computers = devices.filter((d) => d.kind === 'windows')
  const update = async (id: string, patch: Partial<Device>) => {
    const r = await supabase.from('devices').update(patch).eq('id', id)
    setFailed(r.error ? { msg: r.error.message, retry: () => void update(id, patch) } : null)
    await reload()
  }
  const remove = async (id: string) => {
    const r = await supabase.from('devices').delete().eq('id', id)
    if (r.error) { toast(r.error.message); return }
    setOpen(null)
    await reload()
    toast('Device removed with its history')
  }
  const list = machinesOf(devices).flatMap(({ machine, browsers }) => [machine, ...browsers])
  useEffect(() => { if (loaded && list.length) rememberCount('devices', list.length) }, [loaded, list.length])
  return (
    <>
      <SaveError error={failed?.msg ?? null} onRetry={failed?.retry} />
      <div className="set-card">
        <h3 className="t-tm">Your devices</h3>
        {!loaded ? <Skeleton variant="list" remember="devices" />
          : list.length === 0 ? <span className="set-empty"><span className="t-bl">No devices yet</span><span className="t-bm c-muted">Add one below.</span></span>
            : list.map((d) => {
              const sub = !!d.parent_id && devices.some((x) => x.id === d.parent_id)
              const title = sub ? `${shortDevice(d)} on ${shortDevice(devices.find((x) => x.id === d.parent_id))}` : d.name
              const sync = syncedLine(d.last_seen_at)
              const detail = isBrowser(d) ? `Browser${d.app_version ? ` · ${d.app_version}` : ''}` : `${d.platform ?? d.kind}${d.app_version ? ` · ${d.app_version}` : ''}`
              const on = open === d.id
              return (
                <div key={d.id} className={cx('set-dev', sub && 'sub', on && 'open')}>
                  <button type="button" className="set-row set-dev-row state" aria-expanded={on} onClick={() => setOpen(on ? null : d.id)}>
                    <span className="lead-icon"><Icon name={deviceIcon(d.kind)} /></span>
                    <span className="text"><span className="t-bl">{title}</span><span className={cx('t-bs', sync.stale ? 'c-error' : 'c-muted')}>{sync.line}</span></span>
                    <Icon name={on ? 'chevUp' : 'chevDown'} className="c-muted" />
                  </button>
                  {on && (
                    <div className="set-dev-edit">
                      <AutoField label="Name" value={d.name} allowEmpty={false} onCommit={(name) => void update(d.id, { name })} />
                      {isBrowser(d) && computers.length > 0 && (
                        <div className="col gap-4">
                          <Select label="Runs on" value={d.parent_id ?? ''} onChange={(v) => void update(d.id, { parent_id: v || null, link_manual: true, ...(v ? {} : { browser: null, browser_name: null }) })}
                            options={[{ value: '', label: 'No computer with Gatekeeper' }, ...computers.map((c) => ({ value: c.id, label: c.name }))]} />
                          <span className="field-help">So its time isn’t counted twice. Gatekeeper usually sets this itself.</span>
                        </div>
                      )}
                      <span className="t-bm c-muted">{[detail, sync.line].join(' · ')}</span>
                      {locked && <Note icon="lock">Strict Mode is on, so devices can’t be removed now.</Note>}
                      <Btn kind="error-text" icon="trash" className="set-dev-remove" disabled={locked} {...lockProps(locked)} onClick={() => setAsking({ id: d.id, title })}>Remove device</Btn>
                    </div>
                  )}
                </div>
              )
            })}
      </div>
      <h3 className="sec-label">Add a device</h3>
      <div className="grid two">
        {PHONE_DOWNLOADS.map((d) => (
          <a key={d.key} className="card pad dl-card state" href={d.href} download>
            <div className="row gap-12"><span className="lead-icon"><Icon name={d.icon} /></span><span className="t-tm">{d.title}</span><Icon name="download" className="c-muted dl-icon" /></div>
            <span className="t-bm c-muted">{d.line}</span>
          </a>
        ))}
      </div>
      {asking && (
        <Confirm danger title={`Remove ${asking.title}?`} body="Its history is deleted from your account. This can’t be undone." confirm="Remove"
          onConfirm={() => { const id = asking.id; setAsking(null); void remove(id) }} onClose={() => setAsking(null)} />
      )}
    </>
  )
}

const NOTIFY: { value: NotifyMode; label: string }[] = [{ value: 'off', label: 'Off' }, { value: 'app', label: 'In the app' }, { value: 'phone', label: 'Notification' }]

/** How you hear about partners: the phone's choices and words. */
function Notifications() {
  const { settings } = useStore()
  const { save, state } = useSettingsSaver()
  const n = settings?.notify ?? {}
  return (
    <>
      <SaveError {...state} />
      <div className="set-card">
        <h3 className="t-tm">From partners</h3>
        <div className="notify-row">
          <span className="text"><span className="t-bl">A partner hits a block</span><span className="t-bs c-muted">What they tried and when</span></span>
          <Seg items={NOTIFY} value={n.partnerBlocked ?? 'phone'} onChange={(v) => void save({ notify: { ...n, partnerBlocked: v } })} />
        </div>
        <div className="notify-row">
          <span className="text"><span className="t-bl">A partner asks you to unlock Strict Mode</span><span className="t-bs c-muted">They’re waiting for your answer</span></span>
          <Seg items={NOTIFY.slice(1)} value={n.partnerAsks === 'app' ? 'app' : 'phone'} onChange={(v) => void save({ notify: { ...n, partnerAsks: v } })} />
        </div>
      </div>
    </>
  )
}

/** How blocking behaves (what's blocked stays on Blocking). Same setting as the phone's page. */
function BlockingSection() {
  const { settings } = useStore()
  const { save, state } = useSettingsSaver()
  const pause = usePauseSetting()
  const locked = usePauseLocked()
  const [waiting, setWaiting] = useState(false)
  const protection = settings?.protection ?? { method: 'none' as const }
  const setPause = (on: boolean) => void save({ protection: { ...protection, pause: on } })
  return (
    <>
      <SaveError {...state} />
      <div className="set-card">
        <h3 className="t-tm">Before changes</h3>
        <div className="rows flat">
          <label className={cx('r scope-r', locked && 'off')}>
            <Icon name="hourglass" className="c-muted" />
            <span className="text"><span className="t-bl">{PAUSE_TITLE}</span><span className="t-bs c-muted">{pauseLine(pause.on, locked)}</span></span>
            <Switch on={pause.on} label={PAUSE_TITLE} disabled={locked} onChange={(on) => (on ? setPause(true) : setWaiting(true))} />
          </label>
        </div>
        {waiting && <PauseScreen title={PAUSE_TITLE} line={PAUSE_OFF_LINE} onCancel={() => setWaiting(false)} onContinue={() => { setWaiting(false); setPause(false) }} />}
      </div>
    </>
  )
}

const WHEN_TIP: Record<BackgroundWhen, string> = { visible: 'Open and not minimized, on any screen', running: 'Also minimized or in the tray' }

/** What counts beyond the app in front, by where it happens: phones, browsers, computers. */
function Tracking() {
  const { settings, devices, toast } = useStore()
  const { save, state } = useSettingsSaver()
  const [list, saveList] = useBackgroundApps()
  const [adding, setAdding] = useState(false)
  const setWhen = (app: string, when: BackgroundWhen) => void saveList(list.map((b) => (b.app === app ? { ...b, when } : b)))
  const t = settings?.tracking ?? {}
  const hasPc = devices.some((d) => d.kind === 'windows')
  const row = (key: 'calls' | 'media' | 'inApps' | 'privateTabs', icon: IconName, title: string, sub: string, on: boolean) => (
    <label className="r scope-r">
      <Icon name={icon} className="c-muted" />
      <span className="text"><span className="t-bl">{title}</span><span className="t-bs c-muted">{sub}</span></span>
      <Switch on={on} label={title} onChange={(v) => void save({ tracking: { ...t, [key]: v } })} />
    </label>
  )
  return (
    <>
      <SaveError {...state} />
      <div className="set-card">
        <h3 className="t-tm">On phones</h3>
        <div className="rows flat">
          {row('calls', 'call', 'Calls', 'Phone and app calls, also with the screen off', t.calls !== false)}
          {row('media', 'play', 'Playing in the background', 'Music and video while you’re in another app', t.media !== false)}
          {row('inApps', 'apps', 'Inside apps', 'Each reel, Short, video and post. Never messages.', t.inApps !== false)}
        </div>
      </div>
      <div className="set-card">
        <h3 className="t-tm">In browsers</h3>
        <div className="rows flat">
          {row('privateTabs', 'visibilityOff', 'Private tabs', 'Count incognito and private tabs too', !!t.privateTabs)}
        </div>
      </div>
      {hasPc && <div className="set-card">
        <h3 className="t-tm">On computers</h3>
        {list.map((b) => (
          <div key={b.app} className="set-row">
            <AppMark label={b.name} app={b.app} size={32} />
            <div className="text"><span className="t-bl">{b.name}</span><span className="t-bs c-muted">{b.when === 'running' ? 'Counts while running, even minimized' : 'Counts while visible'}</span></div>
            <span className="mini-seg" role="radiogroup" aria-label={`When ${b.name} counts`}>
              <button type="button" role="radio" aria-checked={b.when === 'visible'} className={cx('state', b.when === 'visible' && 'on')} data-tip={WHEN_TIP.visible} onClick={() => setWhen(b.app, 'visible')}>Visible</button>
              <button type="button" role="radio" aria-checked={b.when === 'running'} className={cx('state', b.when === 'running' && 'on')} data-tip={WHEN_TIP.running} onClick={() => setWhen(b.app, 'running')}>Running</button>
            </span>
            <IBtn icon="close" label={`Stop counting ${b.name}`} onClick={() => {
              const before = list
              void saveList(list.filter((x) => x.app !== b.app))
              toast(`${b.name} stopped counting in the background`, { action: { label: 'Undo', run: () => void saveList(before) } })
            }} />
          </div>
        ))}
        <button type="button" className="set-row set-add state" onClick={() => setAdding(true)}>
          <span className="lead-icon"><Icon name="add" /></span>
          <span className="text"><span className="t-bl">Add a PC app</span><span className="t-bs c-muted">Count it even when it isn’t the window in front</span></span>
        </button>
        {adding && <AppPicker title="Add a PC app" exclude={new Set(list.map((b) => b.app))} onClose={() => setAdding(false)}
          onPick={(a) => { setAdding(false); void saveList([...list, { app: a.app, name: a.name, when: 'visible' }]) }} />}
      </div>}
    </>
  )
}

/** Your name, who's signed in, and signing out (asks first). */
function Account() {
  const { session, settings } = useStore()
  const { locked } = useLock()
  const { save, state } = useSettingsSaver()
  const [asking, setAsking] = useState(false)
  const pc = host() === 'windows'
  return (
    <>
      <SaveError {...state} />
      <div className="set-card set-account">
        <AutoField label="Your name" value={settings?.display_name ?? ''} placeholder="Name" help="Partners see this name" onCommit={(name) => void save({ display_name: name || null })} />
      </div>
      <div className="set-card">
        <h3 className="t-tm">Signed in as</h3>
        <div className="set-row">
          <span className="lead-icon"><Icon name="person" /></span>
          <div className="text">
            <span className="t-bl">{session?.user.email}</span>
            {locked && <span className="t-bs c-muted">Strict Mode is on. Unlock it to sign out.</span>}
          </div>
          <Btn kind="outlined" icon={locked ? 'lock' : 'logout'} disabled={locked} {...lockProps(locked)} onClick={() => setAsking(true)}>Sign out</Btn>
        </div>
      </div>
      {asking && (
        <Confirm title={pc ? 'Sign out on this computer?' : 'Sign out in this browser?'} body={pc ? 'Time on this computer stops syncing until you sign in again.' : 'You can sign in again any time.'} confirm="Sign out"
          onConfirm={() => { setAsking(false); void supabase.auth.signOut() }} onClose={() => setAsking(false)} />
      )}
    </>
  )
}
