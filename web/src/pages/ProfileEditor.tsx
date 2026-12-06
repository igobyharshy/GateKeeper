// A profile (Build 27): what it blocks, grouped the way you think of it (sites, keywords, channels,
// Reddit, apps, app sections), and when. Each group and each "when" opens in a sheet. Every change
// saves at once; there's no Save button. The same page on a computer and a phone.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useStore } from '../store'
import { supabase } from '../supabase'
import { openPath } from '../nav'
import { AppPicker } from '../activity/apps'
import { RuleList } from '../components/RuleEditor'
import { canTransfer, downloadProfiles } from '../components/ProfileTransfer'
import { StrictBanner, clock12, useStrict } from '../strict'
import { MoveMenu, NewProfileDialog, summary } from './Blocking'
import { DEFAULT_BLOCK_CONFIG, isPhoneApp, normalizeBlockConfig, type BlockSetConfig, type PhoneExtras } from '../../../shared/model'
import { normReddit, sameRule, type Field, type Rule } from '../../../shared/rules'
import { SECTIONS } from '../../../shared/phone'
import { AppMark } from '../ui/AppMark'
import { Icon, type IconName } from '../ui/Icon'
import { MoreMenu } from '../ui/Menu'
import { Btn, Dialog, Field as TextField, IBtn, Switch, cx } from '../ui/kit'

type GroupId = 'sites' | 'keywords' | 'channels' | 'reddit' | 'apps' | 'sections' | 'advanced'

interface GroupDef { id: GroupId; title: string; icon: IconName; noun: string; add?: string }
const GROUPS: GroupDef[] = [
  { id: 'sites', title: 'Websites', icon: 'globe', noun: 'site', add: 'Site or page, like reddit.com or youtube.com/shorts' },
  { id: 'keywords', title: 'Keywords', icon: 'label', noun: 'keyword', add: 'A word or phrase' },
  { id: 'channels', title: 'YouTube channels', icon: 'video', noun: 'channel', add: 'Channel name or @handle' },
  { id: 'reddit', title: 'Reddit', icon: 'forum', noun: 'community', add: 'r/community or u/user' },
  { id: 'apps', title: 'Apps', icon: 'apps', noun: 'app' },
  { id: 'sections', title: 'Reels, Shorts and more', icon: 'video', noun: 'section' },
  { id: 'advanced', title: 'Advanced rules', icon: 'tune', noun: 'rule' },
]

/** Which group a rule belongs to. Anything with "and" conditions, a regex or an unusual field is advanced. */
function groupOf(r: Rule): GroupId {
  if ((r.and ?? []).length || r.op === 'regex') return 'advanced'
  if (r.field === 'domain' || r.field === 'url') return 'sites'
  if ((r.field === 'page' || r.field === 'title' || r.field === 'any') && r.op === 'contains') return 'keywords'
  if (r.field === 'ytChannel') return 'channels'
  if (r.field === 'reddit') return 'reddit'
  if (r.field === 'app') return 'apps'
  return 'advanced'
}

/** What you typed in a group's box, as a rule. */
function ruleFor(g: GroupId, raw: string): Rule | null {
  const v = raw.trim()
  if (!v) return null
  switch (g) {
    case 'sites': {
      const bare = v.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/+$/, '')
      return bare.includes('/') ? { field: 'url', op: 'contains', value: bare } : { field: 'domain', op: 'equals', value: bare.toLowerCase() }
    }
    case 'keywords': return { field: 'page', op: 'contains', value: v }
    case 'channels': return { field: 'ytChannel', op: 'equals', value: v }
    case 'reddit': {
      const n = normReddit(/^[ru]\//i.test(v) || v.includes('/') ? v : `r/${v}`)
      return { field: 'reddit', op: 'equals', value: n }
    }
    default: return null
  }
}

const name = (r: Rule) => r.label || r.value
const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const hhmm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
const mins = (v: string) => { const [h, m] = v.split(':').map(Number); return (h || 0) * 60 + (m || 0) }
const preview = (rules: Rule[]) => {
  const names = rules.map(name)
  return names.length <= 2 ? names.join(', ') : `${names.slice(0, 2).join(', ')} +${names.length - 2}`
}

