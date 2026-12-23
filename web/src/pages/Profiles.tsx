// Blocking (Build 26): one page on every device. Profiles belong to the account and apply on
// computers, browsers and phones alike; adult content and hide distractions too. Only Strict Mode
// is per device: your computers share one, each phone has its own.
// The computer's page (desktop sweep): the phone's rules in a PC form. Loosening waits for the pause
// and can be undone (useProfileActions, shared with the phone); each row has a visible ⋮ instead of the
// phone's long-press; archived profiles wait, folded, at the end.
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store'
import { useLock, useStrict } from '../strict'
import { LOCK_WHY } from '../strictLock'
import { ImportButton, canTransfer, downloadProfiles } from '../components/ProfileTransfer'
import { AdultCard, DistractionCards } from './Distractions'
import { inPhoneApp, usePhoneInfo } from '../phone'
import { isArchived, profileLine } from '../../../shared/profiles'
import type { BlockSet } from '../../../shared/model'
import { pcWords, phoneWords, type StrictWords } from '../blocking/strictWords'
import { useProfileActions } from '../blocking/useProfileActions'
import { Icon, type IconName } from '../ui/Icon'
import { Btn, Empty, Skeleton, Switch, cx, lastCount, lastHeight, rememberCount, rememberHeight, useNarrow } from '../ui/kit'
import BlockingPhone from './BlockingPhone'
import { QuickBlocksSection } from '../blocking/QuickBlocks'
import { MoreMenu } from '../ui/Menu'

// Phones get their own page (BlockingPhone.tsx); this one is the computer's.
export default function Blocking() {
  return useNarrow() ? <BlockingPhone /> : <BlockingDesktop />
}

function BlockingDesktop() {
  const { blockSets, loaded, settings } = useStore()
  const { locked } = useLock()
  const nav = useNavigate()
  const acts = useProfileActions()
  const [archivedOpen, setArchivedOpen] = useState(false)
  const strictRef = useRef<HTMLButtonElement>(null)
  const newProfile = () => nav('/blocking/browser/new')
  const active = blockSets.filter((b) => !isArchived(b))
  const archived = blockSets.filter(isArchived)
  useEffect(() => {
    if (!loaded) return
    rememberCount('profiles', active.length)
    rememberCount('adult', settings?.distractions?.adult?.on === true ? 3 : 1)
    if (strictRef.current) rememberHeight('strict-row', strictRef.current.offsetHeight)
  }, [loaded, active.length, settings?.distractions?.adult?.on])
  const transfer = canTransfer() && (
    <MoreMenu>
      <ImportButton asMenuItem />
      {blockSets.length > 0 && <button type="button" className="menu-item" onClick={() => downloadProfiles(blockSets, 'All profiles')}><Icon name="download" />Export all</button>}
    </MoreMenu>
  )
  const head = (
    <div className="page-head v2 one-line">
      <div className="title"><h1 className="t-hl">Blocking</h1></div>
      <div className="actions">
        <Btn kind="tonal" icon="add" onClick={newProfile}>New profile</Btn>
        {transfer}
      </div>
    </div>
  )

  // Until the first load says what's there, the page keeps its own shape: nothing claims "Nothing blocked yet".
  if (!loaded) return (
    <>
      {head}
      <Skeleton variant="box" height={lastHeight('strict-row') ? `${lastHeight('strict-row')}px` : 'var(--skel-strict-row)'} />
      <section className="col gap-8"><h2 className="sec-label">Profiles</h2><Skeleton variant="list" rows={Math.max(1, lastCount('profiles', 2))} /></section>
      <section className="col gap-8"><h2 className="sec-label">Adult content</h2><Skeleton variant="list" rows={lastCount('adult', 1)} /></section>
    </>
  )

  const row = (b: BlockSet) => {
    const gone = isArchived(b)
    const open = () => nav(`/blocking/browser/${b.id}`)
    return (
      <div key={b.id} className={cx('r click blk-row', (!b.enabled || gone) && 'paused')} role="link" tabIndex={0} aria-label={b.name}
        onClick={open} onKeyDown={(e) => e.target === e.currentTarget && e.key === 'Enter' && open()}>
        <span className={cx('lead-icon', b.enabled && 'on')}><Icon name={gone ? 'archive' : 'block'} /></span>
        <span className="text">
          <span className="t-bl ellipsis">{b.name}</span>
          <span className="t-bs c-muted ellipsis">{profileLine(b)}</span>
        </span>
        <span className="end" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
          {locked && b.enabled && <Icon name="lock" size={18} className="c-faint" />}
          {!gone && <Switch on={b.enabled} label={`${b.name} on`} disabled={locked && b.enabled} why={LOCK_WHY} onChange={(v) => acts.toggle(b, v)} />}
          <MoreMenu label={`More for ${b.name}`}>
            {gone ? (
              <button type="button" className="menu-item" disabled={locked} title={locked ? LOCK_WHY : undefined} onClick={() => void acts.restore([b])}><Icon name="unarchive" />Restore</button>
            ) : (
              <>
                <button type="button" className="menu-item" onClick={() => void acts.duplicate([b])}><Icon name="copy" />Duplicate</button>
                <button type="button" className="menu-item" disabled={locked} title={locked ? LOCK_WHY : undefined} onClick={() => acts.askArchive([b])}><Icon name="archive" />Archive</button>
              </>
            )}
            {canTransfer() && <button type="button" className="menu-item" onClick={() => downloadProfiles([b], b.name)}><Icon name="download" />Export</button>}
            <button type="button" className="menu-item" disabled={locked} title={locked ? LOCK_WHY : undefined} onClick={() => acts.askDelete([b])}><Icon name="trash" />Delete</button>
          </MoreMenu>
        </span>
      </div>
    )
  }

  return (
    <>
      {head}
      <StrictRow innerRef={strictRef} />
      <QuickBlocksSection desktop pauseFor={acts.pauseFor} />

      <section className="col gap-8" aria-labelledby="profiles-h">
        <h2 className="sec-label" id="profiles-h">Profiles</h2>
        {active.length === 0 ? (
          <div className="card pad"><Empty icon="block" title="Nothing blocked yet" body="Make a profile for the apps and sites you want less of." action={<Btn kind="tonal" icon="add" onClick={newProfile}>New profile</Btn>} /></div>
        ) : (
          <div className="rows">{active.map(row)}</div>
        )}
        {archived.length > 0 && (
          <div className="rows blk-archived">
            <button type="button" className="r click blk-arch-head" aria-expanded={archivedOpen} onClick={() => setArchivedOpen(!archivedOpen)}>
              <span className="lead-icon"><Icon name="archive" /></span>
              <span className="text"><span className="t-bl">Archived</span></span>
              <span className="end"><span className="t-bm c-muted t-num">{archived.length}</span><Icon name={archivedOpen ? 'chevUp' : 'chevDown'} className="c-faint" /></span>
            </button>
            {archivedOpen && archived.map(row)}
          </div>
        )}
      </section>
      <AdultCard pauseFor={acts.pauseFor} />
      <DistractionCards />
      {acts.overlays}
    </>
  )
}

