import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useStore } from '../store'
import { supabase } from '../supabase'
import { DayCircles, Empty, Icon, Switch, TimeField, clock12 } from '../components/ui'
import { RuleList } from '../components/RuleEditor'
import { LockBanner, useLock } from '../components/Protection'
import { DEFAULT_BLOCK_CONFIG, type BlockSet, type BlockSetConfig } from '../../../shared/model'
import { describeRule } from '../../../shared/rules'

const BROWSER_FIELDS = ['domain', 'url', 'title', 'page', 'ytChannel', 'ytCategory'] as const

export function summary(c: BlockSetConfig): string {
  const parts: string[] = []
  parts.push(c.allowanceMinutes > 0 ? `${c.allowanceMinutes} min a day, then blocked` : 'Always blocked')
  const allDays = c.days.every(Boolean)
  const weekdays = c.days.slice(0, 5).every(Boolean) && !c.days[5] && !c.days[6]
  parts.push(allDays ? 'every day' : weekdays ? 'weekdays' : `${c.days.filter(Boolean).length} days`)
  if (c.from !== c.to) parts.push(`${clock12(c.from)}–${clock12(c.to)}`)
  return parts.join(' · ')
}

/** Browser block sets: what the Chrome and Firefox extension blocks. */
export default function Blocking() {
  const { blockSets, reload, toast } = useStore()
  const lock = useLock()
  const nav = useNavigate()

  const toggle = async (b: BlockSet, on: boolean) => {
    if (lock.locked && !on) { toast('Unlock to turn a block set off'); return }
    await supabase.from('block_sets').update({ enabled: on }).eq('id', b.id)
    await reload()
  }

  return (
    <div className="page narrow">
      <div className="tab-header">
        <div>
          <h1 className="display-s">Blocking</h1>
          <p className="body-m muted">Block sets for Chrome and Firefox. Changes sync to every browser.</p>
        </div>
        <button className="btn filled" onClick={() => nav('/blocking/new')}><Icon name="add" /> New block set</button>
      </div>
      <LockBanner lock={lock} />
      {blockSets.length === 0 ? (
        <div className="card big">
          <Empty icon="block" title="No block sets yet" body="Block a site, a YouTube channel, or a keyword on just one site, like “anime” only on Pinterest.">
            <button className="btn filled big" style={{ marginTop: 16 }} onClick={() => nav('/blocking/new')}><Icon name="add" /> New block set</button>
          </Empty>
        </div>
      ) : (
        <div className="stack">
          {blockSets.map((b) => (
            <div key={b.id} className="card clickable" style={{ cursor: 'pointer', padding: 16 }} onClick={() => nav(`/blocking/${b.id}`)}>
              <div className="row" style={{ alignItems: 'flex-start' }}>
                <span className="tile c-error"><Icon name="block" /></span>
                <div className="grow stack" style={{ gap: 4 }}>
                  <div className="title-m">{b.name}</div>
                  <div className="body-m muted">{summary(b.config)}</div>
                  <div className="body-s muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {b.config.block.length ? b.config.block.map(describeRule).join(' · ') : 'No rules yet'}
                  </div>
                </div>
                <Switch checked={b.enabled} onChange={(v) => toggle(b, v)} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export function BlockSetEditor() {
  const { id } = useParams()
  const { blockSets, reload, toast } = useStore()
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

  const save = async () => {
    const clean = { ...cfg, block: cfg.block.filter((r) => r.value.trim()), allow: cfg.allow.filter((r) => r.value.trim()) }
    const row = { name: name.trim() || 'Block set', config: clean }
    const res = isNew
      ? await supabase.from('block_sets').insert({ ...row, position: blockSets.length })
      : await supabase.from('block_sets').update(row).eq('id', id!)
    if (res.error) { toast(res.error.message); return }
    await reload()
    toast('Saved · syncs to your browsers within a minute')
    nav('/blocking')
  }
  const remove = async () => {
    await supabase.from('block_sets').delete().eq('id', id!)
    await reload()
    toast('Block set deleted')
    nav('/blocking')
  }

  if (!isNew && !existing) return <div className="page narrow"><div className="body-m muted">Loading…</div></div>

  return (
    <div className="page narrow">
      <div className="top-bar">
        <button className="icon-btn" onClick={() => nav('/blocking')} aria-label="Back"><Icon name="arrow_back" /></button>
        <span className="title">{isNew ? 'New block set' : 'Edit block set'}</span>
        {!isNew && !readOnly && <button className="icon-btn" onClick={remove} aria-label="Delete"><Icon name="delete" /></button>}
        <button className="btn filled" disabled={readOnly} onClick={save}>Save</button>
      </div>
      {!isNew && <LockBanner lock={lock} />}

      <div className="field" style={{ marginTop: 8 }}>
        <label>Name</label>
        <input className="input" value={name} disabled={readOnly} placeholder="Short videos, News, Anime on Pinterest…" onChange={(e) => { setName(e.target.value); setDirty(true) }} />
      </div>

      <div className="section-label">Block</div>
      <div className="card">
        <RuleList
          rules={cfg.block}
          disabled={readOnly}
          onChange={(block) => set({ block })}
          fields={[...BROWSER_FIELDS]}
          addLabel="Add rule"
          emptyText="Add what to block: a site, a URL, a YouTube channel, or a keyword."
        />
        <div className="body-s muted" style={{ marginTop: 12 }}>
          Tip: <b>Site contains pinterest</b> + <b>And… Page text contains anime</b> blocks anime on Pinterest only.
        </div>
      </div>

      <div className="section-label">Always allow</div>
      <div className="card">
        <RuleList
          rules={cfg.allow}
          disabled={readOnly}
          onChange={(allow) => set({ allow })}
          fields={[...BROWSER_FIELDS]}
          addLabel="Add exception"
          emptyText="Exceptions win over blocks, e.g. YouTube channel is @3blue1brown."
        />
      </div>

      <div className="section-label">When</div>
      <div className="card stack" style={{ gap: 16 }}>
        <DayCircles days={cfg.days} disabled={readOnly} onChange={(days) => set({ days })} />
        <div className="row wrap">
          <div className="grow"><TimeField label="From" minutes={cfg.from} disabled={readOnly} onChange={(from) => set({ from })} /></div>
          <div className="grow"><TimeField label="To" minutes={cfg.to} disabled={readOnly} onChange={(to) => set({ to })} /></div>
        </div>
        <div className="body-s muted">{cfg.from === cfg.to ? 'Same start and end: active all day.' : `Active ${clock12(cfg.from)} – ${clock12(cfg.to)}.`}</div>
      </div>

      <div className="section-label">Daily allowance</div>
      <div className="card stack" style={{ gap: 16 }}>
        <div className="row wrap">
          <div className="field grow">
            <label>Minutes allowed a day (0 = block right away)</label>
            <input className="input" type="number" min={0} max={1440} disabled={readOnly} value={cfg.allowanceMinutes}
              onChange={(e) => set({ allowanceMinutes: Math.max(0, Math.min(1440, Number(e.target.value) || 0)) })} />
          </div>
          <div className="grow"><TimeField label="Resets at" minutes={cfg.resetMinute} disabled={readOnly} onChange={(resetMinute) => set({ resetMinute })} /></div>
        </div>
        <div className="row">
          <div className="grow">
            <div className="body-l">Count only active time</div>
            <div className="body-s muted">Only while the tab is in front and you're using the computer</div>
          </div>
          <Switch checked={cfg.activeOnly} disabled={readOnly} onChange={(activeOnly) => set({ activeOnly })} />
        </div>
      </div>
      <div style={{ height: 32 }} />
    </div>
  )
}