function daysLine(c: BlockSetConfig) {
  const all = c.days.every(Boolean)
  const wk = c.days.slice(0, 5).every(Boolean) && !c.days[5] && !c.days[6]
  const we = !c.days.slice(0, 5).some(Boolean) && c.days[5] && c.days[6]
  const d = all ? 'Every day' : wk ? 'Weekdays' : we ? 'Weekends' : c.days.map((on, i) => (on ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][i] : '')).filter(Boolean).join(', ') || 'No days'
  return `${d} · ${c.from === c.to ? 'all day' : `${clock12(c.from)}–${clock12(c.to)}`}`
}

type Open = { kind: 'group'; id: GroupId } | { kind: 'when' } | { kind: 'allowance' } | { kind: 'opens' } | { kind: 'wifi' } | { kind: 'allow' } | { kind: 'add' } | { kind: 'rename' }

export function ProfileEditor() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const { blockSets, blockSetsChanged, toast, devices } = useStore()
  const { locked } = useStrict()
  const existing = blockSets.find((b) => b.id === id)
  const hasPhone = devices.some((d) => d.kind === 'android')
  const hasPc = devices.some((d) => d.kind === 'windows')
  const [cfg, setCfg] = useState<BlockSetConfig | null>(existing?.config ?? null)
  const [title, setTitle] = useState(existing?.name ?? '')
  const [open, setOpen] = useState<Open | null>(null)
  const base = useRef<BlockSetConfig | null>(existing?.config ?? null)
  const busy = useRef(Promise.resolve())
  // Follow changes from elsewhere (the ✕ on YouTube, the popup, another device) when nothing is pending here.
  const pending = useRef(0)
  useEffect(() => {
    if (existing && !pending.current) { setCfg(existing.config); setTitle(existing.name); base.current = existing.config }
  }, [existing])

  /** Saves at once (in order), keeping rules added elsewhere since this page read the profile. */
  const save = (next: BlockSetConfig, removed: Rule[] = [], rename?: string) => {
    setCfg(next)
    if (rename != null) setTitle(rename)
    pending.current++
    busy.current = busy.current.then(async () => {
      try {
        let mine = next
        const fresh = await supabase.from('block_sets').select('config').eq('id', id).single()
        if (!fresh.error && fresh.data?.config && base.current) {
          const now = normalizeBlockConfig(fresh.data.config as BlockSetConfig)
          const b = base.current
          const elsewhere = (list: 'block' | 'allow') => now[list].filter((r) => !b[list].some((x) => sameRule(x, r)) && !mine[list].some((m) => sameRule(m, r)) && !removed.some((g) => sameRule(g, r)))
          mine = { ...mine, block: [...mine.block, ...elsewhere('block')], allow: [...mine.allow, ...elsewhere('allow')] }
        }
        const row: Record<string, unknown> = { config: mine }
        if (rename != null) row.name = rename.trim() || 'Profile'
        const r = await supabase.from('block_sets').update(row).eq('id', id)
        if (r.error) throw new Error(/strict/i.test(r.error.message) ? 'Strict Mode is on: things can be added, not taken out.' : r.error.message)
        base.current = mine
        setCfg(mine)
      } catch (e) {
        toast(String((e as Error).message))
        if (base.current) setCfg(base.current)
      } finally {
        pending.current--
        if (!pending.current) await blockSetsChanged()
      }
    })
  }
  const setOn = async (on: boolean) => {
    const r = await supabase.from('block_sets').update({ enabled: on }).eq('id', id)
    if (r.error) toast(locked ? 'Strict Mode is on. Unlock it to turn a profile off.' : r.error.message)
    await blockSetsChanged()
  }
  const remove = async () => {
    if (!confirm(`Delete “${title || 'this profile'}”?`)) return
    const r = await supabase.from('block_sets').delete().eq('id', id)
    if (r.error) { toast(locked ? 'Strict Mode is on. Unlock it to delete a profile.' : r.error.message); return }
    await blockSetsChanged()
    toast('Profile deleted')
    openPath(nav, '/blocking')
  }

  if (!existing || !cfg) return <div className="t-bm c-muted">{blockSets.length ? 'This profile is gone.' : 'Loading…'}</div>

  const groups = new Map<GroupId, Rule[]>(GROUPS.map((g) => [g.id, []]))
  for (const r of cfg.block) groups.get(groupOf(r))!.push(r)
  const phone = cfg.phone ?? {}
  const shown = GROUPS.filter((g) => (g.id === 'sections' ? (phone.sections?.length ?? 0) > 0 : g.id === 'sites' ? groups.get('sites')!.length > 0 || !!phone.allSites : groups.get(g.id)!.length > 0))
  const addable = GROUPS.filter((g) => !shown.includes(g) && (g.id !== 'sections' || hasPhone))
  const setPhone = (p: PhoneExtras) => save({ ...cfg, phone: p })
  const groupLine = (g: GroupDef) => {
    if (g.id === 'sections') return (phone.sections ?? []).map((s) => SECTIONS.find((d) => d.id === s)).filter(Boolean).map((d) => `${d!.appName} ${d!.name}`).join(', ')
    const rules = groups.get(g.id)!
    if (g.id === 'sites' && phone.allSites) return rules.length ? `Every website on phones · ${preview(rules)}` : 'Every website on phones'
    return preview(rules)
  }

  return (
    <>
      <div className="page-head v2 editor-head prof-head">
        <IBtn icon="back" label="Back" onClick={() => openPath(nav, '/blocking')} />
        <button type="button" className="title prof-title state" onClick={() => setOpen({ kind: 'rename' })} aria-label="Rename">
          <h1 className="t-hl ellipsis">{title || 'Profile'}</h1>
          <span className="t-bm c-muted ellipsis">{existing.enabled ? summary(cfg) : 'Off'}</span>
        </button>
        <div className="actions">
          <Switch on={existing.enabled} label="On" disabled={locked && existing.enabled} onChange={setOn} />
          <MoreMenu label="More">
            <button type="button" className="menu-item" onClick={() => setOpen({ kind: 'rename' })}><Icon name="edit" />Rename</button>
            {canTransfer() && <button type="button" className="menu-item" onClick={() => downloadProfiles([existing], existing.name)}><Icon name="download" />Export</button>}
            {!locked && <button type="button" className="menu-item" onClick={remove}><Icon name="trash" />Delete</button>}
          </MoreMenu>
        </div>
      </div>
      <StrictBanner what="This profile" />

      <div className="prof-grid">
        <section className="col gap-8">
          <h2 className="sec-label">Blocks</h2>
          <div className="rows">
            {shown.map((g) => (
              <button key={g.id} type="button" className="r click" onClick={() => setOpen({ kind: 'group', id: g.id })}>
                <span className="lead-icon on"><Icon name={g.icon} /></span>
                <span className="text">
                  <span className="t-bl">{g.title}{g.id !== 'sections' && <span className="c-muted t-bm"> · {groups.get(g.id)!.length || ''}</span>}</span>
                  <span className="t-bs c-muted ellipsis">{groupLine(g)}</span>
                </span>
                <Icon name="chevRight" className="c-faint" />
              </button>
            ))}
            {addable.length > 0 && (
              <button type="button" className="r click add-row" onClick={() => setOpen({ kind: 'add' })}>
                <span className="lead-icon"><Icon name="add" /></span>
                <span className="text"><span className="t-bl">{shown.length ? 'Block something else' : 'Add what to block'}</span></span>
              </button>
            )}
          </div>
        </section>

        <section className="col gap-8">
          <h2 className="sec-label">When</h2>
          <div className="rows">
            <button type="button" className="r click" onClick={() => setOpen({ kind: 'when' })}>
              <span className="lead-icon"><Icon name="schedule" /></span>
              <span className="text"><span className="t-bl">Days and hours</span><span className="t-bs c-muted">{daysLine(cfg)}</span></span>
              <Icon name="chevRight" className="c-faint" />
            </button>
            <button type="button" className="r click" onClick={() => setOpen({ kind: 'allowance' })}>
              <span className="lead-icon"><Icon name="hourglass" /></span>
              <span className="text"><span className="t-bl">Daily allowance</span>
                <span className="t-bs c-muted">{cfg.allowanceMinutes ? `${cfg.allowanceMinutes} min a day, then blocked` : 'None · blocked right away'}</span></span>
              <Icon name="chevRight" className="c-faint" />
            </button>
            {hasPhone && (
              <>
                <button type="button" className="r click" onClick={() => setOpen({ kind: 'opens' })}>
                  <span className="lead-icon"><Icon name="touch" /></span>
                  <span className="text"><span className="t-bl">Opens a day<PhoneTag /></span><span className="t-bs c-muted">{phone.opens ? `Blocked after ${phone.opens} opens` : 'No limit'}</span></span>
                  <Icon name="chevRight" className="c-faint" />
                </button>
                <button type="button" className="r click" onClick={() => setOpen({ kind: 'wifi' })}>
                  <span className="lead-icon"><Icon name="wifi" /></span>
                  <span className="text"><span className="t-bl">Wi-Fi<PhoneTag /></span><span className="t-bs c-muted">{phone.wifi?.length ? `Only on ${phone.wifi.join(', ')}` : 'Any network'}</span></span>
                  <Icon name="chevRight" className="c-faint" />
                </button>
              </>
            )}
          </div>

          <h2 className="sec-label">Exceptions</h2>
          <div className="rows">
            <button type="button" className="r click" onClick={() => setOpen({ kind: 'allow' })}>
              <span className="lead-icon"><Icon name="checkCircle" /></span>
              <span className="text"><span className="t-bl">Never block</span><span className="t-bs c-muted">{cfg.allow.length ? preview(cfg.allow) : 'Nothing'}</span></span>
              <Icon name="chevRight" className="c-faint" />
            </button>
            {hasPhone && (
              <div className="r">
                <span className="lead-icon"><Icon name="apps" /></span>
                <span className="text"><span className="t-bl">Only allow this profile's apps<PhoneTag /></span></span>
                <span className="end"><Switch on={!!phone.allowOnly} disabled={locked && !!phone.allowOnly} label="Only allow this profile's apps" onChange={(allowOnly) => setPhone({ ...phone, allowOnly })} /></span>
              </div>
            )}
          </div>
        </section>
      </div>

      {open?.kind === 'group' && (
        <GroupSheet def={GROUPS.find((g) => g.id === open.id)!} cfg={cfg} rules={groups.get(open.id)!} locked={locked} hasPhone={hasPhone} hasPc={hasPc} profileId={id}
          onClose={() => setOpen(null)} save={save} />
      )}
      {open?.kind === 'add' && (
        <Dialog title="Block…" close onClose={() => setOpen(null)}>
          <div className="rows flat">
            {addable.map((g) => (
              <button key={g.id} type="button" className="r click" onClick={() => setOpen({ kind: 'group', id: g.id })}>
                <span className="lead-icon on"><Icon name={g.icon} /></span>
                <span className="text"><span className="t-bl">{g.title}{g.id === 'sections' && <PhoneTag />}</span></span>
                <Icon name="chevRight" className="c-faint" />
              </button>
            ))}
          </div>
        </Dialog>
      )}
      {open?.kind === 'when' && <WhenSheet cfg={cfg} locked={locked} onClose={() => setOpen(null)} onChange={(c) => save(c)} />}
      {open?.kind === 'allowance' && <AllowanceSheet cfg={cfg} locked={locked} onClose={() => setOpen(null)} onChange={(c) => save(c)} />}
      {open?.kind === 'opens' && (
        <Dialog title="Opens a day" close onClose={() => setOpen(null)}>
          <span className="t-bm c-muted">On phones: this profile's apps are blocked after this many opens a day.</span>
          <Stepper value={phone.opens ?? 0} step={1} max={200} fmt={(v) => (v ? `${v} opens` : 'No limit')} lowerLocked={locked} onChange={(opens) => setPhone({ ...phone, opens })} />
        </Dialog>
      )}
      {open?.kind === 'wifi' && <WifiSheet list={phone.wifi ?? []} locked={locked} onClose={() => setOpen(null)} onChange={(wifi) => setPhone({ ...phone, wifi })} />}
      {open?.kind === 'allow' && (
        <Dialog title="Never block" close onClose={() => setOpen(null)} width={640}>
          <RuleList rules={cfg.allow} disabled={locked} onChange={(allow) => save({ ...cfg, allow }, cfg.allow.filter((r) => !allow.includes(r)))}
            fields={['domain', 'url', 'title', 'page', 'ytChannel', 'ytCategory', 'reddit', 'app']} emptyText="Nothing is excepted." />
        </Dialog>
      )}
      {open?.kind === 'rename' && <RenameSheet value={title} onClose={() => setOpen(null)} onSave={(n) => { setOpen(null); save(cfg, [], n) }} />}
    </>
  )
}

