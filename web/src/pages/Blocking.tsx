// Block sets for the browser extension (Chrome, Edge, Firefox).
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useStore } from '../store'
import { supabase } from '../supabase'
import { RuleList } from '../components/RuleEditor'
import { LockBanner, clock12, useLock } from '../components/Protection'
import { DEFAULT_BLOCK_CONFIG, type BlockSet, type BlockSetConfig } from '../../../shared/model'
import { describeRule } from '../../../shared/rules'
import { Icon } from '../ui/Icon'
import { Btn, Empty, Field, IBtn, Switch, cx } from '../ui/kit'

const BROWSER_FIELDS = ['domain', 'url', 'title', 'page', 'ytChannel', 'ytCategory'] as const
const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

export function summary(c: BlockSetConfig): string {
  const parts: string[] = []
  parts.push(c.allowanceMinutes > 0 ? `${c.allowanceMinutes} min a day, then blocked` : 'Always blocked')
  const allDays = c.days.every(Boolean)
  const weekdays = c.days.slice(0, 5).every(Boolean) && !c.days[5] && !c.days[6]
  parts.push(allDays ? 'every day' : weekdays ? 'weekdays' : `${c.days.filter(Boolean).length} days a week`)
  if (c.from !== c.to) parts.push(`${clock12(c.from)}–${clock12(c.to)}`)
  return parts.join(' · ')
}

export default function Blocking() {
  const { blockSets, blockSetsChanged, toast } = useStore()
  const lock = useLock()
  const nav = useNavigate()
  const toggle = async (b: BlockSet, on: boolean) => {
    if (lock.locked && !on) { toast('Unlock first to turn a block set off'); return }
    await supabase.from('block_sets').update({ enabled: on }).eq('id', b.id)
    await blockSetsChanged()
  }
  return (
    <>
      <div className="page-head">
        <div className="title">
          <h1 className="t-hl">Blocking</h1>
          <span className="t-bm c-muted">Block sets for the browser extension. Changes reach this browser in seconds and your other browsers within a minute.</span>
        </div>
        <div className="actions"><Btn icon="add" onClick={() => nav('/blocking/new')}>New block set</Btn></div>
      </div>
      <LockBanner lock={lock} />
      {blockSets.length === 0 ? (
        <div className="card pad">
          <Empty icon="block" title="No block sets yet" body="Block a site, a YouTube channel, or a keyword on one site only, like “anime” only on Pinterest."
            action={<Btn icon="add" big style={{ marginTop: 12 }} onClick={() => nav('/blocking/new')}>New block set</Btn>} />
        </div>
      ) : (
        <div className="rows">
          {blockSets.map((b) => (
            <div key={b.id} className="r click" onClick={() => nav(`/blocking/${b.id}`)} style={{ minHeight: 72 }}>
              <span className="lead-icon" style={b.enabled ? { background: 'var(--error-container)', color: 'var(--on-error-container)' } : undefined}><Icon name="block" /></span>
              <span className="text">
                <span className="t-tm">{b.name}</span>
                <span className="t-bm c-muted">{summary(b.config)}</span>
                <span className="t-bs c-faint ellipsis">{b.config.block.length ? b.config.block.map(describeRule).join(' · ') : 'No rules yet'}</span>
              </span>
              <span className="end"><Switch on={b.enabled} label="On" onChange={(v) => toggle(b, v)} /></span>
            </div>
          ))}
        </div>
      )}
      <div className="notice">
        <Icon name="extension" />
        <span className="t-bm">Blocking needs the Gatekeeper extension in each browser, signed in with this account. <a href="/settings/devices">Get the extension</a></span>
      </div>
    </>
  )
}

