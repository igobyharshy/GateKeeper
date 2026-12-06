// Browser profiles (block sets) for the extension in Chrome, Edge, Firefox and other browsers.
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useStore } from '../store'
import { openPath } from '../nav'
import { supabase } from '../supabase'
import { AppPicker } from '../activity/apps'
import { RuleList } from '../components/RuleEditor'
import { ExportButton } from '../components/ProfileTransfer'
import { StrictBanner, clock12, useStrict } from '../strict'
import { DEFAULT_BLOCK_CONFIG, normalizeBlockConfig, type BlockSetConfig, type PhoneExtras } from '../../../shared/model'
import { SECTIONS } from '../../../shared/phone'
import { sameRule, type Rule } from '../../../shared/rules'
import { Icon } from '../ui/Icon'
import { Btn, Dialog, Field, IBtn, Switch, cx, useEsc } from '../ui/kit'

type List = 'block' | 'allow'

// Every rule applies everywhere it can: app rules on Windows (an exe) or Android (a package name);
// sites, keywords, channels and communities in every browser and on phones.
const BROWSER_FIELDS = ['domain', 'url', 'title', 'page', 'ytChannel', 'ytCategory', 'reddit', 'app'] as const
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

/** "30 min a day · weekdays · 9 AM–6 PM", or "Always" when nothing narrows it. */
export function shortSummary(c: BlockSetConfig): string {
  const parts: string[] = [c.allowanceMinutes > 0 ? `${c.allowanceMinutes} min a day` : 'Always']
  const weekdays = c.days.slice(0, 5).every(Boolean) && !c.days[5] && !c.days[6]
  if (!c.days.every(Boolean)) parts.push(weekdays ? 'weekdays' : `${c.days.filter(Boolean).length} days a week`)
  if (c.from !== c.to) parts.push(`${clock12(c.from)}–${clock12(c.to)}`)
  return parts.join(' · ')
}