const PhoneTag = () => <span className="phone-tag" data-tip="On phones"><Icon name="phone" size={14} /></span>

/** One group: a box to add, then the list (search, select and move, remove). */
function GroupSheet({ def, cfg, rules, locked, hasPhone, hasPc, profileId, onClose, save }: {
  def: GroupDef; cfg: BlockSetConfig; rules: Rule[]; locked: boolean; hasPhone: boolean; hasPc: boolean; profileId: string
  onClose: () => void; save: (c: BlockSetConfig, removed?: Rule[]) => void
}) {
  const { blockSets, blockSetsChanged, toast } = useStore()
  const nav = useNavigate()
  const [text, setText] = useState('')
  const [note, setNote] = useState('')
  const [picking, setPicking] = useState(false)
  const [newFrom, setNewFrom] = useState<{ rules: Rule[]; done: () => void; copy: boolean } | null>(null)
  const others = blockSets.filter((b) => b.id !== profileId)
  const phone = cfg.phone ?? {}

  const add = () => {
    const r = ruleFor(def.id, text)
    if (!r) return
    if (cfg.block.some((x) => sameRule(x, r))) { setNote('Already here.'); return }
    save({ ...cfg, block: [...cfg.block, r] })
    setText('')
    setNote('')
  }
  /** The group's rules changed (removed, edited, moved out): put them back among the others in place. */
  const setGroup = (next: Rule[]) => {
    const gone = rules.filter((r) => !next.includes(r))
    const rest = cfg.block.filter((r) => !rules.includes(r))
    save({ ...cfg, block: [...rest, ...next] }, gone)
  }
  /** Move or copy picked rules to another profile (or a new one): added there first, then taken out here. */
  const sendTo = async (picked: Rule[], target: string, copy: boolean, done: () => void, newName?: string) => {
    let targetName = newName ?? ''
    let newId: string | null = null
    if (target === 'new') {
      const res = await supabase.from('block_sets').insert({ name: targetName, config: { ...DEFAULT_BLOCK_CONFIG, block: picked, allow: [] }, position: blockSets.length }).select('id').single()
      if (res.error) { toast(res.error.message); return }
      newId = (res.data as { id: string }).id
    } else {
      const fresh = await supabase.from('block_sets').select('name, config').eq('id', target).single()
      if (fresh.error || !fresh.data) { toast(fresh.error?.message ?? 'That profile is gone.'); return }
      const there = normalizeBlockConfig(fresh.data.config as BlockSetConfig)
      targetName = fresh.data.name as string
      const add = picked.filter((r) => !there.block.some((t) => sameRule(t, r)))
      if (add.length) {
        const res = await supabase.from('block_sets').update({ config: { ...there, block: [...there.block, ...add] } }).eq('id', target)
        if (res.error) { toast(res.error.message); return }
      }
    }
    if (!copy && !locked) setGroup(rules.filter((r) => !picked.includes(r)))
    else await blockSetsChanged()
    done()
    toast(`${copy || locked ? 'Copied' : 'Moved'} ${picked.length} to ${targetName}`)
    if (newId) nav(`/blocking/browser/${newId}`)
  }

  let body: ReactNode
  if (def.id === 'sections') {
    const secs = new Set(phone.sections ?? [])
    const flip = (sid: string) => {
      const n = new Set(secs)
      if (n.has(sid)) { if (locked) return; n.delete(sid) } else n.add(sid)
      save({ ...cfg, phone: { ...phone, sections: [...n] } })
    }
    body = (
      <>
        <span className="t-bm c-muted">Closed when opened on your phone, while this profile blocks.</span>
        {[...new Set(SECTIONS.map((d) => d.appName))].map((app) => (
          <div key={app} className="col gap-4">
            <span className="t-ls c-muted">{app}</span>
            <div className="row gap-8 wrap">
              {SECTIONS.filter((d) => d.appName === app).map((d) => (
                <button key={d.id} type="button" className={cx('opt-chip state', secs.has(d.id) && 'on')} aria-pressed={secs.has(d.id)} disabled={locked && secs.has(d.id)} onClick={() => flip(d.id)}>
                  {secs.has(d.id) && <Icon name="check" size={16} />}{d.name}
                </button>
              ))}
            </div>
          </div>
        ))}
      </>
    )
  } else if (def.id === 'apps') {
    body = (
      <>
        {rules.length === 0 ? <span className="t-bm c-muted">No apps yet.</span> : (
          <div className="rows flat">
            {rules.map((r) => (
              <div key={r.value} className="r">
                <AppMark label={name(r)} app={r.value} size={32} />
                <span className="text"><span className="t-bl ellipsis">{name(r)}</span><span className="t-bs c-muted">{isPhoneApp(r.value) ? 'Phone' : 'PC'}</span></span>
                {!locked && <IBtn icon="close" label="Remove" onClick={() => setGroup(rules.filter((x) => x !== r))} />}
              </div>
            ))}
          </div>
        )}
        {(hasPhone || hasPc) && <Btn kind="tonal" icon="add" onClick={() => setPicking(true)}>Add an app</Btn>}
        {picking && <AppPicker title="Add an app" kinds={[...(hasPhone ? ['phone' as const] : []), ...(hasPc ? ['pc' as const] : [])]}
          exclude={new Set(rules.map((r) => r.value.toLowerCase()))} onClose={() => setPicking(false)}
          onPick={(a) => { setPicking(false); save({ ...cfg, block: [...cfg.block, { field: 'app', op: 'equals', value: a.app, label: a.name }] }) }} />}
      </>
    )
  } else if (def.id === 'advanced') {
    const fields: Field[] = ['domain', 'url', 'title', 'page', 'ytChannel', 'ytCategory', 'reddit', 'app']
    body = (
      <>
        <span className="t-bm c-muted">Any field, any match, with “and also” conditions. Phones skip rules with “and” and YouTube categories.</span>
        <RuleList rules={rules} disabled={locked} fields={fields} emptyText="No advanced rules." onChange={(next) => {
          // New rules typed here stay advanced only if they need to; the rest land in their own group, which is fine.
          setGroup(next)
        }} bulk={others.length || !locked ? (picked, done) => <MoveMenu others={others} canMove={!locked} onPick={(t, copy) => (t === 'new' ? setNewFrom({ rules: picked, done, copy }) : sendTo(picked, t, copy, done))} /> : undefined} />
      </>
    )
  } else {
    body = (
      <>
        <form className="add-line" onSubmit={(e) => { e.preventDefault(); add() }}>
          <TextField value={text} onChange={(v) => { setText(v); setNote('') }} placeholder={def.add} autoFocus={rules.length === 0} />
          <Btn type="submit" icon="add" disabled={!text.trim()}>Add</Btn>
        </form>
        {note && <span className="field-help">{note}</span>}
        {def.id === 'sites' && hasPhone && (
          <div className="row gap-12 all-sites">
            <span className="t-bl grow">Every website<PhoneTag /></span>
            <Switch on={!!phone.allSites} disabled={locked && !!phone.allSites} label="Every website on phones" onChange={(allSites) => save({ ...cfg, phone: { ...phone, allSites } })} />
          </div>
        )}
        <RuleList rules={rules} plain hideAdd disabled={locked} fields={[rules[0]?.field ?? 'domain']} emptyText={`No ${def.noun === 'community' ? 'communities' : `${def.noun}s`} yet.`}
          onChange={setGroup}
          bulk={(picked, done) => <MoveMenu others={others} canMove={!locked} onPick={(t, copy) => (t === 'new' ? setNewFrom({ rules: picked, done, copy }) : sendTo(picked, t, copy, done))} />} />
      </>
    )
  }

  return (
    <Dialog title={def.title} close onClose={onClose} width={640} className="group-sheet">
      {body}
      {newFrom && <NewProfileDialog count={newFrom.rules.length} copy={newFrom.copy || locked} onClose={() => setNewFrom(null)}
        onCreate={(n) => { const f = newFrom; setNewFrom(null); void sendTo(f.rules, 'new', f.copy, f.done, n) }} />}
    </Dialog>
  )
}