export function BlockSetEditor() {
  const { id } = useParams()
  const { blockSets, blockSetsChanged, toast } = useStore()
  const nav = useNavigate()
  const lock = useLock()
  const existing = blockSets.find((b) => b.id === id)
  const isNew = id === 'new'
  const [name, setName] = useState(existing?.name ?? '')
  const [cfg, setCfg] = useState<BlockSetConfig>(existing?.config ?? DEFAULT_BLOCK_CONFIG)
  const [dirty, setDirty] = useState(false)
  useEffect(() => {
    if (existing && !dirty) { setName(existing.name); setCfg(existing.config) }
  }, [existing, dirty])

  // New block sets only add blocking, so they never need unlocking.
  const readOnly = !isNew && lock.locked
  const set = (patch: Partial<BlockSetConfig>) => { setCfg({ ...cfg, ...patch }); setDirty(true) }
  const trim = (rs: BlockSetConfig['block']) => rs.map((r) => ({ ...r, value: r.value.trim(), and: (r.and ?? []).map((a) => ({ ...a, value: a.value.trim() })).filter((a) => a.value) })).filter((r) => r.value)

  const save = async () => {
    const row = { name: name.trim() || 'Block set', config: { ...cfg, block: trim(cfg.block), allow: trim(cfg.allow) } }
    const res = isNew ? await supabase.from('block_sets').insert({ ...row, position: blockSets.length }) : await supabase.from('block_sets').update(row).eq('id', id!)
    if (res.error) { toast(res.error.message); return }
    await blockSetsChanged()
    toast('Saved. Blocking now in this browser, within a minute in the others.')
    nav('/blocking')
  }
  const remove = async () => {
    if (!confirm('Delete this block set?')) return
    await supabase.from('block_sets').delete().eq('id', id!)
    await blockSetsChanged()
    toast('Block set deleted')
    nav('/blocking')
  }
  if (!isNew && !existing) return <div className="t-bm c-muted">Loading…</div>

  return (
    <>
      <div className="page-head" style={{ alignItems: 'center' }}>
        <IBtn icon="back" label="Back" onClick={() => nav('/blocking')} />
        <div className="title"><h1 className="t-hl">{isNew ? 'New block set' : name || 'Block set'}</h1></div>
        <div className="actions">
          {!isNew && !readOnly && <IBtn icon="trash" label="Delete" onClick={remove} />}
          <Btn icon="check" disabled={readOnly} onClick={save}>Save</Btn>
        </div>
      </div>
      {!isNew && <LockBanner lock={lock} />}
      <div className="grid report">
        <div className="col gap-16">
          <div className="card pad">
            <Field label="Name" value={name} disabled={readOnly} placeholder="Short videos, News, Anime on Pinterest…" onChange={(v) => { setName(v); setDirty(true) }} style={{ ['--label-bg' as string]: 'var(--surface-low)' }} />
          </div>
          <div className="card pad">
            <span className="t-tm">Block</span>
            <span className="t-bs c-muted">Blocked when any rule matches. “And also…” narrows one rule: <b>Site contains pinterest</b> and also <b>Page text contains anime</b> blocks anime on Pinterest only.</span>
            <RuleList rules={cfg.block} disabled={readOnly} onChange={(block) => set({ block })} fields={[...BROWSER_FIELDS]}
              emptyText="Add a site, a URL, a YouTube channel or category, or a keyword." />
          </div>
          <div className="card pad">
            <span className="t-tm">Never block</span>
            <span className="t-bs c-muted">Exceptions win over the rules above, like YouTube channel is @3blue1brown.</span>
            <RuleList rules={cfg.allow} disabled={readOnly} onChange={(allow) => set({ allow })} fields={[...BROWSER_FIELDS]} addLabel="Add exception" emptyText="No exceptions." />
          </div>
        </div>
        <div className="col gap-16">
          <div className="card pad">
            <span className="t-tm">When</span>
            <div className="days">
              {DAYS.map((d, i) => (
                <button key={i} type="button" disabled={readOnly} className={cx(cfg.days[i] && 'on')} onClick={() => set({ days: cfg.days.map((x, j) => (j === i ? !x : x)) })}>{d}</button>
              ))}
            </div>
            <div className="row gap-12 wrap">
              <label className="col gap-4 t-bs c-muted">From<input className="time-input" type="time" disabled={readOnly} value={hhmm(cfg.from)} onChange={(e) => set({ from: mins(e.target.value) })} /></label>
              <label className="col gap-4 t-bs c-muted">To<input className="time-input" type="time" disabled={readOnly} value={hhmm(cfg.to)} onChange={(e) => set({ to: mins(e.target.value) })} /></label>
            </div>
            <span className="t-bs c-muted">{cfg.from === cfg.to ? 'Same start and end: all day.' : `${clock12(cfg.from)} to ${clock12(cfg.to)}${cfg.from > cfg.to ? ' (overnight)' : ''}.`}</span>
          </div>
          <div className="card pad">
            <span className="t-tm">Daily allowance</span>
            <div className="row gap-12 wrap">
              <div className="stepper">
                <IBtn icon="remove" label="Less" kind="tonal" disabled={readOnly} onClick={() => set({ allowanceMinutes: Math.max(0, cfg.allowanceMinutes - 5) })} />
                <span className="v">{cfg.allowanceMinutes ? `${cfg.allowanceMinutes} min` : 'None'}</span>
                <IBtn icon="add" label="More" kind="tonal" disabled={readOnly} onClick={() => set({ allowanceMinutes: Math.min(1440, cfg.allowanceMinutes + 5) })} />
              </div>
              <label className="col gap-4 t-bs c-muted">Resets at<input className="time-input" type="time" disabled={readOnly} value={hhmm(cfg.resetMinute)} onChange={(e) => set({ resetMinute: mins(e.target.value) })} /></label>
            </div>
            <span className="t-bs c-muted">{cfg.allowanceMinutes ? `Up to ${cfg.allowanceMinutes} minutes a day on matching pages, then blocked until ${clock12(cfg.resetMinute)}.` : 'No allowance: matching pages are blocked right away.'}</span>
            <div className="row gap-12">
              <div className="col grow"><span className="t-bl">Count only active time</span><span className="t-bs c-muted">Only while the tab is in front and you're using the computer</span></div>
              <Switch on={cfg.activeOnly} disabled={readOnly} label="Count only active time" onChange={(activeOnly) => set({ activeOnly })} />
            </div>
          </div>
        </div>
      </div>
    </>
  )
}

const hhmm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
const mins = (v: string) => { const [h, m] = v.split(':').map(Number); return (h || 0) * 60 + (m || 0) }
