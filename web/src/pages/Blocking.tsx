// Browser profiles (block sets) for the extension in Chrome, Edge, Firefox and other browsers.
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useStore } from '../store'
import { openPath } from '../nav'
import { supabase } from '../supabase'
import { RuleList } from '../components/RuleEditor'
import { ExportButton } from '../components/ProfileTransfer'
import { StrictBanner, clock12, useStrict } from '../strict'
import { DEFAULT_BLOCK_CONFIG, normalizeBlockConfig, type BlockSetConfig } from '../../../shared/model'
import { sameRule } from '../../../shared/rules'
import { Btn, Field, IBtn, Switch, cx } from '../ui/kit'

const BROWSER_FIELDS = ['domain', 'url', 'title', 'page', 'ytChannel', 'ytCategory', 'reddit'] as const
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

export function BlockSetEditor() {
  const { id } = useParams()
  const { blockSets, blockSetsChanged, toast } = useStore()
  const nav = useNavigate()
  const { locked } = useStrict()
  const existing = blockSets.find((b) => b.id === id)
  const isNew = id === 'new'
  const [name, setName] = useState(existing?.name ?? '')
  const [cfg, setCfg] = useState<BlockSetConfig>(existing?.config ?? DEFAULT_BLOCK_CONFIG)
  const [dirty, setDirty] = useState(false)
  // What the editor started from, to keep rules added elsewhere (YouTube ✕, popup, import) on Save.
  const [base, setBase] = useState<BlockSetConfig | null>(existing?.config ?? null)
  useEffect(() => {
    if (existing && !dirty) { setName(existing.name); setCfg(existing.config); setBase(existing.config) }
  }, [existing, dirty])

  // New block sets only add blocking, so they never need unlocking.
  const readOnly = !isNew && locked
  const set = (patch: Partial<BlockSetConfig>) => { setCfg({ ...cfg, ...patch }); setDirty(true) }
  const trim = (rs: BlockSetConfig['block']) => rs.map((r) => ({ ...r, value: r.value.trim(), and: (r.and ?? []).map((a) => ({ ...a, value: a.value.trim() })).filter((a) => a.value) })).filter((r) => r.value)

  const save = async () => {
    let mine: BlockSetConfig = { ...cfg, block: trim(cfg.block), allow: trim(cfg.allow) }
    if (!isNew) {
      // Someone may have added rules since this editor opened (the ✕ on YouTube, the popup, an
      // import). Keep those, unless you removed them here; saving never wipes the list.
      const fresh = await supabase.from('block_sets').select('config').eq('id', id!).single()
      if (!fresh.error && fresh.data?.config && base) {
        const now = normalizeBlockConfig(fresh.data.config as BlockSetConfig)
        const addedElsewhere = (list: 'block' | 'allow') => now[list].filter((r) => !base[list].some((b) => sameRule(b, r)) && !mine[list].some((m) => sameRule(m, r)))
        mine = { ...mine, block: [...mine.block, ...addedElsewhere('block')], allow: [...mine.allow, ...addedElsewhere('allow')] }
      }
    }
    const row = { name: name.trim() || 'Browser profile', config: mine }
    const res = isNew ? await supabase.from('block_sets').insert({ ...row, position: blockSets.length }) : await supabase.from('block_sets').update(row).eq('id', id!)
    if (res.error) { toast(res.error.message); return }
    await blockSetsChanged()
    toast('Saved. Blocking now in this browser, within a minute in the others.')
    openPath(nav, '/blocking')
  }
  const remove = async () => {
    if (!confirm(`Delete “${name || 'this profile'}”?`)) return
    await supabase.from('block_sets').delete().eq('id', id!)
    await blockSetsChanged()
    toast('Profile deleted')
    openPath(nav, '/blocking')
  }
  if (!isNew && !existing) return <div className="t-bm c-muted">Loading…</div>

  return (
    <>
      <div className="page-head editor-head" style={{ alignItems: 'center' }}>
        <IBtn icon="back" label="Back" onClick={() => openPath(nav, '/blocking')} />
        <div className="title"><h1 className="t-hl">{isNew ? 'New browser profile' : name || 'Browser profile'}</h1></div>
        <div className="actions">
          {existing && <ExportButton set={existing} />}
          {!isNew && !readOnly && <IBtn icon="trash" label="Delete" onClick={remove} />}
          <Btn icon="check" disabled={readOnly} onClick={save}>Save</Btn>
        </div>
      </div>
      {!isNew && <StrictBanner what="This profile" />}
      <div className="grid report">
        <div className="col gap-16">
          <div className="card pad">
            <Field label="Name" value={name} disabled={readOnly} placeholder="Short videos, News, Anime on Pinterest…" onChange={(v) => { setName(v); setDirty(true) }} style={{ ['--label-bg' as string]: 'var(--surface-low)' }} />
          </div>
          <div className="card pad">
            <span className="t-tm">Block</span>
            <span className="t-bs c-muted">Blocked when any rule matches. Tap a rule to edit it; “And also…” narrows it, like <b>Site contains pinterest</b> and also <b>Page text contains anime</b>.</span>
            <RuleList rules={cfg.block} disabled={readOnly} onChange={(block) => set({ block })} fields={[...BROWSER_FIELDS]}
              emptyText="Add a site, a URL, a YouTube channel or category, or a keyword." />
          </div>
          <div className="card pad">
            <span className="t-tm">Never block</span>
            <span className="t-bs c-muted">Exceptions win over the rules above, like YouTube channel is @3blue1brown.</span>
            <RuleList rules={cfg.allow} disabled={readOnly} onChange={(allow) => set({ allow })} fields={[...BROWSER_FIELDS]} emptyText="No exceptions." />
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