export function BlockSetEditor() {
  const { id } = useParams()
  const { blockSets, blockSetsChanged, toast, devices } = useStore()
  const nav = useNavigate()
  const hasPhone = devices.some((d) => d.kind === 'android')
  const appKinds: ('pc' | 'phone')[] = [...(devices.some((d) => d.kind === 'windows') ? ['pc' as const] : []), ...(hasPhone ? ['phone' as const] : [])]
  const { locked } = useStrict()
  const existing = blockSets.find((b) => b.id === id)
  const isNew = id === 'new'
  const [name, setName] = useState(existing?.name ?? '')
  const [cfg, setCfg] = useState<BlockSetConfig>(existing?.config ?? DEFAULT_BLOCK_CONFIG)
  const [dirty, setDirty] = useState(false)
  const [picking, setPicking] = useState(false)
  // What the editor started from, to keep rules added elsewhere (YouTube ✕, popup, import) on Save.
  const [base, setBase] = useState<BlockSetConfig | null>(existing?.config ?? null)
  useEffect(() => {
    if (existing && !dirty) { setName(existing.name); setCfg(existing.config); setBase(existing.config) }
  }, [existing, dirty])

  // New block sets only add blocking, so they never need unlocking.
  const readOnly = !isNew && locked
  const set = (patch: Partial<BlockSetConfig>) => { setCfg({ ...cfg, ...patch }); setDirty(true) }
  const trim = (rs: BlockSetConfig['block']) => rs.map((r) => ({ ...r, value: r.value.trim(), and: (r.and ?? []).map((a) => ({ ...a, value: a.value.trim() })).filter((a) => a.value) })).filter((r) => r.value)

  /** Writes this profile (keeping rules added elsewhere since it opened). Returns false on an error. */
  const persist = async (c: BlockSetConfig, gone: Rule[] = []): Promise<boolean> => {
    let mine: BlockSetConfig = { ...c, block: trim(c.block), allow: trim(c.allow) }
    if (!isNew) {
      // Someone may have added rules since this editor opened (the ✕ on YouTube, the popup, an
      // import). Keep those, unless you removed them here; saving never wipes the list.
      const fresh = await supabase.from('block_sets').select('config').eq('id', id!).single()
      if (!fresh.error && fresh.data?.config && base) {
        const now = normalizeBlockConfig(fresh.data.config as BlockSetConfig)
        const addedElsewhere = (list: List) => now[list].filter((r) => !base[list].some((b) => sameRule(b, r)) && !mine[list].some((m) => sameRule(m, r)) && !gone.some((g) => sameRule(g, r)))
        mine = { ...mine, block: [...mine.block, ...addedElsewhere('block')], allow: [...mine.allow, ...addedElsewhere('allow')] }
      }
    }
    const row = { name: name.trim() || 'Browser profile', config: mine }
    const res = isNew ? await supabase.from('block_sets').insert({ ...row, position: blockSets.length }) : await supabase.from('block_sets').update(row).eq('id', id!)
    if (res.error) { toast(/strict/i.test(res.error.message) ? 'Strict Mode is on. Unlock it to remove rules from this profile.' : res.error.message); return false }
    setCfg(mine); setBase(mine); setDirty(false)
    await blockSetsChanged()
    return true
  }
  const save = async () => {
    if (!(await persist(cfg))) return
    toast('Saved. Blocking now in this browser, within a minute in the others.')
    openPath(nav, '/blocking')
  }

  /**
   * Moves (or copies) picked rules to another profile, or to a new one that gets its own days,
   * hours and allowance. The rules are added there first, then taken out here, so a failure never
   * loses them. Moving saves this profile too (with your other edits).
   */
  const [newFrom, setNewFrom] = useState<{ rules: Rule[]; list: List; copy: boolean; done: () => void } | null>(null)
  const sendTo = async (rules: Rule[], list: List, target: string, copy: boolean, done: () => void, newName?: string) => {
    let targetName = newName ?? ''
    let newId: string | null = null
    if (target === 'new') {
      const config: BlockSetConfig = { ...DEFAULT_BLOCK_CONFIG, block: [], allow: [], [list]: rules }
      const res = await supabase.from('block_sets').insert({ name: targetName, config, position: blockSets.length }).select('id').single()
      if (res.error) { toast(res.error.message); return }
      newId = (res.data as { id: string }).id
    } else {
      const fresh = await supabase.from('block_sets').select('name, config').eq('id', target).single()
      if (fresh.error || !fresh.data) { toast(fresh.error?.message ?? 'That profile is gone.'); return }
      const there = normalizeBlockConfig(fresh.data.config as BlockSetConfig)
      targetName = fresh.data.name as string
      const add = rules.filter((r) => !there[list].some((t) => sameRule(t, r)))
      if (add.length) {
        const res = await supabase.from('block_sets').update({ config: { ...there, [list]: [...there[list], ...add] } }).eq('id', target)
        if (res.error) { toast(res.error.message); return }
      }
    }
    if (!copy) {
      const left = { ...cfg, [list]: cfg[list].filter((r) => !rules.some((m) => sameRule(m, r))) }
      if (!(await persist(left, rules))) { await blockSetsChanged(); return }
    } else await blockSetsChanged()
    done()
    const n = `${rules.length} rule${rules.length === 1 ? '' : 's'}`
    toast(`${copy ? 'Copied' : 'Moved'} ${n} to ${targetName}${newId ? '. Set its days, hours and allowance here.' : ''}`)
    if (newId) nav(`/blocking/browser/${newId}`)
  }
  const others = blockSets.filter((b) => b.id !== id)
  const bulkFor = (list: List) => isNew ? undefined : (picked: Rule[], done: () => void) => (
    <MoveMenu others={others} canMove={!readOnly} onPick={(target, copy) => target === 'new' ? setNewFrom({ rules: picked, list, copy, done }) : sendTo(picked, list, target, copy, done)} />
  )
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
      <div className="page-head v2 editor-head">
        <IBtn icon="back" label="Back" onClick={() => openPath(nav, '/blocking')} />
        <div className="title"><h1 className="t-hl">{isNew ? 'New profile' : name || 'Profile'}</h1></div>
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
            <Field label="Name" value={name} disabled={readOnly} onChange={(v) => { setName(v); setDirty(true) }} style={{ ['--label-bg' as string]: 'var(--surface-low)' }} />
          </div>
          <div className="card pad">
            <div className="card-head"><span className="t-tm">Block</span>{(!readOnly || isNew) && appKinds.length ? <Btn kind="text" icon="add" onClick={() => setPicking(true)}>Add an app</Btn> : null}</div>
            <RuleList rules={cfg.block} disabled={readOnly} onChange={(block) => set({ block })} fields={[...BROWSER_FIELDS]} bulk={bulkFor('block')}
              emptyText="Nothing yet." />
          </div>
          <div className="card pad">
            <span className="t-tm">Never block</span>
            <RuleList rules={cfg.allow} disabled={readOnly} onChange={(allow) => set({ allow })} fields={[...BROWSER_FIELDS]} bulk={bulkFor('allow')} emptyText="No exceptions." />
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
            <span className="t-bs c-muted">{cfg.from === cfg.to ? 'All day' : `${clock12(cfg.from)} to ${clock12(cfg.to)}${cfg.from > cfg.to ? ', overnight' : ''}`}</span>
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
            <span className="t-bs c-muted">{cfg.allowanceMinutes ? `Then blocked until ${clock12(cfg.resetMinute)}` : 'Blocked right away'}</span>
            <div className="row gap-12">
              <div className="col grow"><span className="t-bl" data-tip="Only while the tab is in front and you're using the computer">Count only active time</span></div>
              <Switch on={cfg.activeOnly} disabled={readOnly} label="Count only active time" onChange={(activeOnly) => set({ activeOnly })} />
            </div>
          </div>
          {(hasPhone || cfg.phone) && <PhoneCard p={cfg.phone ?? {}} disabled={readOnly} onChange={(phone) => set({ phone })} />}
        </div>
      </div>
      {picking && <AppPicker title="Add an app" kinds={appKinds} exclude={new Set(cfg.block.filter((r) => r.field === 'app').map((r) => r.value.toLowerCase()))}
        onClose={() => setPicking(false)} onPick={(a) => { setPicking(false); set({ block: [...cfg.block, { field: 'app', op: 'equals', value: a.app, label: a.name }] }) }} />}
      {newFrom && <NewProfileDialog count={newFrom.rules.length} copy={newFrom.copy} onClose={() => setNewFrom(null)}
        onCreate={(n) => { const f = newFrom; setNewFrom(null); void sendTo(f.rules, f.list, 'new', f.copy, f.done, n) }} />}
    </>
  )
}

