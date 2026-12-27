// A profile (Build 28). What it blocks, grouped the way you think of it (sites, keywords, channels,
// Reddit, apps, Reels and Shorts, advanced rules), when, and exceptions. Every change saves at once.
// A computer gets a desktop editor: the parts on the left, the one you pick edited right beside them,
// no pop-ups. A phone gets a phone editor: a list, each part opening in a sheet.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { useStore } from '../store'
import { supabase } from '../supabase'
import { openPath } from '../nav'
import { AppChooser, appKinds } from '../activity/apps'
import { RuleList } from '../components/RuleEditor'
import { canTransfer, downloadProfiles } from '../components/ProfileTransfer'
import { OtherLockNote, StrictBanner, useLock } from '../strict'
import { LOCK_WHY } from '../strictLock'
import { MoveMenu, NewProfileDialog } from './Blocking'
import { DEFAULT_BLOCK_CONFIG, isPhoneApp, normalizeBlockConfig, type BlockSetConfig, type KeywordApps, type PhoneExtras } from '../../../shared/model'
import { normReddit, sameRule, type Field, type Rule } from '../../../shared/rules'
import { PHONE_BROWSERS, PHONE_SOCIAL, SECTIONS } from '../../../shared/sections'
import { inPhoneApp, openPhone } from '../phone'
import { AppMark } from '../ui/AppMark'
import { Icon, type IconName } from '../ui/Icon'
import { MoreMenu } from '../ui/Menu'
import { ValueInput } from '../settings/categories/ValueInput'
import { Btn, Confirm, Dialog, Field as TextField, IBtn, Select, Pane as DetailPane, Skeleton, Switch, TopBar, cx, useBack, useNarrow } from '../ui/kit'
import { TimeField } from '../ui/TimeField'
import { archivePatch, isArchived, pauseNeeded, profileLine, restorePatch, whenLine } from '../../../shared/profiles'
import { usePauseSetting } from '../blocking/prefs'
import { DayPick, FormRow, HoursPick, SwitchLine, spanWords } from '../blocking/DeskForm'
import { ProfileHeader } from '../blocking/ProfileHeader'
import { PauseScreen } from '../blocking/PauseScreen'
import { MoveView } from '../blocking/MoveView'
import { saveError } from '../blocking/useProfileActions'
import { ProfileDevices, choosable, devicesLine } from '../blocking/ProfileDevices'

type GroupId = 'sites' | 'keywords' | 'channels' | 'reddit' | 'apps' | 'sections' | 'advanced'
type Pane = GroupId | 'when' | 'allow' | 'devices'

interface GroupDef { id: GroupId; title: string; icon: IconName; noun: string; add?: string; phoneOnly?: boolean
  /** Moved to Hide distractions on the Blocking page: listed only in a profile that still has some, so they can be removed. */
  retired?: boolean }
