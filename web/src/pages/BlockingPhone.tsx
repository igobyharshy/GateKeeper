// Blocking on a phone (Build 38, docs/work/blocking/plan.md): Strict Mode first, then While you
// scroll (Build 47: the flow timer, the check, scroll limits and quick blocks, in the phone app), the
// profiles (tap, switch, long-press to select; archived ones at the end), adult content, and Hide
// distractions when Settings → Blocking shows it on phones (it's mostly for computer browsers).
// Loosening something that protects you waits for the 10-second pause (set in Settings → Blocking);
// tightening never waits. Every removal can be undone. The computer keeps its own page (Profiles.tsx).
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store'
import { STRICT_PATH, useLock, useStrict } from '../strict'
import { inPhoneApp, usePhoneInfo } from '../phone'
import { isArchived, profileLine } from '../../../shared/profiles'
import type { BlockSet } from '../../../shared/model'
import { ImportButton, canTransfer, downloadProfiles } from '../components/ProfileTransfer'
import { HideCardsPhone, useDistractions } from './Distractions'
import { ProfileList, type Scope } from '../blocking/ProfileList'
import { StrictCard, type StrictDevice } from '../blocking/StrictCard'
import { pcWords, phoneWords } from '../blocking/strictWords'
import { AdultGroup } from '../blocking/AdultGroup'
import { ScrollSection } from '../blocking/Scrolling'
import { QuickBlocksSection } from '../blocking/QuickBlocks'
import { PAUSE_OFF, useProfileActions } from '../blocking/useProfileActions'
import { SelAction, SelectionBar } from '../blocking/SelectionBar'
import { Icon } from '../ui/Icon'
import { Fab, Skeleton, TopBar, lastCount, lastHeight, rememberCount, rememberHeight, useBackCloses } from '../ui/kit'
import { MoreMenu } from '../ui/Menu'

interface Sel { scope: Scope; ids: Set<string> }

export default function BlockingPhone() {
  const { blockSets, loaded, devices } = useStore()
  const { st } = useStrict()
  const { locked } = useLock()
  const info = usePhoneInfo()
  const nav = useNavigate()
  const [sel, setSel] = useState<Sel | null>(null)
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
  const { gate, pauseFor, setOn, restore, duplicate, toggle, askArchive, askDelete, overlays } = useProfileActions()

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
      <SelAction icon="archive" label="Archive" disabled={locked} onClick={() => { const l = picked; exit(); askArchive(l) }} />
      <SelAction icon="trash" label="Delete" disabled={locked} onClick={() => { const l = picked; exit(); askDelete(l) }} />
      <MoreMenu label="More actions" trigger={({ onClick, expanded }) => <SelAction icon="moreV" label="More" onClick={onClick} aria-expanded={expanded} />}>
        {inScope.length > picked.length && <button type="button" className="menu-item" onClick={() => setSel({ scope: 'active', ids: new Set(inScope.map((b) => b.id)) })}><Icon name="selectAll" />Select all</button>}
        {picked.some((b) => !b.enabled) && <button type="button" className="menu-item" onClick={done((l) => setOn(l.filter((b) => !b.enabled), true))}><Icon name="play" />Turn on</button>}
        {!locked && picked.some((b) => b.enabled) && (
          <button type="button" className="menu-item" onClick={() => { const l = picked.filter((b) => b.enabled); exit(); gate(l, PAUSE_OFF, () => void setOn(l, false)) }}><Icon name="pause" />Turn off</button>
        )}
      </MoreMenu>
    </>
  ) : (
    <>
      <SelAction icon="selectAll" label="Select all" disabled={inScope.length <= picked.length} onClick={() => setSel({ scope: 'archived', ids: new Set(inScope.map((b) => b.id)) })} />
      <SelAction icon="unarchive" label="Restore" disabled={locked} onClick={done(restore)} />
      <SelAction icon="trash" label="Delete" disabled={locked} onClick={() => { const l = picked; exit(); askDelete(l) }} />
    </>
  ))

  // Strict Mode, per device: this phone (in the app), then your computers and browsers, then your other phones.
  const phones = devices.filter((d) => d.kind === 'android').sort((a, b) => (b.last_seen_at ?? '').localeCompare(a.last_seen_at ?? ''))
  const hasPc = devices.some((d) => d.kind !== 'android') || !phones.length
  const herePhone = inPhoneApp() ? phones.find((p) => p.id === info?.deviceId) : undefined
  const strictDevices: StrictDevice[] = [
    ...(herePhone ? [{ name: 'This phone', kind: 'phone' as const, words: phoneWords(info?.strict ?? herePhone.meta?.strict) }] : []),
    ...(hasPc ? [{ name: 'Computers and browsers', kind: 'pc' as const, words: pcWords(st) }] : []),
    ...phones.filter((p) => p !== herePhone).map((p) => ({ name: p.name, kind: 'phone' as const, words: phoneWords(p.meta?.strict) })),
  ]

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
      <ScrollSection />
      <section className="col"><div className="sec-head"><h2>Profiles</h2></div><Skeleton variant="list" rows={lastCount('profiles', 2)} /></section>
      <section className="col"><div className="sec-head"><h2>Adult content</h2></div><Skeleton variant="list" rows={3} /></section>
    </>
  )

  return (
    <>
      {sel ? <SelectionBar count={sel.ids.size} onExit={exit} actions={selActions} /> : <TopBar title="Blocking" actions={transfer} />}
      {sel && <BackExits onExit={exit} />}
      {!sel && active.length > 0 && <Fab icon="add" label="New profile" onClick={() => nav('/blocking/browser/new')} />}

      <div ref={strictRef}><StrictCard devices={strictDevices} onOpen={() => nav(STRICT_PATH)} /></div>
      <QuickBlocksSection pauseFor={pauseFor} />
      {/* This phone's own: the flow timer, the check and scroll limits, ready before profiles load. */}
      <ScrollSection />

      <ProfileList
        items={blockSets.map((b) => ({ id: b.id, name: b.name, enabled: b.enabled, archived: isArchived(b), line: profileLine(b) }))}
        locked={locked} selected={sel?.ids ?? null} scope={sel?.scope ?? null}
        archivedOpen={archivedOpen || sel?.scope === 'archived'} onArchivedOpen={setArchivedOpen}
        onOpen={(id) => nav(`/blocking/browser/${id}`)}
        onToggle={(id, on) => {
          const b = blockSets.find((x) => x.id === id)
          if (b) toggle(b, on)
        }}
        onLongPress={onLongPress} onSelect={onSelect} onNew={() => nav('/blocking/browser/new')} />

      <AdultGroup on={a.on === true} safeSearch={a.safeSearch !== false} redditNsfw={a.redditNsfw !== false} locked={adult.locked}
        onChange={(key, v) => {
          const run = () => void adult.save('adult', { [key]: v })
          // Turning adult blocking off gets the same pause as turning a profile off.
          if (key === 'on' && !v) pauseFor('Block adult sites', PAUSE_OFF, run)
          else run()
        }} />
      <HideCardsPhone pauseFor={pauseFor} />

      {overlays}
    </>
  )
}

/** While selecting, the system Back button leaves selection (not the page). */
function BackExits({ onExit }: { onExit: () => void }) {
  useBackCloses(onExit)
  return null
}
