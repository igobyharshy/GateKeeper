// Settings on a computer: every setting on one page that scrolls, as form rows. The list on the left jumps
// to a section and shows which one you're in; /settings/<section> opens the page there. Saves as you change.
// Phones have a list of sections, each its own page (pages/SettingsPhone.tsx).
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { BackgroundWhen, Device, NotifyMode, ThemeMode, AppStyle } from '../../../shared/model'
import { ACCENTS } from '../accents'
import { AppChooser, useBackgroundApps } from '../activity/apps'
import { FormRow, SwitchLine } from '../blocking/DeskForm'
import { PauseScreen } from '../blocking/PauseScreen'
import { PAUSE_OFF_LINE, PAUSE_TITLE, pauseLine, usePauseLocked, usePauseSetting } from '../blocking/prefs'
import { DOWNLOADS, syncedLine, useSettingsGroups, useSettingsSaver } from '../pages/SettingsPhone'
import { inPhoneApp, openPhone, usePhoneInfo } from '../phone'
import { deviceIcon, machinesOf, shortDevice } from '../report/parts'
import { useStore } from '../store'
import { useLock } from '../strict'
import { lockProps } from '../strictLock'
import { host, supabase } from '../supabase'
import { useIsDark } from '../theme'
import { AppMark } from '../ui/AppMark'
import { Icon, type IconName } from '../ui/Icon'
import { TimeField } from '../ui/TimeField'
import { Btn, Confirm, IBtn, PageBody, Seg, Select, Skeleton, cx, radioKeys, rememberCount } from '../ui/kit'
import { ThisComputerDesk } from './ThisComputer'
import { FloatTimerDesk } from './FloatTimerDesk'
import { AutoField, SaveError } from './parts'
import { useUpdate, versionAction, versionLine } from '../update'

/** How far under the top of the pane a section counts as the one you're reading. */
const READING_LINE = 96

