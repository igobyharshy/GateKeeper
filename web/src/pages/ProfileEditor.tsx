// A profile (Build 28). What it blocks, grouped the way you think of it (sites, keywords, channels,
// Reddit, apps, Reels and Shorts, advanced rules), when, and exceptions. Every change saves at once.
// A computer gets a desktop editor: the parts on the left, the one you pick edited right beside them,
// no pop-ups. A phone gets a phone editor: a list, each part opening in a sheet.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useStore } from '../store'
import { supabase } from '../supabase'
import { openPath } from '../nav'
import { AppChooser, appKinds } from '../activity/apps'
import { RuleList } from '../components/RuleEditor'
import { canTransfer, downloadProfiles } from '../components/ProfileTransfer'
import { StrictBanner, clock12, useStrict } from '../strict'
import { MoveMenu, NewProfileDialog, summary } from './Blocking'
import { DEFAULT_BLOCK_CONFIG, isPhoneApp, normalizeBlockConfig, type BlockSetConfig, type KeywordApps, type PhoneExtras } from '../../../shared/model'
import { normReddit, sameRule, type Field, type Rule } from '../../../shared/rules'
import { PHONE_BROWSERS, PHONE_SOCIAL, SECTIONS } from '../../../shared/sections'
import { inPhoneApp, openPhone } from '../phone'
import { AppMark } from '../ui/AppMark'
import { Icon, type IconName } from '../ui/Icon'
import { MoreMenu } from '../ui/Menu'
import { Btn, Dialog, Field as TextField, IBtn, Skeleton, Switch, TopBar, cx, useBack, useNarrow } from '../ui/kit'

type GroupId = 'sites' | 'keywords' | 'channels' | 'reddit' | 'apps' | 'sections' | 'advanced'
type Pane = GroupId | 'when' | 'allow'

interface GroupDef { id: GroupId; title: string; icon: IconName; noun: string; add?: string; phoneOnly?: boolean }
const GROUPS: GroupDef[] = [
  { id: 'sites', title: 'Websites', icon: 'globe', noun: 'websites', add: 'Site or page, like reddit.com or youtube.com/shorts' },
  { id: 'keywords', title: 'Keywords', icon: 'label', noun: 'keywords', add: 'A word or phrase' },
  { id: 'channels', title: 'YouTube channels', icon: 'video', noun: 'channels', add: 'Channel name or @handle' },
  { id: 'reddit', title: 'Reddit', icon: 'forum', noun: 'communities', add: 'r/community or u/user' },
  { id: 'apps', title: 'Apps', icon: 'apps', noun: 'apps' },
  { id: 'sections', title: 'Reels, Shorts and more', icon: 'video', noun: 'sections', phoneOnly: true },
  { id: 'advanced', title: 'Advanced rules', icon: 'tune', noun: 'rules' },
]
const ALL_FIELDS: Field[] = ['domain', 'url', 'title', 'page', 'ytChannel', 'ytCategory', 'reddit', 'app']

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
    case 'reddit': return { field: 'reddit', op: 'equals', value: normReddit(/^[ru]\//i.test(v) || v.includes('/') ? v : `r/${v}`) }
    default: return null
  }
}

const label = (r: Rule) => r.label || r.value
const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const hhmm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
const mins = (v: string) => { const [h, m] = v.split(':').map(Number); return (h || 0) * 60 + (m || 0) }
const preview = (rules: Rule[]) => {
  const n = rules.map(label)
  return n.length <= 2 ? n.join(', ') : `${n.slice(0, 2).join(', ')} +${n.length - 2}`
}
function daysLine(c: BlockSetConfig) {
  const all = c.days.every(Boolean)
  const wk = c.days.slice(0, 5).every(Boolean) && !c.days[5] && !c.days[6]
  const we = !c.days.slice(0, 5).some(Boolean) && c.days[5] && c.days[6]
  const d = all ? 'Every day' : wk ? 'Weekdays' : we ? 'Weekends' : c.days.map((on, i) => (on ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][i] : '')).filter(Boolean).join(', ') || 'No days'
  return `${d} · ${c.from === c.to ? 'all day' : `${clock12(c.from)}–${clock12(c.to)}`}`
}
const allowanceLine = (c: BlockSetConfig) => (c.allowanceMinutes ? `${c.allowanceMinutes} min a day, then blocked` : 'Blocked right away')

