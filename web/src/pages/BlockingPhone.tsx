// Blocking on a phone (Build 38, docs/work/blocking/plan.md): Strict Mode first, then the
// profiles (tap, switch, long-press to select; archived ones at the end), adult content, hide
// distractions. Loosening something that protects you waits for the 10-second pause; tightening
// never waits. Every removal can be undone. The computer keeps its own page (Profiles.tsx).
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store'
import { supabase } from '../supabase'
import { STRICT_PATH, useStrict } from '../strict'
import { inPhoneApp, openPhone, usePhoneInfo } from '../phone'
import { archivePatch, copyName, isArchived, pauseNeeded, profileLine, restorePatch } from '../../../shared/profiles'
import { strictLine, type BlockSet } from '../../../shared/model'
import { ImportButton, canTransfer, downloadProfiles } from '../components/ProfileTransfer'
import { DistractionCards, useDistractions } from './Distractions'
import { ProfileList, type Scope } from '../blocking/ProfileList'
import { StrictCard, strictView, type StrictDevice } from '../blocking/StrictCard'
import { AdultGroup } from '../blocking/AdultGroup'
import { PauseScreen } from '../blocking/PauseScreen'
import { PauseSetting, usePauseSetting } from '../blocking/PauseSetting'
import { SelAction, SelectionBar } from '../blocking/SelectionBar'
import { Icon } from '../ui/Icon'
import { Confirm, Fab, Skeleton, TopBar, lastCount, lastHeight, rememberCount, rememberHeight, useBackCloses } from '../ui/kit'
import { MoreMenu } from '../ui/Menu'

/** Plain words for a failed write. */
export function saveError(message: string): string {
  return /strict/i.test(message) ? "Strict Mode is on, so that can't change until you unlock it." : "Couldn't save. Check your connection."
}

const nameOf = (list: BlockSet[]) => (list.length === 1 ? list[0].name : `${list.length} profiles`)

interface Pause { title: string; line: string; run: () => void }
interface Sel { scope: Scope; ids: Set<string> }