/** Strict Mode, one cell per device in the shared words (Off · Locked · Unlocked · On). Opens the Strict Mode page. */
function StrictRow({ innerRef }: { innerRef: React.Ref<HTMLButtonElement> }) {
  const nav = useNavigate()
  const { devices } = useStore()
  const { st } = useStrict()
  const info = usePhoneInfo()
  const phones = devices.filter((d) => d.kind === 'android').sort((a, b) => (b.last_seen_at ?? '').localeCompare(a.last_seen_at ?? ''))
  const hasPc = devices.some((d) => d.kind !== 'android') || !phones.length
  const herePhone = inPhoneApp() ? phones.find((p) => p.id === info?.deviceId) : undefined
  const cells: { name: string; kind: IconName; words: StrictWords }[] = [
    ...(herePhone ? [{ name: 'This phone', kind: 'phone' as IconName, words: phoneWords(info?.strict ?? herePhone.meta?.strict) }] : []),
    ...(hasPc ? [{ name: 'Computers and browsers', kind: 'pc' as IconName, words: pcWords(st) }] : []),
    ...phones.filter((p) => p !== herePhone).map((p) => ({ name: p.name, kind: 'phone' as IconName, words: phoneWords(p.meta?.strict) })),
  ]
  const live = (w: StrictWords) => w.state === 'locked' || w.state === 'unlocked' || w.state === 'on'
  const anyOn = cells.some((c) => live(c.words))
  const anyLocked = cells.some((c) => c.words.state === 'locked')
  const LINES = 4
  const shown = cells.slice(0, LINES)
  const more = cells.length - shown.length
  return (
    <button ref={innerRef} type="button" className={cx('lock-banner strict-card click state strict-row', anyLocked && 'locked')} onClick={() => nav('/blocking/strict')}
      aria-label={`Strict Mode: ${cells.map((c) => `${c.name} ${c.words.word}`).join(', ')}`}>
      <Icon name={anyLocked ? 'lock' : anyOn ? 'lockOpen' : 'shield'} />
      <span className="col grow" style={{ minWidth: 0 }}>
        <span className="t-tm">Strict Mode</span>
        {!anyOn && <span className="t-bs c-muted">Keeps your blocks in place when it counts. You choose how to unlock.</span>}
        <span className="sr-devs" aria-hidden>
          {shown.map((c) => (
            <span key={c.name} className={cx('sr-dev', c.words.state)}>
              <Icon name={c.kind} size={18} />
              <span className="sr-name ellipsis">{c.name}</span>
              <span className="sr-state">{live(c.words) && <Icon name={c.words.icon} size={14} />}{c.words.word}</span>
            </span>
          ))}
          {more > 0 && <span className="sr-dev more">{more} more {more === 1 ? 'phone' : 'phones'}</span>}
        </span>
      </span>
      <Icon name="chevRight" className="c-faint" />
    </button>
  )
}
