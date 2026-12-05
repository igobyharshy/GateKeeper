// Blocking: what Gatekeeper blocks on the computer (browser profiles) and on the phone, edited from any device.
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useStore } from '../store'
import { openPath } from '../nav'
import { supabase } from '../supabase'
import { PhoneStrictCard, StrictBanner, StrictCard, useStrict } from '../strict'
import { summary } from './Blocking'
import { ImportButton, canTransfer, downloadProfiles } from '../components/ProfileTransfer'
import { AdultCard, DistractionCards } from './Distractions'
import type { BlockSet, Device } from '../../../shared/model'
import { describeRule } from '../../../shared/rules'
import {
  ALL_DAYS, CONDITION_TITLE, DEFAULT_TARGETS, PAUSED_FOREVER, PHONE_BROWSERS, PHONE_SOCIAL, SECTIONS,
  appLabel, conditionSummary, count, newPhoneProfile, pausedLine, profileContents, whenLine,
  type PhoneCondition, type PhoneItem, type PhoneProfile, type PhoneProfileRow,
} from '../../../shared/phone'
import { Icon, type IconName } from '../ui/Icon'
import { Btn, Chip, Dialog, Empty, Field, IBtn, Seg, Switch, Tabs, cx } from '../ui/kit'

const ITEM_ICON: Record<PhoneItem['type'], IconName> = { keywords: 'label', apps: 'apps', websites: 'globe', sections: 'video' }
const COND_ICON: Record<PhoneCondition['type'], IconName> = { time: 'schedule', usage_limit: 'hourglass', launch_count: 'touch', wifi: 'wifi' }

function phoneLocked(d?: Device) {
  return !!d?.meta?.strict?.locked
}

type Side = 'computer' | 'phone'

/**
 * Blocking: one flow on every device. On a computer the computer's blocking comes first and the
 * phone's is one tab away; the phone app does the same the other way round.
 */