function WhenSheet({ cfg, locked, onClose, onChange }: { cfg: BlockSetConfig; locked: boolean; onClose: () => void; onChange: (c: BlockSetConfig) => void }) {
  const allDay = cfg.from === cfg.to
  return (
    <Dialog title="Days and hours" close onClose={onClose}>
      {locked && <span className="t-bs c-muted">Strict Mode is on: you can add days and hours, not take them away.</span>}
      <div className="days">
        {DAYS.map((d, i) => (
          <button key={i} type="button" className={cx(cfg.days[i] && 'on')} disabled={locked && cfg.days[i]} onClick={() => onChange({ ...cfg, days: cfg.days.map((x, j) => (j === i ? !x : x)) })}>{d}</button>
        ))}
      </div>
      <div className="row gap-12">
        <span className="t-bl grow">All day</span>
        <Switch on={allDay} label="All day" disabled={locked && allDay} onChange={(v) => onChange(v ? { ...cfg, from: 0, to: 0 } : { ...cfg, from: 9 * 60, to: 18 * 60 })} />
      </div>
      {!allDay && (
        <div className="row gap-12 wrap">
          <label className="col gap-4 t-bs c-muted grow">From<input className="time-input" type="time" disabled={locked} value={hhmm(cfg.from)} onChange={(e) => onChange({ ...cfg, from: mins(e.target.value) })} /></label>
          <label className="col gap-4 t-bs c-muted grow">To<input className="time-input" type="time" disabled={locked} value={hhmm(cfg.to)} onChange={(e) => onChange({ ...cfg, to: mins(e.target.value) })} /></label>
        </div>
      )}
      {!allDay && cfg.from > cfg.to && <span className="t-bs c-muted">Overnight, into the next day.</span>}
    </Dialog>
  )
}