/** "Move to…" for picked rules: another profile or a new one; Copy keeps them here too (the only choice while Strict Mode is locked). */
function MoveMenu({ others, canMove, onPick }: { others: { id: string; name: string; config: BlockSetConfig }[]; canMove: boolean; onPick: (target: string, copy: boolean) => void }) {
  const [open, setOpen] = useState(false)
  const [copy, setCopy] = useState(!canMove)
  const box = useRef<HTMLDivElement>(null)
  useEsc(() => setOpen(false), open)
  useEffect(() => {
    if (!open) return
    const out = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', out, true)
    return () => document.removeEventListener('pointerdown', out, true)
  }, [open])
  const go = (t: string) => { setOpen(false); onPick(t, copy || !canMove) }
  return (
    <div className="pop-wrap" ref={box}>
      <Btn kind="tonal" icon={copy ? 'copy' : 'move'} onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="menu">{copy ? 'Copy to…' : 'Move to…'}</Btn>
      {open && (
        <div className="menu" role="menu">
          <div className="move-mode">
            <button type="button" className={cx('state', !copy && 'on')} disabled={!canMove} title={canMove ? undefined : 'Strict Mode is on: rules can be copied, not taken out'} onClick={() => setCopy(false)}><Icon name="move" size={18} />Move</button>
            <button type="button" className={cx('state', copy && 'on')} onClick={() => setCopy(true)}><Icon name="copy" size={18} />Copy</button>
          </div>
          <span className="menu-label">{copy ? 'COPY TO' : 'MOVE TO'}</span>
          {others.map((b) => (
            <button key={b.id} type="button" role="menuitem" className="menu-item two" onClick={() => go(b.id)}>
              <Icon name="web" />
              <span className="text"><span className="ellipsis">{b.name}</span><span className="t-bs c-muted ellipsis">{b.config.block.length} rule{b.config.block.length === 1 ? "" : "s"} · {summary(b.config)}</span></span>
            </button>
          ))}
          <button type="button" role="menuitem" className="menu-item two" onClick={() => go('new')}>
            <Icon name="add" />
            <span className="text"><span>New profile…</span><span className="t-bs c-muted">With its own days, hours and allowance</span></span>
          </button>
        </div>
      )}
    </div>
  )
}