export default function Blocking({ side }: { side: Side }) {
  const { devices, phoneProfiles, blockSets, blockSetsChanged, reloadPhoneProfiles, toast } = useStore()
  const { locked } = useStrict()
  const nav = useNavigate()
  const [pick, setPick] = useState(false)
  const phones = devices.filter((d) => d.kind === 'android')

  const toggleSet = async (b: BlockSet, on: boolean) => {
    const r = await supabase.from('block_sets').update({ enabled: on }).eq('id', b.id)
    if (r.error) { toast(locked ? 'Strict Mode is on. Unlock it to turn a profile off.' : r.error.message); return }
    await blockSetsChanged()
  }
  const togglePhone = async (row: PhoneProfileRow, on: boolean) => {
    const now = Date.now()
    const data = { ...row.data, pausedUntil: on ? null : PAUSED_FOREVER, updatedAt: now }
    const r = await supabase.from('phone_profiles').update({ data, updated_ms: now, updated_by: 'web' }).eq('device_id', row.device_id).eq('id', row.id)
    if (r.error) { toast(locked ? 'Strict Mode is on. Unlock it to turn a profile off.' : r.error.message); return }
    await reloadPhoneProfiles()
    toast(on ? 'Turned on. Reaches the phone next time Gatekeeper opens there.' : 'Paused. Reaches the phone next time Gatekeeper opens there.')
  }
  // The button adds to the side you're looking at; no "phone or browsers?" question.
  const add = () => {
    if (side === 'computer') nav('/blocking/browser/new')
    else if (phones.length === 1) nav(`/blocking/phone/${phones[0].id}/new`)
    else if (phones.length > 1) setPick(true)
  }

  return (
    <>
      <div className="page-head">
        <div className="title">
          <h1 className="t-hl">Blocking</h1>
          <span className="t-bm c-muted">
            {side === 'computer'
              ? 'What Gatekeeper blocks in your browsers. Changes reach this browser in seconds, the others within a minute.'
              : 'What Gatekeeper blocks on your phone. Changes reach it the next time Gatekeeper opens there.'}
          </span>
        </div>
        {side === 'computer' && canTransfer() && (
          <div className="actions">
            {blockSets.length > 0 && <Btn kind="text" icon="download" onClick={() => downloadProfiles(blockSets, 'All browser profiles')}>Export all</Btn>}
            <ImportButton />
          </div>
        )}
      </div>
      <Tabs<Side>
        value={side}
        onChange={(v) => nav(v === 'computer' ? '/blocking' : '/blocking/phone', { replace: true })}
        items={[
          { value: 'computer', label: <span className="row gap-6"><Icon name="pc" size={18} />Computer</span> },
          { value: 'phone', label: <span className="row gap-6"><Icon name="phone" size={18} />Phone</span> },
        ]}
      />
      {side === 'computer' ? <StrictCard /> : locked && (
        <div className="notice"><Icon name="lock" /><span className="t-bm">Your computers' Strict Mode is locked too, so phone profiles can't be paused or changed from this dashboard until you unlock it on the Computer tab. New ones are fine.</span></div>
      )}

      {side === 'computer' ? (
        <>
        {blockSets.length === 0 ? (
          <div className="card pad"><Empty icon="web" title="Nothing blocked in your browsers yet" body="Block a site, a YouTube channel, or a keyword on one site only, like “anime” only on Pinterest. On a YouTube page, the extension's button can block the channel in one click." /></div>
        ) : (
          <div className="profile-grid">
            {blockSets.map((b) => (
              <div key={b.id} className={cx('profile-card click state', !b.enabled && 'paused')} onClick={() => nav(`/blocking/browser/${b.id}`)}>
                <div className="row gap-12">
                  <span className={cx('lead-icon', b.enabled && 'on')}><Icon name="web" /></span>
                  <div className="col grow" style={{ minWidth: 0 }}>
                    <span className="t-tm ellipsis">{b.name}</span>
                    <span className="t-bs c-muted ellipsis">{b.config.block.length ? b.config.block.map(describeRule).join(' · ') : 'Nothing added yet'}</span>
                  </div>
                  <Switch on={b.enabled} label="On" onChange={(v) => toggleSet(b, v)} />
                </div>
                <div className="row gap-8 wrap"><span className="status-chip"><Icon name="schedule" size={14} />{b.enabled ? summary(b.config) : 'Off'}</span></div>
              </div>
            ))}
          </div>
        )}
        <AdultCard />
        <DistractionCards />
        </>
      ) : phones.length === 0 ? (
        <div className="card pad"><Empty icon="phone" title="No phone yet" body="Get the Android app to block apps, keywords, sites, Reels and Shorts on your phone, and manage it from here." action={<Btn kind="tonal" onClick={() => nav('/settings/devices')}>Downloads</Btn>} /></div>
      ) : (
        phones.map((ph) => {
          const rows = phoneProfiles.filter((r) => r.device_id === ph.id)
          const pl = phoneLocked(ph)
          return (
            <section key={ph.id} className="col gap-12">
              {phones.length > 1 && (
                <div className="section-head">
                  <Icon name="phone" />
                  <div className="col grow"><h2 className="t-tm">{ph.name}</h2></div>
                </div>
              )}
              {!ph.meta?.profilesAt && <div className="notice"><Icon name="info" /><span className="t-bm">Update Gatekeeper on {ph.name} and open it once; its profiles then show up here.</span></div>}
              <PhoneStrictCard phone={ph} named={phones.length > 1} />
              {rows.length === 0 ? (
                ph.meta?.profilesAt ? <div className="card pad"><Empty icon="phone" title="Nothing blocked on the phone yet" body="Block apps, keywords, sites, Reels or Shorts." /></div> : null
              ) : (
                <div className="profile-grid">
                  {rows.map((r) => {
                    const p = r.data
                    const paused = pausedLine(p)
                    const blocks = ph.meta?.blocks?.[p.id] ?? 0
                    const type = p.items[0]?.type
                    return (
                      <div key={r.id} className={cx('profile-card click state', paused && 'paused')} onClick={() => nav(`/blocking/phone/${ph.id}/${r.id}`)}>
                        <div className="row gap-12">
                          <span className={cx('lead-icon', !paused && 'on')}><Icon name={type ? ITEM_ICON[type] : 'folder'} /></span>
                          <div className="col grow" style={{ minWidth: 0 }}>
                            <span className="t-tm ellipsis">{p.name || 'Profile'}</span>
                            <span className="t-bs c-muted ellipsis">{profileContents(p, ph.meta?.apps)}</span>
                          </div>
                          <Switch on={!paused} label="On" disabled={pl && !paused} onChange={(v) => togglePhone(r, v)} />
                        </div>
                        <div className="row gap-8 wrap">
                          <span className="status-chip"><Icon name="schedule" size={14} />{paused ?? whenLine(p)}</span>
                          {blocks > 0 && <span className="status-chip"><Icon name="block" size={14} />{count(blocks, 'block')} this week</span>}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </section>
          )
        })
      )}

      {(side === 'computer' || phones.length > 0) && <button type="button" className="fab state" onClick={add}><Icon name="add" />New profile</button>}
      {pick && (
        <Dialog title="Which phone?" onClose={() => setPick(false)} width={400} actions={<Btn kind="text" onClick={() => setPick(false)}>Cancel</Btn>}>
          <div className="rows flat">
            {phones.map((ph) => (
              <button key={ph.id} type="button" className="r click" onClick={() => nav(`/blocking/phone/${ph.id}/new`)}>
                <Icon name="phone" className="c-muted" />
                <span className="text"><span className="t-bl">{ph.name}</span></span>
              </button>
            ))}
          </div>
        </Dialog>
      )}
    </>
  )
}

// Phone profile editor ------------------------------------------------------------------------

export function PhoneProfileEditor() {
  const { device = '', id = '' } = useParams()
  const { devices, phoneProfiles, reloadPhoneProfiles, toast } = useStore()
  const { locked: accountLocked } = useStrict()
  const nav = useNavigate()
  const phone = devices.find((d) => d.id === device)
  const row = phoneProfiles.find((r) => r.device_id === device && r.id === id)
  const isNew = id === 'new'
  const [p, setP] = useState<PhoneProfile>(() => row?.data ?? newPhoneProfile())
  const [dirty, setDirty] = useState(false)
  useEffect(() => { if (row && !dirty) setP(row.data) }, [row, dirty])
  const readOnly = !isNew && (accountLocked || phoneLocked(phone))
  const apps = phone?.meta?.apps

  const set = (patch: Partial<PhoneProfile>) => { setP({ ...p, ...patch }); setDirty(true) }
  const item = <T extends PhoneItem['type']>(t: T) => p.items.find((i) => i.type === t) as Extract<PhoneItem, { type: T }> | undefined
  const putItem = (it: PhoneItem | null, type: PhoneItem['type']) => {
    const rest = p.items.filter((i) => i.type !== type)
    const empty = !it || (it.type === 'keywords' && it.words.length === 0) || (it.type === 'apps' && it.packages.length === 0) ||
      (it.type === 'websites' && it.entries.length === 0) || (it.type === 'sections' && it.sections.length === 0)
    const order: PhoneItem['type'][] = ['keywords', 'apps', 'websites', 'sections']
    const next = empty ? rest : [...rest, it!]
    set({ items: next.sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type)) })
  }
  const setCond = (i: number, c: PhoneCondition | null) => set({ conditions: c ? p.conditions.map((x, j) => (j === i ? c : x)) : p.conditions.filter((_, j) => j !== i) })

  const save = async () => {
    const now = Date.now()
    const data: PhoneProfile = { ...p, name: p.name.trim() || 'Profile', updatedAt: now }
    const position = row?.position ?? phoneProfiles.filter((r) => r.device_id === device).length
    const r = await supabase.from('phone_profiles').upsert({ device_id: device, id: data.id, data, position, updated_ms: now, updated_by: 'web', deleted: false })
    if (r.error) { toast(r.error.message.includes('Strict') ? 'Strict Mode is on. Unlock it to change this profile.' : r.error.message); return }
    await reloadPhoneProfiles()
    toast('Saved. It reaches the phone the next time Gatekeeper opens there.')
    openPath(nav, '/blocking/phone')
  }
  const remove = async () => {
    if (!confirm(`Delete “${p.name || 'this profile'}” from the phone?`)) return
    const now = Date.now()
    const r = await supabase.from('phone_profiles').update({ deleted: true, updated_ms: now, updated_by: 'web' }).eq('device_id', device).eq('id', id)
    if (r.error) { toast(r.error.message); return }
    await reloadPhoneProfiles()
    toast('Deleted. The phone drops it next time Gatekeeper opens there.')
    openPath(nav, '/blocking/phone')
  }
  if (!phone) return <div className="t-bm c-muted">Loading…</div>
  if (!isNew && !row) return <div className="t-bm c-muted">Loading…</div>

  const kw = item('keywords')
  const ws = item('websites')
  const ap = item('apps')
  const sc = item('sections')
  const allowOnly = p.mode === 'ALLOW_ONLY'

  return (
    <>
      <div className="page-head editor-head" style={{ alignItems: 'center' }}>
        <IBtn icon="back" label="Back" onClick={() => openPath(nav, '/blocking/phone')} />
        <div className="title"><h1 className="t-hl">{isNew ? 'New phone profile' : p.name || 'Profile'}</h1><span className="t-bs c-muted">On {phone.name}</span></div>
        <div className="actions">
          {!isNew && !readOnly && <IBtn icon="trash" label="Delete" onClick={remove} />}
          <Btn icon="check" disabled={readOnly || !dirty} onClick={save}>Save</Btn>
        </div>
      </div>
      {!isNew && <StrictBanner what="This profile" />}
      {!isNew && phoneLocked(phone) && <div className="notice"><Icon name="lock" /><span className="t-bm">Strict Mode is on on the phone, so this profile can only be changed there after unlocking.</span></div>}

      <div className="grid report">
        <div className="col gap-16">
          <div className="card pad">
            <Field label="Name" value={p.name} disabled={readOnly} placeholder="Short videos, Games, Social…" onChange={(name) => set({ name })} style={{ ['--label-bg' as string]: 'var(--surface-low)' }} />
            <Seg value={p.mode} onChange={(mode) => !readOnly && set({ mode })} items={[{ value: 'BLOCK', label: 'Block these' }, { value: 'ALLOW_ONLY', label: 'Allow only these apps' }]} />
            <span className="t-bs c-muted">{allowOnly ? 'Every app except the ones below is blocked while this profile is on.' : 'Blocks what you add below.'}</span>
          </div>

          {!allowOnly && (
            <ItemCard icon="label" title="Keywords" line="Words, phrases or creator names, in browsers and social apps">
              <ChipInput values={kw?.words ?? []} disabled={readOnly} placeholder="Add a keyword" onChange={(words) => putItem({ type: 'keywords', words, targets: kw?.targets ?? DEFAULT_TARGETS }, 'keywords')} />
              {kw && kw.words.length > 0 && (
                <div className="col gap-8">
                  <span className="t-ls c-muted">Look for them in</span>
                  <div className="row gap-12"><span className="grow t-bm">Browsers <span className="c-muted">· {PHONE_BROWSERS.length - kw.targets.disabledBrowsers.length} of {PHONE_BROWSERS.length}</span></span><Switch on={kw.targets.browsersOn} disabled={readOnly} label="Browsers" onChange={(browsersOn) => putItem({ ...kw, targets: { ...kw.targets, browsersOn } }, 'keywords')} /></div>
                  <div className="row gap-12"><span className="grow t-bm">Social apps <span className="c-muted">· {PHONE_SOCIAL.map(([, n]) => n).slice(0, 4).join(', ')}…</span></span><Switch on={kw.targets.socialOn} disabled={readOnly} label="Social apps" onChange={(socialOn) => putItem({ ...kw, targets: { ...kw.targets, socialOn } }, 'keywords')} /></div>
                </div>
              )}
            </ItemCard>
          )}

          <ItemCard icon="apps" title={allowOnly ? 'Apps you can use' : 'Apps'} line={allowOnly ? 'Everything else is blocked' : 'Whole apps'}>
            <AppPicker selected={ap?.packages ?? []} apps={apps} disabled={readOnly} onChange={(packages) => putItem({ type: 'apps', packages }, 'apps')} />
          </ItemCard>

          {!allowOnly && (
            <ItemCard icon="globe" title="Websites" line="Sites or pages, in the phone's browsers">
              <div className="row gap-12"><span className="grow t-bm">Block every website</span><Switch on={!!ws?.entries.includes('*')} disabled={readOnly} label="Block every website" onChange={(v) => putItem({ type: 'websites', entries: v ? ['*'] : [] }, 'websites')} /></div>
              {!ws?.entries.includes('*') && <ChipInput values={ws?.entries ?? []} disabled={readOnly} placeholder="reddit.com or reddit.com/r/drama" normalize={(v) => v.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/$/, '')} onChange={(entries) => putItem({ type: 'websites', entries }, 'websites')} />}
            </ItemCard>
          )}

          {!allowOnly && (
            <ItemCard icon="video" title="App sections" line="Reels, Shorts, Status and more, without blocking the whole app">
              <SectionPicker value={sc?.sections ?? []} disabled={readOnly} onChange={(sections) => putItem({ type: 'sections', sections }, 'sections')} />
            </ItemCard>
          )}
        </div>

        <div className="col gap-16">
          <div className="card pad">
            <div className="row gap-12"><Icon name="schedule" className="c-muted" /><div className="col grow"><span className="t-tm">When it blocks</span><span className="t-bs c-muted">{p.conditions.length === 0 ? 'Always, all day' : p.conditions.length > 1 ? 'When all of these are true' : 'Only then'}</span></div></div>
            {p.conditions.map((c, i) => <ConditionEditor key={i} c={c} disabled={readOnly} allowOnly={allowOnly} onChange={(x) => setCond(i, x)} />)}
            {!readOnly && <AddCondition existing={p.conditions} allowOnly={allowOnly} onAdd={(c) => set({ conditions: [...p.conditions, c] })} />}
          </div>
          {!isNew && (
            <div className="card pad">
              <div className="row gap-12">
                <div className="col grow"><span className="t-tm">Profile is on</span><span className="t-bs c-muted">{pausedLine(p) ?? 'Blocking as set above'}</span></div>
                <Switch on={!pausedLine(p)} disabled={readOnly && !pausedLine(p)} label="Profile is on" onChange={(on) => set({ pausedUntil: on ? null : PAUSED_FOREVER })} />
              </div>
            </div>
          )}
          <div className="notice"><Icon name="sync" /><span className="t-bm">Saved changes reach the phone the next time Gatekeeper opens on it.</span></div>
        </div>
      </div>
    </>
  )
}

function ItemCard({ icon, title, line, children }: { icon: IconName; title: string; line: string; children: React.ReactNode }) {
  return (
    <div className="card pad">
      <div className="row gap-12"><span className="lead-icon"><Icon name={icon} /></span><div className="col grow"><span className="t-tm">{title}</span><span className="t-bs c-muted">{line}</span></div></div>
      {children}
    </div>
  )
}

function ChipInput({ values, onChange, placeholder, disabled, normalize = (v) => v.trim() }: { values: string[]; onChange: (v: string[]) => void; placeholder: string; disabled?: boolean; normalize?: (v: string) => string }) {
  const [text, setText] = useState('')
  const add = () => {
    const parts = text.split(',').map(normalize).filter(Boolean).filter((v) => !values.some((x) => x.toLowerCase() === v.toLowerCase()))
    if (parts.length) onChange([...values, ...parts])
    setText('')
  }
  return (
    <div className="col gap-8">
      {!disabled && (
        <div className="row gap-8">
          <Field sm value={text} placeholder={placeholder} onChange={setText} onKeyDown={(e) => e.key === 'Enter' && add()} style={{ flex: 1 }} />
          <Btn kind="tonal" icon="add" disabled={!text.trim()} onClick={add}>Add</Btn>
        </div>
      )}
      {values.length > 0 && (
        <div className="row gap-8 wrap">
          {values.map((v) => (
            <span key={v} className="input-chip">{v}{!disabled && <button type="button" aria-label={`Remove ${v}`} onClick={() => onChange(values.filter((x) => x !== v))}><Icon name="close" size={16} /></button>}</span>
          ))}
        </div>
      )}
    </div>
  )
}

function AppPicker({ selected, apps, onChange, disabled }: { selected: string[]; apps?: { pkg: string; label: string }[]; onChange: (v: string[]) => void; disabled?: boolean }) {
  const [q, setQ] = useState('')
  const list = useMemo(() => {
    const all = apps?.length ? apps : [...PHONE_SOCIAL, ...PHONE_BROWSERS].map(([pkg, label]) => ({ pkg, label }))
    const s = q.trim().toLowerCase()
    return all.filter((a) => !selected.includes(a.pkg) && (!s || a.label.toLowerCase().includes(s))).slice(0, s ? 30 : 12)
  }, [apps, q, selected])
  return (
    <div className="col gap-8">
      {selected.length > 0 && (
        <div className="row gap-8 wrap">
          {selected.map((pkg) => <span key={pkg} className="input-chip">{appLabel(pkg, apps)}{!disabled && <button type="button" aria-label={`Remove ${appLabel(pkg, apps)}`} onClick={() => onChange(selected.filter((x) => x !== pkg))}><Icon name="close" size={16} /></button>}</span>)}
        </div>
      )}
      {!disabled && (
        <>
          <Field sm value={q} placeholder={apps?.length ? `Search ${apps.length} apps on the phone` : 'Search apps'} onChange={setQ} />
          <div className="row gap-8 wrap">{list.map((a) => <Chip key={a.pkg} icon="add" onClick={() => onChange([...selected, a.pkg])}>{a.label}</Chip>)}</div>
          {!apps?.length && <span className="t-bs c-muted">Open Gatekeeper on the phone once to pick from all its apps.</span>}
        </>
      )}
    </div>
  )
}

function SectionPicker({ value, onChange, disabled }: { value: { sectionId: string; redirect: 'BLOCK_SCREEN' | 'OPEN_MESSAGES' | 'OPEN_PROFILE' }[]; onChange: (v: typeof value) => void; disabled?: boolean }) {
  const byApp = useMemo(() => {
    const m = new Map<string, typeof SECTIONS>()
    for (const s of SECTIONS) m.set(s.appName, [...(m.get(s.appName) ?? []), s])
    return [...m.entries()]
  }, [])
  return (
    <div className="col gap-12">
      {byApp.map(([app, secs]) => (
        <div key={app} className="col gap-6">
          <span className="t-ls c-muted">{app}</span>
          <div className="row gap-8 wrap">
            {secs.map((s) => {
              const on = value.some((v) => v.sectionId === s.id)
              return <Chip key={s.id} sel={on} onClick={() => !disabled && onChange(on ? value.filter((v) => v.sectionId !== s.id) : [...value, { sectionId: s.id, redirect: 'BLOCK_SCREEN' }])}>{s.name}</Chip>
            })}
          </div>
        </div>
      ))}
    </div>
  )
}

const hhmm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
const mins = (v: string) => { const [h, m] = v.split(':').map(Number); return (h || 0) * 60 + (m || 0) }
const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

function DaysPicker({ value, onChange, disabled }: { value: number[]; onChange: (v: number[]) => void; disabled?: boolean }) {
  return (
    <div className="days">
      {DAY_LETTERS.map((d, i) => {
        const on = value.includes(i + 1)
        return <button key={i} type="button" disabled={disabled} className={cx(on && 'on')} onClick={() => { const next = on ? value.filter((x) => x !== i + 1) : [...value, i + 1].sort(); if (next.length) onChange(next) }}>{d}</button>
      })}
    </div>
  )
}

function Stepper({ value, onChange, step, min, fmt, disabled }: { value: number; onChange: (v: number) => void; step: number; min: number; fmt: (v: number) => string; disabled?: boolean }) {
  return (
    <div className="stepper">
      <IBtn icon="remove" label="Less" kind="tonal" disabled={disabled || value <= min} onClick={() => onChange(Math.max(min, value - step))} />
      <span className="v">{fmt(value)}</span>
      <IBtn icon="add" label="More" kind="tonal" disabled={disabled} onClick={() => onChange(value + step)} />
    </div>
  )
}

function ConditionEditor({ c, onChange, disabled, allowOnly }: { c: PhoneCondition; onChange: (c: PhoneCondition | null) => void; disabled?: boolean; allowOnly: boolean }) {
  return (
    <div className="cond-card">
      <div className="row gap-12">
        <Icon name={COND_ICON[c.type]} className="c-muted" />
        <div className="col grow"><span className="t-bl">{CONDITION_TITLE[c.type]}</span><span className="t-bs c-muted">{conditionSummary(c)}</span></div>
        {!disabled && <IBtn icon="close" label={`Remove ${CONDITION_TITLE[c.type]}`} onClick={() => onChange(null)} />}
      </div>
      {c.type === 'time' && (
        <>
          {c.ranges.map((r, i) => (
            <div key={i} className="row gap-8 wrap" style={{ alignItems: 'flex-end' }}>
              <label className="col gap-4 t-bs c-muted">From<input className="time-input" type="time" disabled={disabled} value={hhmm(r.startMinute)} onChange={(e) => onChange({ ...c, ranges: c.ranges.map((x, j) => (j === i ? { ...x, startMinute: mins(e.target.value) } : x)) })} /></label>
              <label className="col gap-4 t-bs c-muted">To<input className="time-input" type="time" disabled={disabled} value={hhmm(r.endMinute)} onChange={(e) => onChange({ ...c, ranges: c.ranges.map((x, j) => (j === i ? { ...x, endMinute: mins(e.target.value) } : x)) })} /></label>
              {c.ranges.length > 1 && !disabled && <IBtn icon="close" label="Remove this time" onClick={() => onChange({ ...c, ranges: c.ranges.filter((_, j) => j !== i) })} />}
            </div>
          ))}
          {!disabled && <Btn kind="text" icon="add" onClick={() => onChange({ ...c, ranges: [...c.ranges, { startMinute: 18 * 60, endMinute: 22 * 60 }] })} style={{ alignSelf: 'flex-start' }}>Add time range</Btn>}
          <DaysPicker value={c.days} disabled={disabled} onChange={(days) => onChange({ ...c, days })} />
        </>
      )}
      {(c.type === 'usage_limit' || c.type === 'launch_count') && (
        <>
          {c.type === 'usage_limit'
            ? <Stepper value={c.minutes} step={c.minutes >= 60 ? 15 : 5} min={5} disabled={disabled} fmt={(v) => (v < 60 ? `${v} min` : `${Math.floor(v / 60)} h ${v % 60 ? `${v % 60} min` : ''}`)} onChange={(minutes) => onChange({ ...c, minutes })} />
            : <Stepper value={c.opens} step={1} min={1} disabled={disabled} fmt={(v) => count(v, 'open')} onChange={(opens) => onChange({ ...c, opens })} />}
          <Seg value={c.perHour ? 'hour' : 'day'} onChange={(v) => !disabled && onChange({ ...c, perHour: v === 'hour' })} items={[{ value: 'day', label: 'Per day' }, { value: 'hour', label: 'Per hour' }]} />
          <DaysPicker value={c.days} disabled={disabled} onChange={(days) => onChange({ ...c, days })} />
          <span className="t-bs c-muted">Shared by everything in this profile. After that, it's blocked until the {c.perHour ? 'next hour' : 'next day'}.</span>
          {allowOnly && <span className="t-bs c-error">Limits don't work with “Allow only these apps”.</span>}
        </>
      )}
      {c.type === 'wifi' && <ChipInput values={c.ssids} disabled={disabled} placeholder="Wi‑Fi name" onChange={(ssids) => onChange({ ...c, ssids })} />}
    </div>
  )
}

function AddCondition({ existing, onAdd, allowOnly }: { existing: PhoneCondition[]; onAdd: (c: PhoneCondition) => void; allowOnly: boolean }) {
  const has = (t: PhoneCondition['type']) => existing.some((c) => c.type === t)
  const opts: { t: PhoneCondition['type']; make: () => PhoneCondition; line: string }[] = [
    { t: 'time', make: () => ({ type: 'time', ranges: [{ startMinute: 9 * 60, endMinute: 17 * 60 }], days: [1, 2, 3, 4, 5] }), line: 'Only at certain hours' },
    { t: 'usage_limit', make: () => ({ type: 'usage_limit', minutes: 30, perHour: false, days: ALL_DAYS, warnMinutesBefore: 5 }), line: 'After some minutes of use' },
    { t: 'launch_count', make: () => ({ type: 'launch_count', opens: 5, perHour: false, days: ALL_DAYS }), line: 'After opening it a few times' },
    { t: 'wifi', make: () => ({ type: 'wifi', ssids: [] }), line: 'Only on certain Wi‑Fi' },
  ]
  return (
    <div className="row gap-8 wrap">
      {opts.filter((o) => !has(o.t) && !(allowOnly && (o.t === 'usage_limit' || o.t === 'launch_count'))).map((o) => (
        <Chip key={o.t} icon={COND_ICON[o.t]} title={o.line} onClick={() => onAdd(o.make())}>{CONDITION_TITLE[o.t]}</Chip>
      ))}
    </div>
  )
}