function AllowanceSheet({ cfg, locked, onClose, onChange }: { cfg: BlockSetConfig; locked: boolean; onClose: () => void; onChange: (c: BlockSetConfig) => void }) {
  const set = (allowanceMinutes: number) => onChange({ ...cfg, allowanceMinutes })
  return (
    <Dialog title="Daily allowance" close onClose={onClose}>
      <span className="t-bm c-muted">Time you get each day before this profile blocks. Counted on each device.</span>
      <div className="row gap-8 wrap">
        {[0, 15, 30, 60, 120].map((m) => (
          <button key={m} type="button" className={cx('opt-chip state', cfg.allowanceMinutes === m && 'on')} disabled={locked && m > cfg.allowanceMinutes} onClick={() => set(m)}>
            {cfg.allowanceMinutes === m && <Icon name="check" size={16} />}{m === 0 ? 'None' : m < 60 ? `${m} min` : `${m / 60} h`}
          </button>
        ))}
      </div>
      <Stepper value={cfg.allowanceMinutes} step={5} max={1440} fmt={(v) => (v ? `${v} min` : 'None')} raiseLocked={locked} onChange={set} />
      {cfg.allowanceMinutes > 0 && (
        <>
          <label className="row gap-12 t-bl">
            <span className="grow">Resets at</span>
            <input className="time-input" type="time" disabled={locked} value={hhmm(cfg.resetMinute)} onChange={(e) => onChange({ ...cfg, resetMinute: mins(e.target.value) })} />
          </label>
          <div className="row gap-12">
            <span className="t-bl grow" data-tip="Only while the tab is in front and you're using the computer">Count only active time</span>
            <Switch on={cfg.activeOnly} disabled={locked} label="Count only active time" onChange={(activeOnly) => onChange({ ...cfg, activeOnly })} />
          </div>
        </>
      )}
    </Dialog>
  )
}