export default function BlockingPhone() {
  const { blockSets, blockSetsChanged, toast, loaded, devices } = useStore()
  const { st, locked } = useStrict()
  const info = usePhoneInfo()
  const nav = useNavigate()
  const [sel, setSel] = useState<Sel | null>(null)
  const [pause, setPause] = useState<Pause | null>(null)
  const [confirmDel, setConfirmDel] = useState<BlockSet[] | null>(null)
  const [archivedOpen, setArchivedOpen] = useState(false)
  const strictRef = useRef<HTMLDivElement>(null)
  const adult = useDistractions()

  useEffect(() => {
    if (!loaded) return
    rememberCount('profiles', blockSets.filter((b) => !isArchived(b)).length)
    if (strictRef.current) rememberHeight('strict-card', strictRef.current.offsetHeight)
  }, [loaded, blockSets])
  // A selected profile that went away (deleted elsewhere) leaves the selection.
  useEffect(() => {
    if (!sel) return
    const ids = new Set([...sel.ids].filter((id) => blockSets.some((b) => b.id === id)))
    if (ids.size !== sel.ids.size) setSel(ids.size ? { ...sel, ids } : null)
  }, [blockSets]) // eslint-disable-line react-hooks/exhaustive-deps

  const byIds = (ids: Iterable<string>) => [...ids].map((id) => blockSets.find((b) => b.id === id)).filter(Boolean) as BlockSet[]
  const pauseSetting = usePauseSetting()
  const needPause = (list: BlockSet[]) => list.some((b) => pauseNeeded(b, { locked, pauseOff: !pauseSetting.on }))
  /** Runs [run] now, or after the pause when [list] holds something that protects you. */
  const gate = (list: BlockSet[], line: string, run: () => void) => (needPause(list) ? setPause({ title: nameOf(list), line, run }) : run())

  const update = async (b: BlockSet, row: Partial<BlockSet>) => {
    const r = await supabase.from('block_sets').update(row).eq('id', b.id)
    if (r.error) { toast(saveError(r.error.message)); return false }
    return true
  }
  const setOn = async (list: BlockSet[], on: boolean, undo = true) => {
    const ok = (await Promise.all(list.map((b) => update(b, { enabled: on })))).every(Boolean)
    await blockSetsChanged()
    if (ok && !on && undo) toast(`${nameOf(list)} ${list.length === 1 ? 'is' : 'are'} off`, { action: { label: 'Undo', run: () => void setOn(list, true, false) } })
  }
  const archive = async (list: BlockSet[]) => {
    const ok = (await Promise.all(list.map((b) => update(b, archivePatch(b))))).every(Boolean)
    await blockSetsChanged()
    if (ok) toast(`Archived ${nameOf(list)}`, { action: { label: 'Undo', run: () => void restore(list.map((b) => ({ ...b, ...archivePatch(b) })), false) } })
  }
  const restore = async (list: BlockSet[], say = true) => {
    const ok = (await Promise.all(list.map((b) => update(b, restorePatch(b))))).every(Boolean)
    await blockSetsChanged()
    if (ok && say) toast(`Restored ${nameOf(list)}`)
  }
  const remove = async (list: BlockSet[]) => {
    const r = await supabase.from('block_sets').delete().in('id', list.map((b) => b.id))
    if (r.error) { toast(saveError(r.error.message)); return }
    await blockSetsChanged()
    toast(`Deleted ${nameOf(list)}`, {
      action: {
        label: 'Undo',
        run: async () => {
          const back = await supabase.from('block_sets').insert(list.map(({ id, name, enabled, position, config }) => ({ id, name, enabled, position, config })))
          if (back.error) toast(saveError(back.error.message))
          await blockSetsChanged()
        },
      },
    })
  }
  const duplicate = async (list: BlockSet[]) => {
    const names = blockSets.map((b) => b.name)
    let pos = Math.max(0, ...blockSets.map((b) => b.position)) + 1
    const rows = list.map((b) => {
      const { archived: _a, ...config } = b.config
      const name = copyName(b.name, names)
      names.push(name)
      return { name, enabled: false, position: pos++, config }
    })
    const r = await supabase.from('block_sets').insert(rows)
    if (r.error) { toast(saveError(r.error.message)); return }
    await blockSetsChanged()
    toast(list.length === 1 ? `Made ${rows[0].name}. It's off for now.` : `Made ${rows.length} copies. They're off for now.`)
  }

  // Selection.
  const exit = () => setSel(null)
  const onLongPress = (id: string, scope: Scope) => setSel({ scope, ids: new Set([id]) })
  const onSelect = (id: string) => {
    if (!sel) return
    const ids = new Set(sel.ids)
    if (ids.has(id)) ids.delete(id)
    else ids.add(id)
    setSel(ids.size ? { ...sel, ids } : null)
  }
  const picked = sel ? byIds(sel.ids) : []
  const inScope = blockSets.filter((b) => (sel?.scope === 'archived') === isArchived(b))
  const done = (fn: (l: BlockSet[]) => unknown, list = picked) => () => { exit(); void fn(list) }
  // Labelled actions (icon + name). Strict Mode greys out what it holds rather than hiding it, so nothing moves.
  const selActions = sel && (sel.scope === 'active' ? (
    <>
      <SelAction icon="copy" label="Duplicate" onClick={done(duplicate)} />
      <SelAction icon="archive" label="Archive" disabled={locked} onClick={() => { const l = picked; exit(); gate(l, 'A short pause before you put this away.', () => void archive(l)) }} />
      <SelAction icon="trash" label="Delete" disabled={locked} onClick={() => { const l = picked; exit(); gate(l, 'A short pause before you delete this.', () => setConfirmDel(l)) }} />
      <MoreMenu label="More actions" trigger={({ onClick, expanded }) => <SelAction icon="moreV" label="More" onClick={onClick} aria-expanded={expanded} />}>
        {inScope.length > picked.length && <button type="button" className="menu-item" onClick={() => setSel({ scope: 'active', ids: new Set(inScope.map((b) => b.id)) })}><Icon name="selectAll" />Select all</button>}
        {picked.some((b) => !b.enabled) && <button type="button" className="menu-item" onClick={done((l) => setOn(l.filter((b) => !b.enabled), true))}><Icon name="play" />Turn on</button>}
        {!locked && picked.some((b) => b.enabled) && (
          <button type="button" className="menu-item" onClick={() => { const l = picked.filter((b) => b.enabled); exit(); gate(l, 'A short pause before turning this off.', () => void setOn(l, false)) }}><Icon name="pause" />Turn off</button>
        )}
      </MoreMenu>
    </>
  ) : (
    <>
      <SelAction icon="selectAll" label="Select all" disabled={inScope.length <= picked.length} onClick={() => setSel({ scope: 'archived', ids: new Set(inScope.map((b) => b.id)) })} />
      <SelAction icon="unarchive" label="Restore" disabled={locked} onClick={done(restore)} />
      <SelAction icon="trash" label="Delete" disabled={locked} onClick={() => { const l = picked; exit(); setConfirmDel(l) }} />
    </>
  ))

  // Strict Mode, per device: this phone (in the app), your computers, your other phones.
  const phones = devices.filter((d) => d.kind === 'android')
  const hasPc = devices.some((d) => d.kind !== 'android') || !phones.length
  const strictDevices: StrictDevice[] = []
  const pcState = !st.enabled ? 'off' : locked ? 'locked' : 'on'
  for (const ph of phones) {
    const here = inPhoneApp() && info?.deviceId === ph.id
    const s = here && info?.strict ? info.strict : ph.meta?.strict
    strictDevices.push({ name: here ? 'this phone' : ph.name, here, state: !s?.on ? 'off' : s.locked ? 'locked' : 'on', note: s?.on && !s.locked ? 'Unlocked for now' : undefined })
  }
  if (hasPc) strictDevices.push({ name: 'your computers', here: !inPhoneApp(), state: pcState, note: pcState === 'on' ? strictLine(st).replace(/^On · l/, 'L').replace(/^Unlocked · l/, 'L') : undefined })
  strictDevices.sort((a, b) => Number(!!b.here) - Number(!!a.here))
  const startStrict = () => (inPhoneApp() && openPhone('/phone/strict') ? undefined : nav(`${STRICT_PATH}?d=pc`))

  const transfer = canTransfer() && (
    <MoreMenu>
      <ImportButton asMenuItem />
      {blockSets.length > 0 && <button type="button" className="menu-item" onClick={() => downloadProfiles(blockSets, 'All profiles')}><Icon name="download" />Export all</button>}
    </MoreMenu>
  )
  const active = blockSets.filter((b) => !isArchived(b))
  const a = adult.d.adult ?? {}

  if (!loaded) return (
    <>
      <TopBar title="Blocking" actions={transfer} />
      <Skeleton variant="box" height={lastHeight('strict-card') ? `${lastHeight('strict-card')}px` : 'var(--skel-strict)'} />
      <section className="col"><div className="sec-head"><h2>Profiles</h2></div><Skeleton variant="list" rows={lastCount('profiles', 2)} /></section>
      <section className="col"><div className="sec-head"><h2>Adult content</h2></div><Skeleton variant="list" rows={3} /></section>
      <section className="col gap-8"><h2 className="sec-label">Hide distractions</h2><Skeleton variant="box" height="var(--skel-tiles)" /></section>
      <section className="col"><div className="sec-head"><h2>Before changes</h2></div><Skeleton variant="list" rows={1} /></section>
    </>
  )

  return (
    <>
      {sel ? <SelectionBar count={sel.ids.size} onExit={exit} actions={selActions} /> : <TopBar title="Blocking" actions={transfer} />}
      {sel && <BackExits onExit={exit} />}
      {!sel && active.length > 0 && <Fab icon="add" label="New profile" onClick={() => nav('/blocking/browser/new')} />}

      <div ref={strictRef}><StrictCard view={strictView(strictDevices)} onOpen={() => nav(STRICT_PATH)} onStart={startStrict} /></div>

      <ProfileList
        items={blockSets.map((b) => ({ id: b.id, name: b.name, enabled: b.enabled, archived: isArchived(b), line: profileLine(b) }))}
        locked={locked} selected={sel?.ids ?? null} scope={sel?.scope ?? null}
        archivedOpen={archivedOpen || sel?.scope === 'archived'} onArchivedOpen={setArchivedOpen}
        onOpen={(id) => nav(`/blocking/browser/${id}`)}
        onToggle={(id, on) => {
          const b = blockSets.find((x) => x.id === id)
          if (!b) return
          if (on) void setOn([b], true)
          else gate([b], 'A short pause before turning this off.', () => void setOn([b], false))
        }}
        onLongPress={onLongPress} onSelect={onSelect} onNew={() => nav('/blocking/browser/new')} />

      <AdultGroup on={a.on === true} safeSearch={a.safeSearch !== false} redditNsfw={a.redditNsfw !== false} locked={adult.locked}
        onChange={(key, v) => void adult.save('adult', { [key]: v })} />
      <DistractionCards />
      {/* Locked by either Strict Mode: your computers' (account-wide) or, in the app, this phone's own. */}
      <PauseSetting on={pauseSetting.on} locked={locked || !!(inPhoneApp() && info?.strict?.locked)}
        onChange={(on) => {
          const save = async () => { const err = await pauseSetting.save(on); if (err) toast(saveError(err)) }
          if (on) void save()
          else setPause({ title: '10-second pause', line: 'A short pause before you turn the pause off.', run: () => void save() })
        }} />

      {pause && <PauseScreen title={pause.title} line={pause.line} onCancel={() => setPause(null)} onContinue={() => { const p = pause; setPause(null); p.run() }} />}
      {confirmDel && (
        <Confirm title={`Delete ${nameOf(confirmDel)}?`} danger confirm="Delete"
          body={confirmDel.length === 1 ? `Its ${confirmDel[0].config.block.length} rule${confirmDel[0].config.block.length === 1 ? '' : 's'} go too, on every device.` : 'Their rules go too, on every device.'}
          alt={confirmDel.some((b) => !isArchived(b)) ? { label: 'Archive instead', run: () => void archive(confirmDel.filter((b) => !isArchived(b))) } : undefined}
          onConfirm={() => void remove(confirmDel)} onClose={() => setConfirmDel(null)} />
      )}
    </>
  )
}

/** While selecting, the system Back button leaves selection (not the page). */
function BackExits({ onExit }: { onExit: () => void }) {
  useBackCloses(onExit)
  return null
}