export function SettingsDesktop({ section }: { section: string }) {
  const groups = useSettingsGroups(true)
  const pane = useRef<HTMLDivElement>(null)
  const [here, setHere] = useState(section)
  // Picked from the list: it stays marked, even when the last sections can't scroll to the top, until you scroll yourself.
  const picked = useRef(true)
  const content: Record<string, ReactNode> = {
    phone: <ThisPhone />, computer: <ThisComputerDesk />, general: <YourDay />, tracking: <Tracking />, blocking: <Blocking />, timer: <FloatTimerDesk />,
    devices: <Devices />, notifications: <Notifications />, appearance: <Appearance />, account: <Account />,
  }
  const sections = groups.flatMap((g) => g.rows).filter((r) => content[r.id])
  const first = useRef(true)
  const goTo = (id: string, smooth: boolean) => {
    const el = pane.current?.querySelector(`#set-${id}`)
    picked.current = true
    setHere(id)
    el?.scrollIntoView({ block: 'start', behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' })
  }
  useLayoutEffect(() => { goTo(section, !first.current); first.current = false }, [section]) // eslint-disable-line react-hooks/exhaustive-deps
  // Your devices arrive and the sections above grow: the one you opened stays where it is until you scroll yourself.
  const now = useRef(here)
  now.current = here
  useEffect(() => {
    const body = pane.current?.firstElementChild
    if (!body) return
    const seen = new ResizeObserver(() => { if (picked.current) goTo(now.current, false) })
    seen.observe(body)
    return () => seen.disconnect()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const read = () => {
    const box = pane.current
    if (!box || picked.current) return
    const top = box.getBoundingClientRect().top + READING_LINE
    const all = [...box.querySelectorAll<HTMLElement>('.set-sec')]
    const end = box.scrollTop + box.clientHeight >= box.scrollHeight - 2
    const at = end ? all[all.length - 1] : all.filter((x) => x.getBoundingClientRect().top <= top).pop() ?? all[0]
    if (at) setHere(at.id.slice(4))
  }
  const byHand = () => { picked.current = false }
  return (
    <>
      <div className="page-head v2"><div className="title"><h1 className="t-hl">Settings</h1></div></div>
      <PageBody split className="set-desk">
        <nav className="split-list pnav set-pnav" aria-label="Settings sections">
          {groups.map((g, i) => (
            <Fragment key={g.title ?? i}>
              {g.title && <span className="pnav-label">{g.title}</span>}
              {g.rows.map((r) => (
                <Link key={r.id} to={r.id === 'categories' ? '/categories' : `/settings/${r.id}`} className={cx('pnav-row state', here === r.id && 'on')} aria-current={here === r.id ? 'true' : undefined}
                  onClick={() => { if (section === r.id) goTo(r.id, true) }}>
                  <Icon name={r.icon} />
                  <span className="text"><span>{r.label}</span></span>
                  {r.alert && <Icon name="warn" className="c-error" />}
                  {/* The one section that is a page of its own. */}
                  {r.id === 'categories' && <Icon name="chevRight" className="c-muted" />}
                </Link>
              ))}
            </Fragment>
          ))}
        </nav>
        <section className="split-detail">
          <div className="pane-body" ref={pane} onScroll={read} onWheel={byHand} onTouchMove={byHand} onKeyDown={byHand} onPointerDown={byHand}>
            <div className="pane-in set-body">
              {sections.map((r) => (
                <section key={r.id} id={`set-${r.id}`} className="set-sec" aria-labelledby={`seth-${r.id}`}>
                  <h2 id={`seth-${r.id}`}>{r.label}</h2>
                  {content[r.id]}
                </section>
              ))}
            </div>
          </div>
        </section>
      </PageBody>
    </>
  )
}

/** A tablet in the phone app: what only this device has. Each opens the app's own screen for it. */
function ThisPhone() {
  const info = usePhoneInfo()
  const update = useUpdate()
  const act = versionAction(update)
  const left = info?.permissionsLeft ?? 0
  const row = (label: string, value: string, path?: string) => (
    <FormRow label={label}>
      <div className="fm-line"><span>{value}</span>{path && <Btn kind="outlined" className="xs" onClick={() => openPhone(path)}>Open</Btn>}</div>
    </FormRow>
  )
  if (!inPhoneApp()) return null
  return (
    <div className="fm">
      {row('Permissions', left ? `${left} left` : 'All set', '/phone/setup')}
      {row('Block screen', `Closes after ${info?.blockSeconds ?? 10} s`, '/phone/block-screen')}
      {row('Browsers', `${info?.browsers ?? 8} supported`, '/phone/browsers')}
      <FormRow label="Version">
        <div className="fm-line"><span aria-live="polite">{versionLine(update, info?.version)}</span>{act && <Btn kind={act.primary ? 'filled' : 'outlined'} className="xs" disabled={act.disabled} onClick={act.run}>{act.label}</Btn>}</div>
      </FormRow>
    </div>
  )
}

function YourDay() {
  const { settings } = useStore()
  const { save, state } = useSettingsSaver()
  return (
    <div className="fm">
      <SaveError {...state} />
      <FormRow label="Day starts at">
        <div className="fm-line">
          <TimeField label="Day starts at" value={settings?.day_start_minute ?? 0} onChange={(m) => void save({ day_start_minute: m })} />
          <span className="c-muted">Late nights count toward the day before</span>
        </div>
      </FormRow>
    </div>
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
  const line = (key: 'calls' | 'media' | 'inApps' | 'privateTabs', label: string, about: string, on: boolean) => (
    <SwitchLine on={on} label={label} line={about} onChange={(v) => void save({ tracking: { ...t, [key]: v } })} />
  )
  return (
    <div className="fm">
      <SaveError {...state} />
      <FormRow label="On phones" className="tight">
        {line('calls', 'Calls', 'Phone and app calls, also with the screen off', t.calls !== false)}
        {line('media', 'Playing in the background', 'Music and video while you’re in another app', t.media !== false)}
        {line('inApps', 'Inside apps', 'Each Reel, Short, video and post. Never messages.', t.inApps !== false)}
      </FormRow>
      <FormRow label="In browsers">
        {line('privateTabs', 'Private tabs', 'Count incognito and private tabs too', !!t.privateTabs)}
      </FormRow>
      {devices.some((d) => d.kind === 'windows') && (
        <FormRow label="On computers" hint="Apps that count even when they aren’t in front" className="tight">
          {list.map((b) => (
            <div key={b.app} className="bg-app">
              <AppMark label={b.name} app={b.app} size={20} />
              <span className="ellipsis">{b.name}</span>
              <span className="mini-seg" role="radiogroup" aria-label={`When ${b.name} counts`} onKeyDown={radioKeys}>
                {(['visible', 'running'] as const).map((w) => (
                  <button key={w} type="button" role="radio" aria-checked={b.when === w} tabIndex={b.when === w ? 0 : -1} className={cx('state', b.when === w && 'on')} data-tip={WHEN_TIP[w]} onClick={() => setWhen(b.app, w)}>
                    {w === 'visible' ? 'Visible' : 'Running'}
                  </button>
                ))}
              </span>
              <IBtn icon="close" label={`Stop counting ${b.name}`} onClick={() => {
                const before = list
                void saveList(list.filter((x) => x.app !== b.app))
                toast(`${b.name} stopped counting in the background`, { action: { label: 'Undo', run: () => void saveList(before) } })
              }} />
            </div>
          ))}
          {/* A computer opens the app list right here, under the apps, not in a pop-up. */}
          {adding ? (
            <div className="col gap-8 bg-add">
              <AppChooser height={260} exclude={new Set(list.map((b) => b.app))}
                lead={<IBtn icon="close" label="Stop adding" onClick={() => setAdding(false)} />}
                onPick={(a) => void saveList([...list, { app: a.app, name: a.name, when: 'visible' }])} />
            </div>
          ) : <Btn kind="outlined" icon="add" onClick={() => setAdding(true)}>Add a PC app</Btn>}
        </FormRow>
      )}
    </div>
  )
}

/** How blocking behaves (what's blocked stays on Blocking). */
function Blocking() {
  const { settings } = useStore()
  const { save, state } = useSettingsSaver()
  const pause = usePauseSetting()
  const locked = usePauseLocked()
  const [waiting, setWaiting] = useState(false)
  const setPause = (on: boolean) => void save({ protection: { ...(settings?.protection ?? { method: 'none' as const }), pause: on } })
  return (
    <div className="fm">
      <SaveError {...state} />
      <FormRow label="Before changes">
        <SwitchLine on={pause.on} label={PAUSE_TITLE} line={pauseLine(pause.on, locked)} disabled={locked} onChange={(on) => (on ? setPause(true) : setWaiting(true))} />
        {waiting && <PauseScreen title={PAUSE_TITLE} line={PAUSE_OFF_LINE} onCancel={() => setWaiting(false)} onContinue={() => { setWaiting(false); setPause(false) }} />}
      </FormRow>
    </div>
  )
}

const isBrowser = (d: Device) => d.kind === 'chrome' || d.kind === 'firefox' || d.kind === 'edge'
const KIND: Partial<Record<Device['kind'], string>> = { chrome: 'Browser', firefox: 'Browser', edge: 'Browser', windows: 'Windows', android: 'Android' }

/** Your devices in columns; a click opens one in place (name, Runs on, Remove). The downloads are the next row. */
function Devices() {
  const { devices, reload, toast, loaded } = useStore()
  const { locked } = useLock()
  const [open, setOpen] = useState<string | null>(null)
  const [asking, setAsking] = useState<{ id: string; title: string } | null>(null)
  const [failed, setFailed] = useState<{ msg: string; retry: () => void } | null>(null)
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
    <div className="fm">
      <SaveError error={failed?.msg ?? null} onRetry={failed?.retry} />
      <FormRow label="Your devices">
        {!loaded ? <Skeleton variant="list" remember="devices" /> : list.length === 0 ? <span className="c-muted">None yet. Add one below.</span> : (
          <div className="devs">
            {list.map((d) => {
              const on = open === d.id
              const parent = devices.find((x) => x.id === d.parent_id)
              const name = parent ? shortDevice(d) : d.name
              const title = parent ? `${name} on ${shortDevice(parent)}` : name
              const sync = syncedLine(d.last_seen_at)
              return (
                <div key={d.id} className={cx('dev', parent && 'sub', on && 'open')}>
                  <button type="button" className="dev-row state" aria-expanded={on} aria-label={`${title}, ${sync.line}`} onClick={() => setOpen(on ? null : d.id)}>
                    <span className="dev-name"><Icon name={deviceIcon(d.kind)} /><span className="ellipsis">{name}</span></span>
                    <span className="dev-kind ellipsis">{[KIND[d.kind] ?? d.platform ?? d.kind, d.app_version].filter(Boolean).join(' ')}</span>
                    <span className={cx('dev-sync', sync.stale && 'c-error')}>{sync.line}</span>
                    <Icon name={on ? 'chevUp' : 'chevDown'} />
                  </button>
                  {on && (
                    <div className="dev-edit">
                      <span>Name</span>
                      <AutoField bare label="Name" value={d.name} allowEmpty={false} onCommit={(v) => void update(d.id, { name: v })} />
                      {isBrowser(d) && computers.length > 0 && (
                        <>
                          <span>Runs on</span>
                          <div className="fm-line">
                            <Select ariaLabel="Runs on" value={d.parent_id ?? ''} onChange={(v) => void update(d.id, { parent_id: v || null, link_manual: true, ...(v ? {} : { browser: null, browser_name: null }) })}
                              options={[{ value: '', label: 'No computer with Gatekeeper' }, ...computers.map((c) => ({ value: c.id, label: c.name }))]} />
                            <span className="c-muted">So its time isn’t counted twice</span>
                          </div>
                        </>
                      )}
                      <Btn kind="outlined" icon={locked ? 'lock' : 'trash'} className="danger" disabled={locked} {...lockProps(locked)} onClick={() => setAsking({ id: d.id, title })}>Remove device</Btn>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </FormRow>
      <FormRow label="Add a device">
        <div className="downloads">
          {DOWNLOADS.map((d) => (
            <Fragment key={d.key}>
              <Icon name={d.icon} />
              <span>{d.title}</span>
              <a className="btn outlined xs state" href={d.href} download aria-label={`Download for ${d.title}`}>Download</a>
              <span className="c-muted">{d.line}</span>
            </Fragment>
          ))}
        </div>
      </FormRow>
      {asking && (
        <Confirm danger title={`Remove ${asking.title}?`} body="Its history is deleted from your account. This can’t be undone." confirm="Remove"
          onConfirm={() => { const id = asking.id; setAsking(null); void remove(id) }} onClose={() => setAsking(null)} />
      )}
    </div>
  )
}

const NOTIFY: { value: NotifyMode; label: string }[] = [{ value: 'off', label: 'Off' }, { value: 'app', label: 'In the app' }, { value: 'phone', label: 'Notification' }]

/** How you hear about partners: the phone's choices and words. */
function Notifications() {
  const { settings } = useStore()
  const { save, state } = useSettingsSaver()
  const n = settings?.notify ?? {}
  const line = (label: string, about: string, value: NotifyMode, items: typeof NOTIFY, key: 'partnerBlocked' | 'partnerAsks') => (
    <div className="ask-line">
      <span>{label}<span className="c-muted">{about}</span></span>
      <Seg label={label} items={items} value={value} onChange={(v) => void save({ notify: { ...n, [key]: v } })} />
    </div>
  )
  return (
    <div className="fm">
      <SaveError {...state} />
      <FormRow label="From partners">
        {line('A partner hits a block', 'What they tried and when', n.partnerBlocked ?? 'phone', NOTIFY, 'partnerBlocked')}
        {line('A partner asks you to unlock Strict Mode', 'They’re waiting for your answer', n.partnerAsks === 'app' ? 'app' : 'phone', NOTIFY.slice(1), 'partnerAsks')}
      </FormRow>
    </div>
  )
}

const STYLES: { value: AppStyle; label: string }[] = [{ value: 'default', label: 'Standard' }, { value: 'playful', label: 'Playful' }]
const THEMES: { value: ThemeMode; label: string; icon: IconName }[] = [
  { value: 'light', label: 'Light', icon: 'light' }, { value: 'dark', label: 'Dark', icon: 'dark' }, { value: 'system', label: 'System', icon: 'autoTheme' },
]

function Appearance() {
  const { appearance } = useStore()
  const dark = useIsDark()
  const { save, state } = useSettingsSaver()
  const set = (p: Partial<typeof appearance>) => void save({ appearance: { ...appearance, ...p } })
  const accent = appearance.accent || 'purple'
  return (
    <div className="fm">
      <SaveError {...state} />
      <FormRow label="Style" hint="Playful: colour tiles, big numbers and soft shapes"><Seg label="Style" items={STYLES} value={appearance.style ?? 'default'} onChange={(style) => set({ style })} /></FormRow>
      <FormRow label="Theme"><Seg label="Theme" items={THEMES} value={appearance.theme} onChange={(theme) => set({ theme })} /></FormRow>
      <FormRow label="Colour">
        <div className="accents" role="radiogroup" aria-label="Colour" onKeyDown={radioKeys}>
          {ACCENTS.map((a) => (
            <button key={a.id} type="button" role="radio" aria-checked={accent === a.id} tabIndex={accent === a.id ? 0 : -1} aria-label={a.label} data-tip={a.label} className={cx(accent === a.id && 'on')}
              style={{ '--c': (dark ? a.dark : a.light)[0] } as React.CSSProperties} onClick={() => set({ accent: a.id })} />
          ))}
        </div>
      </FormRow>
    </div>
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
    <div className="fm">
      <SaveError {...state} />
      <FormRow label="Your name">
        <div className="fm-line">
          <AutoField bare label="Your name" value={settings?.display_name ?? ''} placeholder="Name" onCommit={(name) => void save({ display_name: name || null })} />
          <span className="c-muted">Partners see this name</span>
        </div>
      </FormRow>
      <FormRow label="Signed in as">
        <div className="fm-line">
          <span>{session?.user.email}</span>
          <Btn kind="outlined" icon={locked ? 'lock' : 'logout'} disabled={locked} {...lockProps(locked)} onClick={() => setAsking(true)}>Sign out</Btn>
          {locked && <span className="c-muted">Strict Mode is on. Unlock it to sign out.</span>}
        </div>
      </FormRow>
      {asking && (
        <Confirm title={pc ? 'Sign out on this computer?' : 'Sign out in this browser?'} body={pc ? 'Time on this computer stops syncing until you sign in again.' : 'You can sign in again any time.'} confirm="Sign out"
          onConfirm={() => { setAsking(false); void supabase.auth.signOut() }} onClose={() => setAsking(false)} />
      )}
    </div>
  )
}