/** − value +; with Strict Mode on, only the stricter way. */
function Stepper({ value, step, max, fmt, onChange, lowerLocked, raiseLocked }: {
  value: number; step: number; max: number; fmt: (v: number) => string; onChange: (v: number) => void; lowerLocked?: boolean; raiseLocked?: boolean
}) {
  return (
    <div className="stepper big">
      <IBtn icon="remove" label="Less" kind="tonal" disabled={value <= 0 || lowerLocked} onClick={() => onChange(Math.max(0, value - step))} />
      <span className="v">{fmt(value)}</span>
      <IBtn icon="add" label="More" kind="tonal" disabled={value >= max || raiseLocked} onClick={() => onChange(Math.min(max, value + step))} />
    </div>
  )
}

function WifiSheet({ list, locked, onClose, onChange }: { list: string[]; locked: boolean; onClose: () => void; onChange: (l: string[]) => void }) {
  const [v, setV] = useState('')
  const add = () => { const t = v.trim(); if (t && !list.includes(t)) onChange([...list, t]); setV('') }
  return (
    <Dialog title="Wi-Fi" close onClose={onClose}>
      <span className="t-bm c-muted">On phones: block only while connected to one of these networks. Empty = any network.</span>
      <form className="add-line" onSubmit={(e) => { e.preventDefault(); add() }}>
        <TextField value={v} onChange={setV} placeholder="Network name" />
        <Btn type="submit" icon="add" disabled={!v.trim()}>Add</Btn>
      </form>
      <div className="rows flat">
        {list.map((w) => (
          <div key={w} className="r">
            <Icon name="wifi" className="c-muted" />
            <span className="text"><span className="t-bl">{w}</span></span>
            {!locked && <IBtn icon="close" label="Remove" onClick={() => onChange(list.filter((x) => x !== w))} />}
          </div>
        ))}
      </div>
    </Dialog>
  )
}