/** /blocking/browser/new: makes "New profile" and opens it, name ready to type. */
export function CreateProfile() {
  const { blockSets, blockSetsChanged, toast } = useStore()
  const [id, setId] = useState<string | null>(null)
  const started = useRef(false)
  useEffect(() => {
    if (started.current) return
    started.current = true
    const names = new Set(blockSets.map((b) => b.name))
    let name = 'New profile'
    for (let i = 2; names.has(name); i++) name = `New profile ${i}`
    void supabase.from('block_sets').insert({ name, config: DEFAULT_BLOCK_CONFIG, position: blockSets.length }).select('id').single().then(async (res) => {
      if (res.error) { toast(res.error.message); setId(''); return }
      await blockSetsChanged()
      setId((res.data as { id: string }).id)
    })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  if (id === '') return <Navigate to="/blocking" replace />
  if (id) return <Navigate to={`/blocking/browser/${id}`} replace state={{ fresh: true }} />
  return <><PhoneBar title="New profile" /><div className="skeleton" style={{ height: 240 }} /></>
}

export function ProfileEditor() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const loc = useLocation()
  const fresh = !!(loc.state as { fresh?: boolean } | null)?.fresh
  const phoneUi = useNarrow()
  const toBlocking = useBack('/blocking')
  const { blockSets, blockSetsChanged, toast, devices, loaded } = useStore()
  const { locked } = useStrict()
  const existing = blockSets.find((b) => b.id === id)
  const hasPhone = devices.some((d) => d.kind === 'android')
  const hasPc = devices.some((d) => d.kind === 'windows')
  const [cfg, setCfg] = useState<BlockSetConfig | null>(existing?.config ?? null)
  const [title, setTitle] = useState(existing?.name ?? '')
  const [pane, setPane] = useState<Pane | 'add' | null>(null)
  const base = useRef<BlockSetConfig | null>(existing?.config ?? null)
  const busy = useRef(Promise.resolve())
  const pending = useRef(0)
  const titleRef = useRef<HTMLInputElement>(null)
  // Follow changes from elsewhere (the ✕ on YouTube, the popup, another device) when nothing is pending here.
  useEffect(() => {
    if (existing && !pending.current) { setCfg(existing.config); base.current = existing.config; if (document.activeElement !== titleRef.current) setTitle(existing.name) }
  }, [existing])
  // A new profile: type its name straight away.
  const hasIt = !!existing
  useEffect(() => { if (fresh && hasIt) { titleRef.current?.focus(); titleRef.current?.select() } }, [fresh, hasIt])

  /** Saves at once (in order), keeping rules added elsewhere since this page read the profile. */
  const save = (next: BlockSetConfig, removed: Rule[] = [], rename?: string) => {
    setCfg(next)
    pending.current++
    busy.current = busy.current.then(async () => {
      try {
        let mine = next
        const freshRow = await supabase.from('block_sets').select('config').eq('id', id).single()
        if (!freshRow.error && freshRow.data?.config && base.current) {
          const now = normalizeBlockConfig(freshRow.data.config as BlockSetConfig)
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
  const rename = () => {
    if (!cfg || !existing) return
    if (!title.trim()) { setTitle(existing.name); return }
    if (title.trim() !== existing.name) save(cfg, [], title.trim())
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

  if (!existing || !cfg) return (
    <>
      <PhoneBar title={existing?.name ?? ''} />
      {loaded ? <div className="t-bm c-muted">This profile is gone.</div>
        : <><div className="t-bm c-muted">{'\u00A0'}</div><Skeleton variant="box" height="var(--skel-profile-page)" /></>}
    </>
  )

  const groups = new Map<GroupId, Rule[]>(GROUPS.map((g) => [g.id, []]))
  for (const r of cfg.block) groups.get(groupOf(r))!.push(r)
  const phone = cfg.phone ?? {}
  const count = (g: GroupId) => (g === 'sections' ? phone.sections?.length ?? 0 : groups.get(g)!.length)
  const groupLine = (g: GroupDef) => {
    if (g.id === 'sections') return (phone.sections ?? []).map((s) => SECTIONS.find((d) => d.id === s)).filter(Boolean).map((d) => `${d!.appName} ${d!.name}`).join(', ')
    const rules = groups.get(g.id)!
    if (g.id === 'sites' && phone.allSites) return rules.length ? `Every website on phones · ${preview(rules)}` : 'Every website on phones'
    return preview(rules)
  }
  const visibleGroups = GROUPS.filter((g) => !g.phoneOnly || hasPhone || count(g.id) > 0)
  const setPhone = (p: PhoneExtras) => save({ ...cfg, phone: p })
  const body = (p: Pane): ReactNode => p === 'when'
    ? <WhenBody cfg={cfg} locked={locked} hasPhone={hasPhone} onChange={(c) => save(c)} setPhone={setPhone} />
    : p === 'allow'
      ? <RuleList rules={cfg.allow} disabled={locked} onChange={(allow) => save({ ...cfg, allow }, cfg.allow.filter((r) => !allow.includes(r)))} fields={ALL_FIELDS} emptyText="Nothing is excepted." />
      : <GroupBody def={GROUPS.find((g) => g.id === p)!} cfg={cfg} rules={groups.get(p)!} locked={locked} hasPhone={hasPhone} hasPc={hasPc} profileId={id} save={save} />
  const paneTitle = (p: Pane) => (p === 'when' ? 'Schedule and limits' : p === 'allow' ? 'Never block' : GROUPS.find((g) => g.id === p)!.title)

  const nameInput = (
    <input ref={titleRef} className="title-input t-hl" value={title} aria-label="Profile name" placeholder="Profile name" disabled={locked}
      onChange={(e) => setTitle(e.target.value)} onBlur={rename}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { setTitle(existing.name); e.currentTarget.blur() } }} />
  )
  const moreMenu = (
    <MoreMenu label="More">
      {canTransfer() && <button type="button" className="menu-item" onClick={() => downloadProfiles([existing], existing.name)}><Icon name="download" />Export</button>}
      {!locked && <button type="button" className="menu-item" onClick={remove}><Icon name="trash" />Delete</button>}
    </MoreMenu>
  )
  const onSwitch = <Switch on={existing.enabled} label="On" disabled={locked && existing.enabled} onChange={setOn} />
  // Phones: the name is the top bar's title (still editable in place; S4 moves renaming into a field).
  const head = phoneUi ? (
    <>
      <TopBar back={toBlocking} title={nameInput} docTitle={existing.name} actions={<>{onSwitch}{moreMenu}</>} />
      <span className="t-bm c-muted">{existing.enabled ? summary(cfg) : 'Off'}</span>
      <StrictBanner />
    </>
  ) : (
    <>
      <div className="page-head v2 editor-head prof-head">
        <IBtn icon="back" label="Back" onClick={() => openPath(nav, '/blocking')} />
        <div className="title prof-title">
          {nameInput}
          <span className="t-bm c-muted ellipsis">{existing.enabled ? summary(cfg) : 'Off'}</span>
        </div>
        <div className="actions">
          {onSwitch}
          {moreMenu}
        </div>
      </div>
      <StrictBanner />
    </>
  )

  // A computer: the parts on the left, the one you pick edited beside them.
  if (!phoneUi) {
    const cur: Pane = (pane && pane !== 'add' ? pane : null) ?? (GROUPS.find((g) => count(g.id) > 0)?.id ?? 'sites')
    const navRow = (p: Pane, icon: IconName, t: string, sub: string, n?: number, phoneTag?: boolean) => (
      <button key={p} type="button" className={cx('pnav-row state', cur === p && 'on')} onClick={() => setPane(p)} aria-current={cur === p}>
        <Icon name={icon} />
        <span className="text"><span className="t-bl">{t}{phoneTag && <PhoneTag />}</span>{sub && <span className="t-bs c-muted ellipsis">{sub}</span>}</span>
        {n != null && n > 0 && <span className="n t-num">{n}</span>}
      </button>
    )
    return (
      <>
        {head}
        <div className="prof-split">
          <nav className="pnav card">
            <span className="pnav-label">Blocks</span>
            {visibleGroups.map((g) => navRow(g.id, g.icon, g.title, count(g.id) ? groupLine(g) : '', count(g.id), g.phoneOnly))}
            <span className="pnav-label">When</span>
            {navRow('when', 'schedule', 'Schedule and limits', `${daysLine(cfg)} · ${allowanceLine(cfg)}`)}
            <span className="pnav-label">Exceptions</span>
            {navRow('allow', 'checkCircle', 'Never block', cfg.allow.length ? preview(cfg.allow) : '', cfg.allow.length)}
          </nav>
          <section className="card pad ppane">
            <div className="card-head"><span className="t-tl">{paneTitle(cur)}</span></div>
            {body(cur)}
          </section>
        </div>
      </>
    )
  }

  // A phone: a list; each part opens in a sheet.
  const empty = cfg.block.length === 0 && !phone.sections?.length && !phone.allSites
  const shown = empty ? visibleGroups : visibleGroups.filter((g) => count(g.id) > 0 || (g.id === 'sites' && phone.allSites))
  const more = visibleGroups.filter((g) => !shown.includes(g))
  const row = (p: Pane, icon: IconName, t: string, sub: string, on = true, phoneTag = false) => (
    <button key={p} type="button" className="r click" onClick={() => setPane(p)}>
      <span className={cx('lead-icon', on && 'on')}><Icon name={icon} /></span>
      <span className="text"><span className="t-bl">{t}{phoneTag && <PhoneTag />}</span>{sub && <span className="t-bs c-muted ellipsis">{sub}</span>}</span>
      <Icon name="chevRight" className="c-faint" />
    </button>
  )
  return (
    <>
      {head}
      <section className="col gap-8">
        <h2 className="sec-label">Blocks</h2>
        <div className="rows">
          {shown.map((g) => row(g.id, g.icon, `${g.title}${count(g.id) ? ` · ${count(g.id)}` : ''}`, count(g.id) ? groupLine(g) : '', count(g.id) > 0, g.phoneOnly))}
          {more.length > 0 && (
            <button type="button" className="r click add-row" onClick={() => setPane('add')}>
              <span className="lead-icon"><Icon name="add" /></span>
              <span className="text"><span className="t-bl">Block something else</span></span>
            </button>
          )}
        </div>
        <h2 className="sec-label">When</h2>
        <div className="rows">{row('when', 'schedule', 'Schedule and limits', `${daysLine(cfg)} · ${allowanceLine(cfg)}`, false)}</div>
        <h2 className="sec-label">Exceptions</h2>
        <div className="rows">{row('allow', 'checkCircle', 'Never block', cfg.allow.length ? preview(cfg.allow) : 'Nothing', false)}</div>
      </section>
      {pane === 'add' && (
        <Dialog title="Block…" close onClose={() => setPane(null)}>
          <div className="rows flat">
            {more.map((g) => (
              <button key={g.id} type="button" className="r click" onClick={() => setPane(g.id)}>
                <span className="lead-icon on"><Icon name={g.icon} /></span>
                <span className="text"><span className="t-bl">{g.title}{g.phoneOnly && <PhoneTag />}</span></span>
                <Icon name="chevRight" className="c-faint" />
              </button>
            ))}
          </div>
        </Dialog>
      )}
      {pane && pane !== 'add' && <Dialog title={paneTitle(pane)} close onClose={() => setPane(null)} width={640}>{body(pane)}</Dialog>}
    </>
  )
}

/** A profile page's top bar while it loads (phones), so the bar is there from the first frame. */
function PhoneBar({ title }: { title: string }) {
  const back = useBack('/blocking')
  return useNarrow() ? <TopBar back={back} title={title} /> : null
}

const PhoneTag = () => <span className="phone-tag" data-tip="On phones"><Icon name="phone" size={14} /></span>

/** One group: a box to add, then the list (search, select and move, remove). */
function GroupBody({ def, cfg, rules, locked, hasPhone, hasPc, profileId, save }: {
  def: GroupDef; cfg: BlockSetConfig; rules: Rule[]; locked: boolean; hasPhone: boolean; hasPc: boolean; profileId: string
  save: (c: BlockSetConfig, removed?: Rule[]) => void
}) {
  const { blockSets, blockSetsChanged, toast } = useStore()
  const nav = useNavigate()
  const [text, setText] = useState('')
  const [note, setNote] = useState('')
  const [newFrom, setNewFrom] = useState<{ rules: Rule[]; done: () => void; copy: boolean } | null>(null)
  const others = blockSets.filter((b) => b.id !== profileId)
  const phone = cfg.phone ?? {}
  useEffect(() => { setText(''); setNote('') }, [def.id])

  const add = () => {
    const r = ruleFor(def.id, text)
    if (!r) return
    if (cfg.block.some((x) => sameRule(x, r))) { setNote('Already here.'); return }
    save({ ...cfg, block: [...cfg.block, r] })
    setText('')
    setNote('')
  }
  /** The group's rules changed (removed, edited, moved out): put them back among the others. */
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
      const there0 = await supabase.from('block_sets').select('name, config').eq('id', target).single()
      if (there0.error || !there0.data) { toast(there0.error?.message ?? 'That profile is gone.'); return }
      const there = normalizeBlockConfig(there0.data.config as BlockSetConfig)
      targetName = there0.data.name as string
      const plus = picked.filter((r) => !there.block.some((t) => sameRule(t, r)))
      if (plus.length) {
        const res = await supabase.from('block_sets').update({ config: { ...there, block: [...there.block, ...plus] } }).eq('id', target)
        if (res.error) { toast(res.error.message); return }
      }
    }
    if (!copy && !locked) setGroup(rules.filter((r) => !picked.includes(r)))
    else await blockSetsChanged()
    done()
    toast(`${copy || locked ? 'Copied' : 'Moved'} ${picked.length} to ${targetName}`)
    if (newId) nav(`/blocking/browser/${newId}`)
  }
  const bulk = (picked: Rule[], done: () => void) => <MoveMenu others={others} canMove={!locked} onPick={(t, copy) => (t === 'new' ? setNewFrom({ rules: picked, done, copy }) : sendTo(picked, t, copy, done))} />
  const newDialog = newFrom && <NewProfileDialog count={newFrom.rules.length} copy={newFrom.copy || locked} onClose={() => setNewFrom(null)}
    onCreate={(n) => { const f = newFrom; setNewFrom(null); void sendTo(f.rules, 'new', f.copy, f.done, n) }} />

  if (def.id === 'sections') {
    const secs = new Set(phone.sections ?? [])
    const flip = (sid: string) => {
      const n = new Set(secs)
      if (n.has(sid)) { if (locked) return; n.delete(sid) } else n.add(sid)
      save({ ...cfg, phone: { ...phone, sections: [...n] } })
    }
    return (
      <div className="col gap-12">
        <span className="t-bm c-muted">Closed when opened on your phone, while this profile blocks.</span>
        {[...new Set(SECTIONS.map((d) => d.appName))].map((app) => (
          <div key={app} className="col gap-8">
            <span className="t-ls c-muted">{app}</span>
            <div className="row gap-8 wrap">
              {SECTIONS.filter((d) => d.appName === app).map((d) => (
                <button key={d.id} type="button" className={cx('opt-chip state', secs.has(d.id) && 'on')} aria-pressed={secs.has(d.id)} disabled={locked && secs.has(d.id)} onClick={() => flip(d.id)}>
                  {secs.has(d.id) && <Icon name="check" size={16} />}{d.name}
                </button>
              ))}
            </div>
            {SECTIONS.filter((d) => d.appName === app && d.isHomeFeed && secs.has(d.id)).map((d) => {
              const cur = phone.feedInstead?.[d.id] ?? 'block'
              const setInstead = (v: 'block' | 'messages' | 'profile') => {
                const next = { ...(phone.feedInstead ?? {}) }
                if (v === 'block') delete next[d.id]
                else next[d.id] = v
                save({ ...cfg, phone: { ...phone, feedInstead: next } })
              }
              return (
                <div key={d.id} className="row gap-8 wrap feed-instead">
                  <span className="t-bs c-muted">Home feed:</span>
                  {(['block', 'messages', 'profile'] as const).map((v) => (
                    <button key={v} type="button" className={cx('mini-chip state', cur === v && 'on')} aria-pressed={cur === v} onClick={() => setInstead(v)}>
                      {v === 'block' ? 'Block it' : v === 'messages' ? 'Open messages' : 'Open my profile'}
                    </button>
                  ))}
                </div>
              )
            })}
          </div>
        ))}
      </div>
    )
  }
  if (def.id === 'apps') {
    const kinds = appKinds(hasPc, hasPhone)
    return (
      <div className="col gap-12">
        {rules.length > 0 && (
          <div className="rows flat app-rows">
            {rules.map((r) => (
              <div key={r.value} className="r">
                <AppMark label={label(r)} app={r.value} size={32} />
                <span className="text"><span className="t-bl ellipsis">{label(r)}</span><span className="t-bs c-muted">{isPhoneApp(r.value) ? 'Phone' : 'PC'}</span></span>
                {!locked && <IBtn icon="close" label="Remove" onClick={() => setGroup(rules.filter((x) => x !== r))} />}
              </div>
            ))}
          </div>
        )}
        {kinds.length > 0 ? (
          <AppChooser kinds={kinds} height={rules.length ? 300 : 420} exclude={new Set(rules.map((r) => r.value.toLowerCase()))}
            onPick={(a) => save({ ...cfg, block: [...cfg.block, { field: 'app', op: 'equals', value: a.app, label: a.name }] })} />
        ) : <span className="t-bm c-muted">Install Gatekeeper on your PC or phone to pick its apps.</span>}
      </div>
    )
  }
  if (def.id === 'advanced') {
    return (
      <div className="col gap-12">
        <span className="t-bm c-muted">Any field, any match, with “and also” conditions. Phones skip rules with “and” and YouTube categories.</span>
        <RuleList rules={rules} disabled={locked} fields={ALL_FIELDS} emptyText="No advanced rules." onChange={setGroup} bulk={bulk} />
        {newDialog}
      </div>
    )
  }
  return (
    <div className="col gap-12">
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
      <RuleList rules={rules} plain hideAdd disabled={locked} fields={[rules[0]?.field ?? 'domain']} emptyText={`No ${def.noun} yet.`} onChange={setGroup} bulk={bulk} />
      {def.id === 'keywords' && hasPhone && <KeywordWhere cfg={cfg} locked={locked} save={save} />}
      {newDialog}
    </div>
  )
}

/**
 * Where a profile's keywords count on phones (Build 8's "Block these keywords in", back in
 * Build 34): every supported browser and social app unless left out, and any other app you add
 * (Settings by its page title, like NopoX's title-based blocker). YouTube channel and Reddit
 * names count the same way in browsers (communities; channels only on YouTube, Build 35).
 */
function KeywordWhere({ cfg, locked, save }: { cfg: BlockSetConfig; locked: boolean; save: (c: BlockSetConfig) => void }) {
  const phone = cfg.phone ?? {}
  const k: KeywordApps = phone.keywordApps ?? {}
  const [open, setOpen] = useState<'browsers' | 'social' | 'apps' | null>(null)
  const set = (next: KeywordApps) => save({ ...cfg, phone: { ...phone, keywordApps: next } })
  const apps = k.apps ?? []
  const group = (kind: 'browsers' | 'social') => {
    const list = kind === 'browsers' ? PHONE_BROWSERS : PHONE_SOCIAL
    const on = (kind === 'browsers' ? k.browsers : k.social) !== false
    const off = new Set((kind === 'browsers' ? k.offBrowsers : k.offSocial) ?? [])
    const n = on ? list.filter(([p]) => !off.has(p)).length : 0
    const setOn = (v: boolean) => set(kind === 'browsers' ? { ...k, browsers: v } : { ...k, social: v })
    const flip = (pkg: string) => {
      const next = new Set(off)
      if (next.has(pkg)) next.delete(pkg)
      else { if (locked) return; next.add(pkg) }
      set(kind === 'browsers' ? { ...k, offBrowsers: [...next] } : { ...k, offSocial: [...next] })
    }
    return (
      <div className="kw-group">
        <div className="r kw-row">
          <button type="button" className="kw-open state" aria-expanded={open === kind} onClick={() => setOpen(open === kind ? null : kind)}>
            <Icon name={kind === 'browsers' ? 'globe' : 'group'} className="c-muted" />
            <span className="text">
              <span className="t-bl">{kind === 'browsers' ? 'Browsers' : 'Social apps'}</span>
              <span className="t-bs c-muted">{!on ? 'Off' : n === list.length ? `All ${n}` : `${n} of ${list.length}`}</span>
            </span>
            <Icon name={open === kind ? 'chevUp' : 'chevDown'} className="c-faint" />
          </button>
          <Switch on={on} disabled={locked && on} label={kind === 'browsers' ? 'Browsers' : 'Social apps'} onChange={setOn} />
        </div>
        {open === kind && (
          <div className="kw-list">
            {list.map(([pkg, name]) => {
              const sel = on && !off.has(pkg)
              return (
                <button key={pkg} type="button" className={cx('kw-app state', sel && 'on')} disabled={!on || (locked && sel)} aria-pressed={sel} onClick={() => flip(pkg)}>
                  <Icon name={sel ? 'checkBox' : 'checkBoxOff'} size={20} /><span className="ellipsis">{name}</span>
                </button>
              )
            })}
            {kind === 'browsers' && inPhoneApp() && (
              <button type="button" className="kw-app state add" onClick={() => openPhone('/phone/browsers')}><Icon name="add" size={20} />Another browser</button>
            )}
          </div>
        )}
      </div>
    )
  }
  return (
    <div className="kw-where">
      <span className="t-ls c-muted row gap-4">On your phone, look for them in<PhoneTag /></span>
      <div className="rows flat">
        {group('browsers')}
        {group('social')}
        <div className="kw-group">
          <div className="r kw-row">
            <button type="button" className="kw-open state" aria-expanded={open === 'apps'} onClick={() => setOpen(open === 'apps' ? null : 'apps')}>
              <Icon name="apps" className="c-muted" />
              <span className="text">
                <span className="t-bl">Your apps</span>
                <span className="t-bs c-muted ellipsis">{apps.length ? apps.map((a) => a.split('|')[1] ?? a).join(', ') : 'Any other app, like Settings (by page title)'}</span>
              </span>
              <Icon name={open === 'apps' ? 'chevUp' : 'chevDown'} className="c-faint" />
            </button>
          </div>
          {open === 'apps' && (
            <div className="col gap-8 kw-yours">
              {apps.map((a) => {
                const [pkg, name] = a.split('|')
                return (
                  <div key={pkg} className="r">
                    <AppMark label={name ?? pkg} app={pkg} size={28} />
                    <span className="text"><span className="t-bl ellipsis">{name ?? pkg}</span></span>
                    {!locked && <IBtn icon="close" label="Remove" onClick={() => set({ ...k, apps: apps.filter((x) => x !== a) })} />}
                  </div>
                )
              })}
              <AppChooser kinds={['phone']} height={260} exclude={new Set([...apps.map((a) => a.split('|')[0].toLowerCase()), ...PHONE_BROWSERS.map(([p]) => p), ...PHONE_SOCIAL.map(([p]) => p)])}
                onPick={(a) => set({ ...k, apps: [...apps, `${a.app}|${a.name}`] })} />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

/** Days, hours, daily allowance, and what only phones check. Strict Mode: only the stricter way. */
function WhenBody({ cfg, locked, hasPhone, onChange, setPhone }: { cfg: BlockSetConfig; locked: boolean; hasPhone: boolean; onChange: (c: BlockSetConfig) => void; setPhone: (p: PhoneExtras) => void }) {
  const allDay = cfg.from === cfg.to
  const phone = cfg.phone ?? {}
  const [wifi, setWifi] = useState('')
  const addWifi = () => { const t = wifi.trim(); if (t && !(phone.wifi ?? []).includes(t)) setPhone({ ...phone, wifi: [...(phone.wifi ?? []), t] }); setWifi('') }
  return (
    <div className="col when-body">
      <div className="col gap-12">
        <span className="t-ts">Days and hours</span>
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
            <label className="col gap-4 t-bs c-muted">From<input className="time-input" type="time" disabled={locked} value={hhmm(cfg.from)} onChange={(e) => onChange({ ...cfg, from: mins(e.target.value) })} /></label>
            <label className="col gap-4 t-bs c-muted">To<input className="time-input" type="time" disabled={locked} value={hhmm(cfg.to)} onChange={(e) => onChange({ ...cfg, to: mins(e.target.value) })} /></label>
            {cfg.from > cfg.to && <span className="t-bs c-muted" style={{ alignSelf: 'flex-end', paddingBottom: 8 }}>Overnight</span>}
          </div>
        )}
      </div>
      <div className="col gap-12">
        <span className="t-ts">Daily allowance</span>
        <div className="row gap-8 wrap">
          {[0, 15, 30, 60, 120].map((m) => (
            <button key={m} type="button" className={cx('opt-chip state', cfg.allowanceMinutes === m && 'on')} disabled={locked && m > cfg.allowanceMinutes} onClick={() => onChange({ ...cfg, allowanceMinutes: m })}>
              {cfg.allowanceMinutes === m && <Icon name="check" size={16} />}{m === 0 ? 'None' : m < 60 ? `${m} min` : `${m / 60} h`}
            </button>
          ))}
          <Stepper value={cfg.allowanceMinutes} step={5} max={1440} fmt={(v) => (v ? `${v} min` : 'None')} raiseLocked={locked} onChange={(allowanceMinutes) => onChange({ ...cfg, allowanceMinutes })} />
        </div>
        {cfg.allowanceMinutes > 0 && (
          <div className="row gap-16 wrap">
            <label className="row gap-8 t-bl">Resets at<input className="time-input" type="time" disabled={locked} value={hhmm(cfg.resetMinute)} onChange={(e) => onChange({ ...cfg, resetMinute: mins(e.target.value) })} /></label>
            <span className="row gap-8 grow">
              <span className="t-bl grow" data-tip="Only while the tab is in front and you're using the computer">Count only active time</span>
              <Switch on={cfg.activeOnly} disabled={locked} label="Count only active time" onChange={(activeOnly) => onChange({ ...cfg, activeOnly })} />
            </span>
          </div>
        )}
      </div>
      {hasPhone && (
        <div className="col gap-12">
          <span className="t-ts">On phones<PhoneTag /></span>
          <div className="row gap-12">
            <span className="t-bl grow">Opens a day</span>
            <Stepper value={phone.opens ?? 0} step={1} max={200} fmt={(v) => (v ? `${v}` : 'No limit')} lowerLocked={locked} onChange={(opens) => setPhone({ ...phone, opens })} />
          </div>
          <div className="row gap-12">
            <span className="t-bl grow">Only allow this profile's apps</span>
            <Switch on={!!phone.allowOnly} disabled={locked && !!phone.allowOnly} label="Only allow this profile's apps" onChange={(allowOnly) => setPhone({ ...phone, allowOnly })} />
          </div>
          <div className="col gap-8">
            <span className="t-bl">Only on Wi-Fi</span>
            {(phone.wifi ?? []).length > 0 && (
              <div className="row gap-8 wrap">
                {(phone.wifi ?? []).map((w) => (
                  <span key={w} className="opt-chip on">{w}{!locked && <button type="button" className="chip-x" aria-label={`Remove ${w}`} onClick={() => setPhone({ ...phone, wifi: (phone.wifi ?? []).filter((x) => x !== w) })}><Icon name="close" size={16} /></button>}</span>
                ))}
              </div>
            )}
            <form className="add-line" onSubmit={(e) => { e.preventDefault(); addWifi() }}>
              <TextField value={wifi} onChange={setWifi} placeholder="Network name (any network when empty)" />
              <Btn type="submit" kind="tonal" icon="add" disabled={!wifi.trim()}>Add</Btn>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

/** − value +; with Strict Mode on, only the stricter way. */
function Stepper({ value, step, max, fmt, onChange, lowerLocked, raiseLocked }: {
  value: number; step: number; max: number; fmt: (v: number) => string; onChange: (v: number) => void; lowerLocked?: boolean; raiseLocked?: boolean
}) {
  return (
    <div className="stepper">
      <IBtn icon="remove" label="Less" kind="tonal" disabled={value <= 0 || lowerLocked} onClick={() => onChange(Math.max(0, value - step))} />
      <span className="v">{fmt(value)}</span>
      <IBtn icon="add" label="More" kind="tonal" disabled={value >= max || raiseLocked} onClick={() => onChange(Math.min(max, value + step))} />
    </div>
  )
}