function NewProfileDialog({ count, copy, onClose, onCreate }: { count: number; copy: boolean; onClose: () => void; onCreate: (name: string) => void }) {
  const [n, setN] = useState('')
  const ok = n.trim().length > 0
  return (
    <Dialog title="New browser profile" onClose={onClose}
      actions={<><Btn kind="text" onClick={onClose}>Cancel</Btn><Btn icon={copy ? 'copy' : 'move'} disabled={!ok} onClick={() => onCreate(n.trim())}>{copy ? 'Copy' : 'Move'} {count} rule{count === 1 ? '' : 's'}</Btn></>}>
      <span className="t-bm c-muted">The new profile starts blocked all day, every day. You can change that right after.</span>
      <Field label="Name" value={n} autoFocus placeholder="Reddit at night, Work hours…" onChange={setN} onKeyDown={(e) => e.key === 'Enter' && ok && onCreate(n.trim())} style={{ ['--label-bg' as string]: 'var(--surface-high)' }} />
    </Dialog>
  )
}

const hhmm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
const mins = (v: string) => { const [h, m] = v.split(':').map(Number); return (h || 0) * 60 + (m || 0) }

/** What only phones do with a profile: app sections, every website, opens a day, Wi-Fi, allow-only. */
function PhoneCard({ p, onChange, disabled }: { p: PhoneExtras; onChange: (p: PhoneExtras) => void; disabled?: boolean }) {
  const secs = new Set(p.sections ?? [])
  const apps = [...new Set(SECTIONS.map((d) => d.appName))]
  const [wifi, setWifi] = useState('')
  const flip = (id: string) => { const n = new Set(secs); if (n.has(id)) n.delete(id); else n.add(id); onChange({ ...p, sections: [...n] }) }
  const addWifi = () => { const v = wifi.trim(); if (v && !(p.wifi ?? []).includes(v)) onChange({ ...p, wifi: [...(p.wifi ?? []), v] }); setWifi('') }
  return (
    <div className="card pad">
      <div className="card-head"><span className="t-tm">On the phone</span><Icon name="phone" className="c-faint" /></div>
      <div className="col gap-12">
        {apps.map((app) => (
          <div key={app} className="col gap-4">
            <span className="t-bs c-muted">{app}</span>
            <div className="row gap-8 wrap">
              {SECTIONS.filter((d) => d.appName === app).map((d) => (
                <button key={d.id} type="button" className={cx('opt-chip state', secs.has(d.id) && 'on')} aria-pressed={secs.has(d.id)} disabled={disabled} onClick={() => flip(d.id)}>
                  {secs.has(d.id) && <Icon name="check" size={16} />}{d.name}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="row gap-12">
        <span className="t-bl grow">Every website</span>
        <Switch on={!!p.allSites} disabled={disabled} label="Every website" onChange={(allSites) => onChange({ ...p, allSites })} />
      </div>
      <div className="row gap-12">
        <span className="t-bl grow" data-tip="Block every phone app except the ones in this profile">Only allow this profile's apps</span>
        <Switch on={!!p.allowOnly} disabled={disabled} label="Only allow this profile's apps" onChange={(allowOnly) => onChange({ ...p, allowOnly })} />
      </div>
      <div className="row gap-12 wrap">
        <span className="t-bl grow">Opens a day</span>
        <div className="stepper">
          <IBtn icon="remove" label="Fewer" kind="tonal" disabled={disabled} onClick={() => onChange({ ...p, opens: Math.max(0, (p.opens ?? 0) - 1) })} />
          <span className="v">{p.opens ? p.opens : 'Any'}</span>
          <IBtn icon="add" label="More" kind="tonal" disabled={disabled} onClick={() => onChange({ ...p, opens: Math.min(200, (p.opens ?? 0) + 1) })} />
        </div>
      </div>
      <div className="col gap-8">
        <span className="t-bl">Only on Wi-Fi</span>
        {(p.wifi ?? []).length > 0 && (
          <div className="row gap-8 wrap">
            {(p.wifi ?? []).map((w) => <span key={w} className="opt-chip on">{w}<button type="button" className="ibtn sm" aria-label={`Remove ${w}`} disabled={disabled} onClick={() => onChange({ ...p, wifi: (p.wifi ?? []).filter((x) => x !== w) })}><Icon name="close" size={16} /></button></span>)}
          </div>
        )}
        <Field label="Network name" value={wifi} disabled={disabled} onChange={setWifi} sm onKeyDown={(e) => e.key === 'Enter' && addWifi()} />
      </div>
    </div>
  )
}