function RenameSheet({ value, onClose, onSave }: { value: string; onClose: () => void; onSave: (v: string) => void }) {
  const [v, setV] = useState(value)
  return (
    <Dialog title="Rename" onClose={onClose} width={420} actions={<><Btn kind="text" onClick={onClose}>Cancel</Btn><Btn disabled={!v.trim()} onClick={() => onSave(v.trim())}>Save</Btn></>}>
      <TextField label="Name" value={v} onChange={setV} autoFocus onKeyDown={(e) => e.key === 'Enter' && v.trim() && onSave(v.trim())} />
    </Dialog>
  )
}

/** New profile: a name, then straight into the profile. Two steps. */
export function NewProfileSheet({ onClose }: { onClose: () => void }) {
  const { blockSets, blockSetsChanged, toast } = useStore()
  const nav = useNavigate()
  const [v, setV] = useState('')
  const [busy, setBusy] = useState(false)
  const ideas = useMemo(() => ['Social media', 'Work hours', 'Late night', 'Games', 'YouTube rabbit holes'].filter((n) => !blockSets.some((b) => b.name === n)).slice(0, 4), [blockSets])
  const create = async (n: string) => {
    if (!n.trim() || busy) return
    setBusy(true)
    const res = await supabase.from('block_sets').insert({ name: n.trim(), config: DEFAULT_BLOCK_CONFIG, position: blockSets.length }).select('id').single()
    if (res.error) { toast(res.error.message); setBusy(false); return }
    await blockSetsChanged()
    onClose()
    nav(`/blocking/browser/${(res.data as { id: string }).id}`)
  }
  return (
    <Dialog title="New profile" onClose={onClose} width={440} actions={<><Btn kind="text" onClick={onClose}>Cancel</Btn><Btn disabled={!v.trim() || busy} onClick={() => create(v)}>Create</Btn></>}>
      <TextField label="Name" value={v} onChange={setV} autoFocus onKeyDown={(e) => e.key === 'Enter' && create(v)} />
      {ideas.length > 0 && <div className="row gap-8 wrap">{ideas.map((n) => <button key={n} type="button" className="opt-chip state" onClick={() => create(n)}>{n}</button>)}</div>}
    </Dialog>
  )
}