const GROUPS: GroupDef[] = [
  { id: 'sites', title: 'Websites', icon: 'globe', noun: 'websites', add: 'Site or page, like reddit.com' },
  { id: 'keywords', title: 'Keywords', icon: 'label', noun: 'keywords', add: 'A word or phrase' },
  { id: 'channels', title: 'YouTube channels', icon: 'video', noun: 'channels', add: 'Channel name or @handle' },
  { id: 'reddit', title: 'Subreddits', icon: 'forum', noun: 'subreddits', add: 'Subreddit, like r/AskReddit' },
  { id: 'apps', title: 'Apps', icon: 'apps', noun: 'apps' },
  { id: 'sections', title: 'Reels, Shorts and more', icon: 'video', noun: 'sections', phoneOnly: true, retired: true },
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
const preview = (rules: Rule[]) => {
  const n = rules.map(label)
  return n.length <= 2 ? n.join(', ') : `${n.slice(0, 2).join(', ')} +${n.length - 2}`
}

/**
 * /blocking/browser/new: a draft on every device. Nothing is made until something is added, so a stray
 * click or tap leaves no empty profile behind; the first rule makes it, on.
 */
export function CreateProfile() {
  return <ProfileEditor draft />
}

/** A name no other profile has: "New profile", "New profile 2"… */
const freeName = (names: string[]) => {
  let name = 'New profile'
  for (let i = 2; names.includes(name); i++) name = `New profile ${i}`
  return name
}

export function ProfileEditor({ draft = false }: { draft?: boolean }) {
  const params = useParams()
  const nav = useNavigate()
  const loc = useLocation()
  const st8 = loc.state as { fresh?: boolean; made?: boolean; pane?: Pane } | null
  const fresh = !!st8?.fresh
  const phoneUi = useNarrow()
  const toBlocking = useBack('/blocking')
  const { blockSets, blockSetsChanged, toast, devices, loaded } = useStore()
  const { locked } = useLock()
  // A draft (phones): made on the first change that blocks something; until then it has no id.
  const [madeId, setMadeId] = useState<string | null>(null)
  const id = draft ? madeId ?? '' : params.id ?? ''
  const idRef = useRef(id)
  idRef.current = id
  const [draftName, setDraftName] = useState(() => freeName(blockSets.map((b) => b.name)))
  const draftNameRef = useRef(draftName)
  draftNameRef.current = draftName
  const existing = blockSets.find((b) => b.id === id)
  const hasPhone = devices.some((d) => d.kind === 'android')
  const hasPc = devices.some((d) => d.kind === 'windows')
  const [cfg, setCfg] = useState<BlockSetConfig | null>(existing?.config ?? (draft ? DEFAULT_BLOCK_CONFIG : null))
  const [title, setTitle] = useState(existing?.name ?? (draft ? draftName : ''))
  const cfgRef = useRef(cfg)
  cfgRef.current = cfg
  const [scrolled, setScrolled] = useState(false)
  const [deleted, setDeleted] = useState(false)
  const [askDelete, setAskDelete] = useState(false)
  // The pause: opening a profile that protects you right now waits 10 seconds, once per visit (phones
  // and computers alike). Not for a profile you just made, one that's off or archived, or while Strict Mode is locked.
  const pause = usePauseSetting()
  const [gate, setGate] = useState<'wait' | 'pause' | 'open'>(!draft && !fresh && !st8?.made ? 'wait' : 'open')
  useEffect(() => {
    if (gate !== 'wait' || !loaded) return
    setGate(existing && pauseNeeded(existing, { locked, pauseOff: !pause.on }) ? 'pause' : 'open')
  }, [gate, loaded, existing, locked, pause.on])
  // Once a draft is made, its address becomes the profile's own (when no sheet is open, so Back still closes the sheet).
  const [pane, setPane] = useState<Pane | 'add' | null>(phoneUi ? null : st8?.pane ?? null)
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
  // A computer's draft: the name is selected, ready to type over (the phone's header does the same).
  useEffect(() => { if (draft && !phoneUi) { titleRef.current?.focus(); titleRef.current?.select() } }, []) // eslint-disable-line react-hooks/exhaustive-deps

  /** Saves at once (in order), keeping rules added elsewhere since this page read the profile. */
  const save = (next: BlockSetConfig, removed: Rule[] = [], rename?: string, quiet = false) => {
    const before = cfgRef.current
    setCfg(next)
    cfgRef.current = next
    // Anything taken out can be put back (phones and computers alike: a snackbar, no layout change).
    if (before && !quiet) {
      const lost = (list: 'block' | 'allow') => before[list].filter((r) => !next[list].some((n) => sameRule(n, r)))
      const gone = { block: lost('block'), allow: lost('allow') }
      const n = gone.block.length + gone.allow.length
      if (n && next.block.length + next.allow.length < before.block.length + before.allow.length) {
        toast(n === 1 ? `Removed ${label([...gone.block, ...gone.allow][0])}` : `Removed ${n} rules`, {
          action: {
            label: 'Undo',
            run: () => {
              const now = cfgRef.current ?? next
              const back = (list: 'block' | 'allow') => {
                const want = [...now[list], ...gone[list]]
                // Where they were: the old order first, then anything added since.
                const old = before[list].filter((r) => want.some((w) => sameRule(w, r)))
                return [...old, ...now[list].filter((r) => !old.some((o) => sameRule(o, r)))]
              }
              save({ ...now, block: back('block'), allow: back('allow') }, [], undefined, true)
            },
          },
        })
      }
    }
    if (draft && !idRef.current) { make(next); return }
    pending.current++
    busy.current = busy.current.then(async () => {
      try {
        const id = idRef.current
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
        if (r.error) throw new Error(/strict/i.test(r.error.message) ? 'Strict Mode is locked: you can add, not remove.' : saveError(r.error.message))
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
  /** A draft's first change: the profile is made now, with its name and that change, and on. */
  const making = useRef(false)
  const make = (next: BlockSetConfig) => {
    if (making.current) { pending.current++; busy.current = busy.current.then(() => { pending.current--; save(next, [], undefined, true) }); return }
    making.current = true
    pending.current++
    busy.current = busy.current.then(async () => {
      try {
        const position = Math.max(0, ...blockSets.map((b) => b.position)) + 1
        const res = await supabase.from('block_sets').insert({ name: draftNameRef.current, enabled: true, config: next, position }).select('id').single()
        if (res.error) { making.current = false; toast(saveError(res.error.message)); setCfg(DEFAULT_BLOCK_CONFIG); return }
        const newId = (res.data as { id: string }).id
        idRef.current = newId
        base.current = next
        setMadeId(newId)
      } finally {
        pending.current--
        if (!pending.current) await blockSetsChanged()
      }
    })
  }
  // (A computer has no sheet: it moves at once and keeps the part that was open.)
  useEffect(() => {
    if (!draft || !madeId || !existing) return
    if (pane === null) nav(`/blocking/browser/${madeId}`, { replace: true, state: { made: true } })
    else if (!phoneUi && pane !== 'add') nav(`/blocking/browser/${madeId}`, { replace: true, state: { made: true, pane } })
  }, [draft, madeId, existing, pane, nav, phoneUi])
  const rename = (to = title) => {
    if (draft && !existing) { const n = to.trim() || draftName; setDraftName(n); draftNameRef.current = n; return }
    if (!cfg || !existing) return
    if (!to.trim()) { setTitle(existing.name); return }
    if (to.trim() !== existing.name) save(cfg, [], to.trim())
  }
  const setOn = async (on: boolean) => {
    const r = await supabase.from('block_sets').update({ enabled: on }).eq('id', id)
    if (r.error) toast(saveError(r.error.message))
    await blockSetsChanged()
  }
  const archive = async (yes: boolean) => {
    if (!existing) return
    const r = await supabase.from('block_sets').update(yes ? archivePatch(existing) : restorePatch(existing)).eq('id', id)
    if (r.error) { toast(saveError(r.error.message)); return }
    await blockSetsChanged()
    const undo = { ...existing, ...archivePatch(existing) }
    if (yes) toast(`Archived ${existing.name}`, { action: { label: 'Undo', run: async () => { await supabase.from('block_sets').update(restorePatch(undo)).eq('id', id); await blockSetsChanged() } } })
    else toast(`Restored ${existing.name}`)
  }
  /** Phones: deleted after Confirm, and Undo puts the same profile back. */
  const removeNow = async () => {
    if (!existing) return
    const { name, enabled, position, config } = existing
    const r = await supabase.from('block_sets').delete().eq('id', id)
    if (r.error) { toast(saveError(r.error.message)); return }
    setDeleted(true)
    await blockSetsChanged()
    openPath(nav, '/blocking')
    toast(`Deleted ${name}`, { action: { label: 'Undo', run: async () => {
      const back = await supabase.from('block_sets').insert({ id, name, enabled, position, config })
      if (back.error) toast(saveError(back.error.message))
      await blockSetsChanged()
    } } })
  }

  // A computer: the pause waits in the pane itself, beside the list, so picking something else leaves it.
  if (!phoneUi && gate === 'pause' && existing) return (
    <DetailPane className="prof-wait">
      <PauseScreen inline title={existing.name} line="A short pause before you change this. Take a breath."
        onCancel={() => openPath(nav, '/blocking')} onContinue={() => setGate('open')} />
    </DetailPane>
  )
  if (!phoneUi && (gate !== 'open' || ((!existing || !cfg) && !(draft && cfg)))) return (
    <DetailPane title={existing?.name ?? '\u00A0'}>
      {loaded && gate === 'open' && !deleted
        ? <div className="col gap-12 prof-gone"><span className="t-bl">This profile was deleted.</span></div>
        : <Skeleton variant="box" height="var(--skel-profile-page)" />}
    </DetailPane>
  )
  if (gate !== 'open' || ((!existing || !cfg) && !(draft && cfg))) return (
    <>
      <PhoneBar title={phoneUi ? '' : existing?.name ?? ''} />
      {loaded && gate === 'open' && !deleted ? (
        <div className="col gap-12 prof-gone">
          <span className="t-bl">This profile was deleted.</span>
          <span><Btn kind="tonal" onClick={() => openPath(nav, '/blocking')}>Back to Blocking</Btn></span>
        </div>
      ) : <><div className="t-bm c-muted">{'\u00A0'}</div><Skeleton variant="box" height="var(--skel-profile-page)" /></>}
      {gate === 'pause' && existing && (
        <PauseScreen title={existing.name} line="A short pause before you change this. Take a breath."
          onCancel={toBlocking} onContinue={() => setGate('open')} />
      )}
    </>
  )
  if (!cfg) return null
  const shownName = existing?.name ?? draftName
  const archived = !!existing && isArchived(existing)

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
  const visibleGroups = GROUPS.filter((g) => count(g.id) > 0 || (!g.retired && (!g.phoneOnly || hasPhone)))
  const setPhone = (p: PhoneExtras) => save({ ...cfg, phone: p })
  // Where it runs: only worth asking with more than one device.
  const manyDevices = choosable(devices).length > 1
  const body = (p: Pane): ReactNode => p === 'devices'
    ? <ProfileDevices devices={devices} cfg={cfg} locked={locked} onChange={(ids) => save({ ...cfg, devices: ids.length ? ids : undefined })} />
    : p === 'when'
    ? (phoneUi ? <WhenBody cfg={cfg} locked={locked} hasPhone={hasPhone} onChange={(c) => save(c)} setPhone={setPhone} />
      : <WhenDesk cfg={cfg} locked={locked} hasPhone={hasPhone} onChange={(c) => save(c)} setPhone={setPhone} />)
    : p === 'allow'
      ? <AllowBody cfg={cfg} locked={locked} hasPhone={hasPhone} hasPc={hasPc} save={save} touch={phoneUi} />
      : <GroupBody def={GROUPS.find((g) => g.id === p)!} cfg={cfg} rules={groups.get(p)!} locked={locked} hasPhone={hasPhone} hasPc={hasPc} profileId={id} save={save} touch={phoneUi} />
  const paneTitle = (p: Pane) => (p === 'devices' ? 'Devices' : p === 'when' ? 'Schedule and limits' : p === 'allow' ? 'Never block' : GROUPS.find((g) => g.id === p)!.title)

  const nameInput = (existing || draft) && (
    <input ref={titleRef} className="title-input" value={title} aria-label="Profile name" placeholder="Profile name" disabled={locked && !!existing}
      onChange={(e) => setTitle(e.target.value)} onBlur={() => rename()}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { setTitle(existing?.name ?? draftName); e.currentTarget.blur() } }} />
  )
  const moreMenu = existing && (
    <MoreMenu label="More">
      {!locked && !archived && <button type="button" className="menu-item" onClick={() => void archive(true)}><Icon name="archive" />Archive</button>}
      {canTransfer() && <button type="button" className="menu-item" onClick={() => downloadProfiles([existing], existing.name)}><Icon name="download" />Export</button>}
      {!locked && <button type="button" className="menu-item" onClick={() => setAskDelete(true)}><Icon name="trash" />Delete</button>}
    </MoreMenu>
  )
  const onSwitch = existing && <Switch on={existing.enabled} label="On" disabled={locked && existing.enabled} why={LOCK_WHY} onChange={setOn} />
  // Phones (owner's list 5): the name has its own full-width line under the bar, and shows in the
  // bar once it scrolls away. A draft has nothing to switch off or delete yet.
  // One line on what the profile does, the same on both: when it blocks, or why it doesn't.
  const headLine = !existing || (!cfg.block.length && !cfg.phone?.sections?.length && !cfg.phone?.allSites) ? 'Add something to block' : archived ? 'Archived' : existing.enabled ? whenLine(cfg) : 'Off'
  const head = phoneUi && (
    <>
      <TopBar back={toBlocking} title={<span className={cx('tb-name', scrolled && 'on')}>{shownName}</span>} docTitle={shownName}
        actions={!existing ? undefined : archived ? <>{!locked && <Btn kind="text" onClick={() => void archive(false)}>Restore</Btn>}{moreMenu}</> : <>{onSwitch}{moreMenu}</>} />
      <ProfileHeader name={shownName} editable={!locked} select={draft && !existing} onRename={(n) => rename(n)} onHidden={setScrolled}
        summary={headLine} />
      <StrictBanner />
      <OtherLockNote />
    </>
  )

  const deleteConfirm = askDelete && existing && (
    <Confirm title={`Delete ${existing.name}?`} danger confirm="Delete"
      body={`Its ${cfg.block.length} rule${cfg.block.length === 1 ? ' goes' : 's go'} too, on every device.`}
      alt={!archived ? { label: 'Archive instead', run: () => void archive(true) } : undefined}
      onConfirm={() => void removeNow()} onClose={() => setAskDelete(false)} />
  )

  // A computer: the parts on the left, the one you pick edited beside them.
  if (!phoneUi) {
    const cur: Pane = (pane && pane !== 'add' ? pane : null) ?? (GROUPS.find((g) => count(g.id) > 0)?.id ?? 'sites')
    const navRow = (p: Pane, icon: IconName, t: string, sub: string, n?: number, phoneTag?: boolean) => (
      <button key={p} type="button" className={cx('pnav-row state', cur === p && 'on')} onClick={() => setPane(p)} aria-current={cur === p} data-tip={sub || undefined}>
        <Icon name={icon} />
        <span className="text"><span className="t-bl ellipsis">{t}{phoneTag && <PhoneTag />}</span></span>
        {n != null && n > 0 && <span className="n t-num">{n}</span>}
      </button>
    )
    return (
      <DetailPane className="prof" title={nameInput || undefined} sub={headLine}
        actions={<>
          {existing && locked && existing.enabled && <Icon name="lock" size={16} className="c-faint" />}
          {existing && (archived ? !locked && <Btn kind="text" onClick={() => void archive(false)}>Restore</Btn> : onSwitch)}
          {moreMenu}
        </>}>
        <StrictBanner />
        <OtherLockNote />
        <div className="prof-split">
          <nav className="pnav" aria-label="Parts of this profile">
            {visibleGroups.map((g) => navRow(g.id, g.icon, g.title, count(g.id) ? groupLine(g) : '', count(g.id), g.phoneOnly))}
            <hr className="divider" />
            {navRow('when', 'schedule', 'Schedule and limits', whenLine(cfg))}
            {navRow('allow', 'checkCircle', 'Never block', cfg.allow.length ? preview(cfg.allow) : '', cfg.allow.length)}
            {manyDevices && navRow('devices', 'devices', 'Devices', devicesLine(devices, cfg))}
          </nav>
          <section className="ppane" aria-label={paneTitle(cur)}>
            <h3 className="ppane-h">{paneTitle(cur)}</h3>
            {body(cur)}
          </section>
        </div>
        {deleteConfirm}
      </DetailPane>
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
        <div className="rows">{row('when', 'schedule', 'Schedule and limits', whenLine(cfg), false)}</div>
        <h2 className="sec-label">Exceptions</h2>
        <div className="rows">{row('allow', 'checkCircle', 'Never block', cfg.allow.length ? preview(cfg.allow) : 'Nothing', false)}</div>
        {manyDevices && (
          <>
            <h2 className="sec-label">Where</h2>
            <div className="rows">{row('devices', 'devices', 'Devices', devicesLine(devices, cfg), false)}</div>
          </>
        )}
      </section>
      {pane === 'add' && (
        <Dialog title={phoneUi ? 'Block something else' : 'Block…'} close onClose={() => setPane(null)}>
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
      {pane && pane !== 'add' && (
        <Dialog title={paneTitle(pane)} close onClose={() => setPane(null)} width={640}>
          {locked && <span className="prof-locked-line">Strict Mode is locked: you can add, not remove.</span>}
          {body(pane)}
        </Dialog>
      )}
      {deleteConfirm}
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
function GroupBody({ def, cfg, rules, locked, hasPhone, hasPc, profileId, save, touch }: {
  def: GroupDef; cfg: BlockSetConfig; rules: Rule[]; locked: boolean; hasPhone: boolean; hasPc: boolean; profileId: string
  save: (c: BlockSetConfig, removed?: Rule[], rename?: string, quiet?: boolean) => void
  /** Phone: long-press selection, and Move opens in the sheet. */
  touch?: boolean
}) {
  const { blockSets, blockSetsChanged, toast } = useStore()
  const nav = useNavigate()
  const [text, setText] = useState('')
  const [note, setNote] = useState('')
  const [newFrom, setNewFrom] = useState<{ rules: Rule[]; done: () => void; copy: boolean } | null>(null)
  const [moving, setMoving] = useState<{ rules: Rule[]; done: () => void } | null>(null)
  const others = blockSets.filter((b) => b.id !== profileId && !isArchived(b))
  const phone = cfg.phone ?? {}
  useEffect(() => { setText(''); setNote('') }, [def.id])

  /** Adds what was typed; several at once when separated by commas or new lines (sites and Reddit: spaces too). */
  const add = () => {
    const parts = text.split(def.id === 'sites' || def.id === 'reddit' ? /[\s,]+/ : /[,\n]+/)
    const plus: Rule[] = []
    let dupes = 0
    for (const part of parts) {
      const r = ruleFor(def.id, part)
      if (!r) continue
      if ([...cfg.block, ...plus].some((x) => sameRule(x, r))) dupes++
      else plus.push(r)
    }
    if (!plus.length) { if (dupes) setNote(dupes === 1 ? 'Already here.' : 'All of those are already here.'); return }
    save({ ...cfg, block: [...cfg.block, ...plus] })
    setText('')
    // O2: where else it already lives, so a second copy is a choice, not a surprise.
    const also = others.filter((b) => b.config.block.some((x) => plus.some((r) => sameRule(x, r)))).map((b) => b.name)
    const alsoLine = also.length ? ` Also in ${also.length > 2 ? `${also.slice(0, 2).join(', ')} and ${also.length - 2} more` : also.join(' and ')}.` : ''
    setNote(((plus.length > 1 || dupes ? `Added ${plus.length}.${dupes ? ` ${dupes} ${dupes === 1 ? 'was' : 'were'} already here.` : ''}` : '') + alsoLine).trim())
  }
  /** A subreddit or channel picked from the suggestions. */
  const addPicked = (value: string, name?: string) => {
    const r = ruleFor(def.id, value)
    if (!r) return
    if (cfg.block.some((x) => sameRule(x, r))) { setNote('Already here.'); setText(''); return }
    save({ ...cfg, block: [...cfg.block, name ? { ...r, label: name } : r] })
    setText('')
    setNote('')
  }
  /** The group's rules changed (removed, edited, moved out): put them back among the others. */
  const setGroup = (next: Rule[], quiet = false) => {
    const gone = rules.filter((r) => !next.includes(r))
    const rest = cfg.block.filter((r) => !rules.includes(r))
    save({ ...cfg, block: [...rest, ...next] }, gone, undefined, quiet)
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
    if (!copy && !locked) setGroup(rules.filter((r) => !picked.includes(r)), true)
    else await blockSetsChanged()
    done()
    toast(`${copy || locked ? 'Copied' : 'Moved'} ${picked.length} to ${targetName}`)
    if (newId) nav(`/blocking/browser/${newId}`, { state: { made: true } })
  }
  const bulk = (picked: Rule[], done: () => void) => <MoveMenu others={others} canMove={!locked} onPick={(t, copy) => (t === 'new' ? setNewFrom({ rules: picked, done, copy }) : sendTo(picked, t, copy, done))} />
  const onMove = touch ? (picked: Rule[], done: () => void) => setMoving({ rules: picked, done }) : undefined
  // Phone: the sheet's second view, where the picked rules go. Back returns to the rules.
  if (moving) return (
    <MoveView count={moving.rules.length} mode={locked ? 'copy' : 'move'} onBack={() => setMoving(null)}
      targets={others.map((b) => ({ id: b.id, name: b.name, line: profileLine(b) }))}
      onPick={(t) => { const m = moving; setMoving(null); void sendTo(m.rules, t, locked, m.done) }}
      onNew={(n) => { const m = moving; setMoving(null); void sendTo(m.rules, 'new', locked, m.done, n) }} />
  )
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
        <span className="t-bm c-muted">For what the other groups can’t say: any field, any match, with “And also” conditions. Phones skip rules with “And also” and YouTube categories.</span>
        <RuleList rules={rules} disabled={locked} fields={ALL_FIELDS} emptyText="No advanced rules." onChange={setGroup} bulk={bulk} touch={touch} onMove={onMove} />
        {newDialog}
      </div>
    )
  }
  return (
    <div className="col gap-12">
      <form className="add-line" onSubmit={(e) => { e.preventDefault(); add() }}
        // A one-line box drops line breaks from a pasted list: keep them as commas.
        onPasteCapture={(e) => {
          const t = e.clipboardData.getData('text')
          if (!/\n/.test(t.trim())) return
          e.preventDefault()
          setText((v) => [v.trim(), ...t.split(/\r?\n/).map((x) => x.trim()).filter(Boolean)].filter(Boolean).join(', '))
          setNote('')
        }}>
        {def.id === 'reddit' || def.id === 'channels'
          // Searches the subreddits and channels you've had time in; a pick is added at once.
          ? <ValueInput field={def.id === 'reddit' ? 'reddit' : 'ytChannel'} value={text} mono={false} placeholder={def.add} ariaLabel={def.add}
              autoFocus={rules.length === 0} onChange={(v) => { setText(v); setNote('') }} onPick={(v, name) => addPicked(v, name)} />
          : <TextField value={text} onChange={(v) => { setText(v); setNote('') }} placeholder={def.add} autoFocus={rules.length === 0} />}
        <Btn type="submit" icon="add" disabled={!text.trim()}>Add</Btn>
      </form>
      {note && <span className="field-help">{note}</span>}
      {def.id === 'sites' && hasPhone && (
        <div className="row gap-12 all-sites">
          <span className="t-bl grow">Every website<PhoneTag /></span>
          <Switch on={!!phone.allSites} disabled={locked && !!phone.allSites} label="Every website on phones" onChange={(allSites) => save({ ...cfg, phone: { ...phone, allSites } })} />
        </div>
      )}
      <RuleList rules={rules} plain hideAdd noun={def.noun} disabled={locked} fields={[rules[0]?.field ?? 'domain']} emptyText={`No ${def.noun} yet.`} onChange={setGroup} bulk={bulk} touch={touch} onMove={onMove} />
      {def.id === 'keywords' && hasPhone && <KeywordWhere cfg={cfg} locked={locked} save={save} />}
      {newDialog}
    </div>
  )
}

type AllowKind = 'sites' | 'apps' | 'channels' | 'reddit' | 'keywords' | 'advanced'
const ALLOW_KINDS: { id: AllowKind; label: string; add?: string }[] = [
  { id: 'sites', label: 'Websites', add: 'Site or page, like wikipedia.org' },
  { id: 'apps', label: 'Apps' },
  { id: 'channels', label: 'Channels', add: 'YouTube channel name or @handle' },
  { id: 'reddit', label: 'Subreddits', add: 'Subreddit, like r/AskHistorians' },
  { id: 'keywords', label: 'Keywords', add: 'A word or phrase' },
  { id: 'advanced', label: 'Advanced' },
]

/**
 * Never block: added the same way things are blocked (a site box, the app list, channel and subreddit
 * search), then one list of every exception. "Advanced" is the full rule form, for anything else.
 */
function AllowBody({ cfg, locked, hasPhone, hasPc, save, touch }: {
  cfg: BlockSetConfig; locked: boolean; hasPhone: boolean; hasPc: boolean
  save: (c: BlockSetConfig, removed?: Rule[]) => void; touch?: boolean
}) {
  const [kind, setKind] = useState<AllowKind>('sites')
  const [text, setText] = useState('')
  const [note, setNote] = useState('')
  const def = ALLOW_KINDS.find((k) => k.id === kind)!
  const allow = cfg.allow
  const put = (plus: Rule[]) => save({ ...cfg, allow: [...allow, ...plus] })
  const add = () => {
    const parts = text.split(kind === 'sites' || kind === 'reddit' ? /[\s,]+/ : /[,\n]+/)
    const plus: Rule[] = []
    let dupes = 0
    for (const part of parts) {
      const r = ruleFor(kind as GroupId, part)
      if (!r) continue
      if ([...allow, ...plus].some((x) => sameRule(x, r))) dupes++
      else plus.push(r)
    }
    if (!plus.length) { if (dupes) setNote(dupes === 1 ? 'Already here.' : 'All of those are already here.'); return }
    put(plus)
    setText('')
    setNote(plus.length > 1 || dupes ? `Added ${plus.length}.${dupes ? ` ${dupes} ${dupes === 1 ? 'was' : 'were'} already here.` : ''}` : '')
  }
  const addPicked = (value: string, name?: string) => {
    const r = ruleFor(kind as GroupId, value)
    if (!r) return
    setText('')
    if (allow.some((x) => sameRule(x, r))) { setNote('Already here.'); return }
    put([name ? { ...r, label: name } : r])
    setNote('')
  }
  const kinds = appKinds(hasPc, hasPhone)
  const pickKind = (k: AllowKind) => { setKind(k); setText(''); setNote('') }
  // A computer picks the kind from a menu at the start of the line; a phone has chips above it.
  const kindPick = !touch && <Select<AllowKind> value={kind} ariaLabel="What to never block" onChange={pickKind} options={ALLOW_KINDS.map((k) => ({ value: k.id, label: k.label }))} />
  return (
    <div className="col gap-12 allow-body">
      {!locked && (
        <>
          {touch && (
            <div className="row gap-8 wrap allow-kinds" role="radiogroup" aria-label="What to never block">
              {ALLOW_KINDS.map((k) => (
                <button key={k.id} type="button" role="radio" aria-checked={kind === k.id} className={cx('opt-chip state', kind === k.id && 'on')} onClick={() => pickKind(k.id)}>
                  {kind === k.id && <Icon name="check" size={16} />}{k.label}
                </button>
              ))}
            </div>
          )}
          {kind === 'apps' ? (kinds.length > 0
            ? <AppChooser kinds={kinds} height={touch ? 240 : 280} lead={kindPick} exclude={new Set(allow.filter((r) => r.field === 'app').map((r) => r.value.toLowerCase()))}
                onPick={(a) => put([{ field: 'app', op: 'equals', value: a.app, label: a.name }])} />
            : <><span className="row gap-8">{kindPick}</span><span className="t-bm c-muted">Install Gatekeeper on your PC or phone to pick its apps.</span></>)
          : kind === 'advanced' ? kindPick && <span className="row gap-8">{kindPick}</span> : (
            <form className="add-line" onSubmit={(e) => { e.preventDefault(); add() }}>
              {kindPick}
              {kind === 'reddit' || kind === 'channels'
                ? <ValueInput key={kind} field={kind === 'reddit' ? 'reddit' : 'ytChannel'} value={text} mono={false} placeholder={def.add} ariaLabel={def.add}
                    onChange={(v) => { setText(v); setNote('') }} onPick={(v, name) => addPicked(v, name)} />
                : <TextField value={text} onChange={(v) => { setText(v); setNote('') }} placeholder={def.add} />}
              <Btn type="submit" icon="add" disabled={!text.trim()}>Add</Btn>
            </form>
          )}
          {note && <span className="field-help">{note}</span>}
        </>
      )}
      <RuleList rules={allow} disabled={locked} touch={touch} hideAdd={kind !== 'advanced'} fields={ALL_FIELDS} noun="exceptions"
        onChange={(next) => save({ ...cfg, allow: next }, allow.filter((r) => !next.includes(r)))}
        emptyText="Nothing yet. What you add here is never blocked, even when a rule matches it." />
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
  const together = (phone.scrolls ?? 0) > 0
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
            <span className="col gap-4 t-bs c-muted">From<TimeField label="From" disabled={locked} value={cfg.from} onChange={(from) => onChange({ ...cfg, from })} /></span>
            <span className="col gap-4 t-bs c-muted">To<TimeField label="To" disabled={locked} value={cfg.to} onChange={(to) => onChange({ ...cfg, to })} /></span>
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
            <span className="row gap-8 t-bl">Resets at<TimeField label="Resets at" disabled={locked} value={cfg.resetMinute} onChange={(resetMinute) => onChange({ ...cfg, resetMinute })} /></span>
            <span className="row gap-8 grow">
              <span className="t-bl grow" data-tip="Only while the tab is in front and you're using the computer">Count only active time</span>
              <Switch on={cfg.activeOnly} disabled={locked} label="Count only active time" onChange={(activeOnly) => onChange({ ...cfg, activeOnly })} />
            </span>
          </div>
        )}
      </div>
      {/* Limits apply on phones, in browsers and (opens) in Windows apps; each device counts its own. */}
      <div className="col gap-12">
          <span className="t-ts">Limits</span>
          <div className="row gap-12">
            <span className="t-bl grow">Opens a day</span>
            <Stepper value={phone.opens ?? 0} step={1} max={200} fmt={(v) => (v ? `${v}` : 'No limit')} lowerLocked={locked && (phone.opens ?? 0) - 1 < 1} raiseLocked={locked && (phone.opens ?? 0) > 0} onChange={(opens) => setPhone({ ...phone, opens })} />
          </div>
          {/* Reels and posts: each its own limit, or one limit for both (the switch sits above the counters, so
              it stays under the finger when they change). Each counts once, when it reaches the screen. */}
          <div className="row gap-12">
            <span className="col grow"><span className="t-bl">Count Reels and posts together</span><span className="t-bs c-muted">One limit for both</span></span>
            <Switch on={together} label="Count Reels and posts together" disabled={!canToggleTogether(phone, locked)} onChange={(on) => setPhone(withTogether(phone, on))} />
          </div>
          {together
            ? <CountRow label="Reels and posts a day" value={phone.scrolls ?? 0} step={10} max={9999} min={1} locked={locked} onChange={(scrolls) => setPhone({ ...phone, scrolls })} />
            : <>
                <CountRow label="Reels a day" sub="Reels and Shorts, in any app" value={phone.reels ?? 0} step={5} max={500} locked={locked} onChange={(reels) => setPhone({ ...phone, reels })} />
                <CountRow label="Posts a day" sub="Posts in feeds" value={phone.posts ?? 0} step={10} max={1000} locked={locked} onChange={(posts) => setPhone({ ...phone, posts })} />
              </>}
          {counted(phone) && (
            <div className="row gap-12">
              <span className="col grow"><span className="t-bl">Show what's left</span><span className="t-bs c-muted">{together ? 'On the float timer, like “12 left”' : 'On the float timer, like “12 Reels left”'}</span></span>
              <Switch on={phone.counter !== false} label="Show what's left" onChange={(counter) => setPhone({ ...phone, counter })} />
            </div>
          )}
          <div className="row gap-12">
            <span className="col grow">
              <span className="t-bl">Only allow this profile's apps and sites</span>
              <span className="t-bs c-muted">On phones and in browsers, while this profile is on</span>
            </span>
            <Switch on={!!phone.allowOnly} disabled={locked && !!phone.allowOnly} label="Only allow this profile's apps and sites" onChange={(allowOnly) => setPhone({ ...phone, allowOnly })} />
          </div>
          {hasPhone && <div className="col gap-8">
            <span className="t-bl">Only on Wi-Fi<PhoneTag /></span>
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
          </div>}
      </div>
    </div>
  )
}

/** The same on a computer: a form, each control beside its words, and the hours drawn as a bar you can drag. */
function WhenDesk({ cfg, locked, hasPhone, onChange, setPhone }: { cfg: BlockSetConfig; locked: boolean; hasPhone: boolean; onChange: (c: BlockSetConfig) => void; setPhone: (p: PhoneExtras) => void }) {
  const phone = cfg.phone ?? {}
  const allowance = cfg.allowanceMinutes
  const [wifi, setWifi] = useState('')
  const addWifi = () => { const t = wifi.trim(); if (t && !(phone.wifi ?? []).includes(t)) setPhone({ ...phone, wifi: [...(phone.wifi ?? []), t] }); setWifi('') }
  const limit = (key: 'opens' | 'scrolls' | 'reels' | 'posts', step: number, max: number, min = 0) => {
    const value = phone[key] ?? 0
    return <Stepper value={value} step={step} max={max} min={min} zeroLoose fmt={(v) => (v ? `${v}` : 'No limit')} lowerLocked={locked && value - step < 1} raiseLocked={locked && value > 0} onChange={(v) => setPhone({ ...phone, [key]: v })} />
  }
  const together = (phone.scrolls ?? 0) > 0
  return (
    <div className="fm">
      <FormRow label="Days"><DayPick days={cfg.days} keepOn={locked} onChange={(days) => onChange({ ...cfg, days })} /></FormRow>
      <FormRow label="Hours" hint={spanWords(cfg.from, cfg.to)}><HoursPick from={cfg.from} to={cfg.to} locked={locked} onChange={(from, to) => onChange({ ...cfg, from, to })} /></FormRow>
      <FormRow label="Daily allowance" hint="Time you can still spend before it blocks">
        <div className="fm-line">
          <Stepper value={allowance} step={5} max={1440} fmt={(v) => (v ? `${v}` : 'None')} raiseLocked={locked} onChange={(allowanceMinutes) => onChange({ ...cfg, allowanceMinutes })} />
          <span className="c-muted">min a day</span>
          <span className="fm-picks" role="group" aria-label="Common allowances">
            {[0, 15, 30, 60, 120].map((m) => (
              <button key={m} type="button" className={cx('state', allowance === m && 'on')} aria-pressed={allowance === m} disabled={locked && m > allowance} onClick={() => onChange({ ...cfg, allowanceMinutes: m })}>{m === 0 ? 'None' : m < 60 ? `${m} min` : `${m / 60} h`}</button>
            ))}
          </span>
        </div>
        {/* Kept while there's no allowance, so the rows under it stay where they are. */}
        <div className={cx('fm-line', !allowance && 'fm-off')}>
          <span>Starts again at</span><TimeField label="Starts again at" disabled={locked || !allowance} value={cfg.resetMinute} onChange={(resetMinute) => onChange({ ...cfg, resetMinute })} />
          <SwitchLine on={cfg.activeOnly} disabled={locked || !allowance} label="Count only active time" tip="Only while the tab is in front and you're using the computer" onChange={(activeOnly) => onChange({ ...cfg, activeOnly })} />
        </div>
      </FormRow>
      <FormRow label="Opens"><div className="fm-line">{limit('opens', 1, 200)}<span className="c-muted">a day</span></div></FormRow>
      {/* The switch comes first, so it stays where it is when the counters under it change. */}
      <FormRow label="Reels and posts">
        <SwitchLine on={together} disabled={!canToggleTogether(phone, locked)} why={LOCK_WHY} label="Count them together" line="One limit for both" onChange={(on) => setPhone(withTogether(phone, on))} />
        {together
          ? <div className="fm-line">{limit('scrolls', 10, 9999, 1)}<span className="c-muted">Reels and posts a day</span></div>
          : <>
              <div className="fm-line">{limit('reels', 5, 500)}<span className="c-muted">Reels and Shorts a day, in any app</span></div>
              <div className="fm-line">{limit('posts', 10, 1000)}<span className="c-muted">posts a day, in feeds</span></div>
            </>}
        <SwitchLine on={phone.counter !== false} disabled={!counted(phone)} label="Show what's left" line={together ? 'On the float timer, like “12 left”' : 'On the float timer, like “12 Reels left”'} onChange={(counter) => setPhone({ ...phone, counter })} />
      </FormRow>
      <FormRow label="Everything else">
        <SwitchLine on={!!phone.allowOnly} disabled={locked && !!phone.allowOnly} why={LOCK_WHY} label="Only allow this profile’s apps and sites" line="On phones and in browsers" onChange={(allowOnly) => setPhone({ ...phone, allowOnly })} />
      </FormRow>
      {hasPhone && (
        <FormRow label="Wi-Fi" hint="On phones">
          <form className="fm-line" onSubmit={(e) => { e.preventDefault(); addWifi() }}>
            <TextField value={wifi} onChange={setWifi} placeholder={phone.wifi?.length ? 'Another network' : 'Any network'} style={{ width: 220 }} />
            <Btn type="submit" kind="tonal" icon="add" disabled={!wifi.trim()}>Add</Btn>
            {(phone.wifi ?? []).map((w) => (
              <span key={w} className="opt-chip on">{w}{!locked && <button type="button" className="chip-x" aria-label={`Remove ${w}`} onClick={() => setPhone({ ...phone, wifi: (phone.wifi ?? []).filter((x) => x !== w) })}><Icon name="close" size={16} /></button>}</span>
            ))}
          </form>
        </FormRow>
      )}
    </div>
  )
}

/** Any Reels or posts limit that applies (the float timer can show what's left of it). */
const counted = (p: PhoneExtras) => (p.scrolls ?? 0) > 0 || (p.reels ?? 0) > 0 || (p.posts ?? 0) > 0

/** A new combined limit starts ready to use: the two limits added up, or 50 when there were none. */
const TOGETHER_START = 50

/**
 * Count Reels and posts together, or apart. Together is stored as "scrolls" (its Build 50 name); the
 * separate limits are kept while it's on (they don't apply, shared/limits.ts), so turning it off brings them back.
 */
function withTogether(p: PhoneExtras, on: boolean): PhoneExtras {
  return on ? { ...p, scrolls: (p.reels ?? 0) + (p.posts ?? 0) || TOGETHER_START } : { ...p, scrolls: 0 }
}

/**
 * With Strict Mode locked, a limit can only get stricter. Counting together can't be turned off, and can be
 * turned on only while there's no Reels or posts limit yet (then it adds one).
 */
function canToggleTogether(p: PhoneExtras, locked: boolean): boolean {
  if (!locked) return true
  return !((p.scrolls ?? 0) > 0) && !(p.reels ?? 0) && !(p.posts ?? 0)
}

/**
 * A Reels, posts or Reels-and-posts limit (0 = none). With Strict Mode locked, only the stricter way: a limit can be
 * added or lowered, never raised or taken away.
 */
function CountRow({ label, sub, value, step, max, min = 0, locked, onChange }: { label: string; sub?: string; value: number; step: number; max: number; min?: number; locked: boolean; onChange: (v: number) => void }) {
  return (
    <div className="row gap-12">
      {sub ? <span className="col grow"><span className="t-bl">{label}</span><span className="t-bs c-muted">{sub}</span></span> : <span className="t-bl grow">{label}</span>}
      <Stepper value={value} step={step} max={max} min={min} fmt={(v) => (v ? `${v}` : 'No limit')}
        lowerLocked={locked && value - step < 1} raiseLocked={locked && value > 0} onChange={(v) => onChange(Math.min(max, v))} />
    </div>
  )
}

/** − value +; with Strict Mode on, only the stricter way. [typable]: tap the value to type any number (a
 *  computer always can, and ↑ ↓ step it). [zeroLoose]: 0 means no limit, so a locked limit can't be cleared to it.
 *  [min]: the lowest it goes (a combined Reels and posts limit is never "No limit": its switch turns it off). */
function Stepper({ value, step, max, min = 0, fmt, onChange, lowerLocked, raiseLocked, typable, zeroLoose }: {
  value: number; step: number; max: number; min?: number; fmt: (v: number) => string; onChange: (v: number) => void; lowerLocked?: boolean; raiseLocked?: boolean; typable?: boolean; zeroLoose?: boolean
}) {
  const desk = !useNarrow()
  const [text, setText] = useState<string | null>(null)
  const put = (v: number) => {
    const n = Math.min(raiseLocked ? value : max, Math.max(min, v))
    if (n !== value && !(zeroLoose && raiseLocked && n === 0)) onChange(n)
  }
  const commit = () => { if (text !== null) { if (text || desk) put(Number(text)); setText(null) } }
  return (
    <div className="stepper">
      <IBtn icon="remove" label="Less" kind="tonal" disabled={value <= min || lowerLocked} onClick={() => onChange(Math.max(min, value - step))} />
      {typable || desk ? (
        <input className="v stepper-in t-num" inputMode="numeric" aria-label="Number a day" placeholder={fmt(0)}
          value={text ?? (value ? String(value) : '')} onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => setText(e.target.value.replace(/\D/g, '').slice(0, 4))} onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
            if (desk && e.key === 'Escape') setText(null)
            if (desk && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
              e.preventDefault(); setText(null)
              const up = e.key === 'ArrowUp'
              if (!(up ? raiseLocked : lowerLocked)) put((text ? Number(text) : value) + (up ? step : -step))
            }
          }} />
      ) : <span className="v">{fmt(value)}</span>}
      <IBtn icon="add" label="More" kind="tonal" disabled={value >= max || raiseLocked} onClick={() => onChange(Math.min(max, value + step))} />
    </div>
  )
}
