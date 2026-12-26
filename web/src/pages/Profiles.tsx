// Blocking (Build 26): one page on every device. Profiles belong to the account and apply on
// computers, browsers and phones alike; adult content and hide distractions too. Only Strict Mode
// is per device: your computers share one, each phone has its own.
// A computer shows it as list and detail: everything that blocks is on the left, with its switch, and
// whatever you pick opens beside it (a profile, Strict Mode, a site's hidden parts). Loosening waits
// for the pause and can be undone (useProfileActions, shared with the phone); each row's ⋮ opens on a
// right-click too; archived profiles wait, folded, at the end.
import { useEffect, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useStore } from '../store'
import { StrictPage, useLock, useStrict } from '../strict'
import { LOCK_WHY } from '../strictLock'
import { ImportButton, canTransfer, downloadProfiles } from '../components/ProfileTransfer'
import { AdultCard, DistractionCards } from './Distractions'
import { inPhoneApp, usePhoneInfo } from '../phone'
import { isArchived, profileLine } from '../../../shared/profiles'
import type { BlockSet } from '../../../shared/model'
import { pcWords, phoneWords, type StrictWords } from '../blocking/strictWords'
import { useProfileActions } from '../blocking/useProfileActions'
import { Icon, type IconName } from '../ui/Icon'
import { Btn, PageBody, Skeleton, Switch, cx, lastCount, rememberCount, useNarrow } from '../ui/kit'
import BlockingPhone from './BlockingPhone'
import { QuickBlocksSection } from '../blocking/QuickBlocks'
import { MoreMenu } from '../ui/Menu'

/** /blocking: the phone's page; on a computer, the detail that's open before you pick one (Strict Mode). */
export default function Blocking() {
  return useNarrow() ? <BlockingPhone /> : <StrictPage />
}

/** Everything under /blocking. Phones: each address is a page of its own. */
export function BlockingLayout() {
  return useNarrow() ? <Outlet /> : <BlockingDesktop />
}

function BlockingDesktop() {
  const { blockSets, loaded, settings } = useStore()
  const { locked } = useLock()
  const nav = useNavigate()
  const { pathname } = useLocation()
  const acts = useProfileActions()
  const [archivedOpen, setArchivedOpen] = useState(false)
  const newProfile = () => nav('/blocking/browser/new')
  const active = blockSets.filter((b) => !isArchived(b))
  const archived = blockSets.filter(isArchived)
  useEffect(() => {
    if (!loaded) return
    rememberCount('profiles', active.length)
    rememberCount('adult', settings?.distractions?.adult?.on === true ? 3 : 1)
  }, [loaded, active.length, settings?.distractions?.adult?.on])
  // An archived profile opened by its address shows where it is.
  const openId = pathname.match(/^\/blocking\/browser\/([^/]+)/)?.[1]
  useEffect(() => { if (openId && archived.some((b) => b.id === openId)) setArchivedOpen(true) }, [openId]) // eslint-disable-line react-hooks/exhaustive-deps

  const row = (b: BlockSet) => {
    const gone = isArchived(b)
    const open = () => nav(`/blocking/browser/${b.id}`)
    const here = openId === b.id
    return (
      <div key={b.id} className={cx('r click blk-row', (!b.enabled || gone) && 'paused', here && 'on')} role="link" tabIndex={0} aria-label={b.name} aria-current={here ? 'true' : undefined}
        onClick={open} onKeyDown={(e) => e.target === e.currentTarget && e.key === 'Enter' && open()}>
        <span className={cx('lead-icon', b.enabled && 'on')}><Icon name={gone ? 'archive' : 'block'} /></span>
        <span className="text">
          <span className="t-bl ellipsis">{b.name}</span>
          <span className="t-bs c-muted ellipsis">{profileLine(b)}</span>
        </span>
        <span className="end" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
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
          {locked && b.enabled && <Icon name="lock" size={16} className="c-faint" />}
          {!gone && <Switch on={b.enabled} label={`${b.name} on`} disabled={locked && b.enabled} why={LOCK_WHY} onChange={(v) => acts.toggle(b, v)} />}
        </span>
      </div>
    )
  }

  return (
    <>
      <div className="page-head v2 one-line">
        <div className="title"><h1 className="t-hl">Blocking</h1></div>
        <div className="actions">
          <Btn kind="tonal" icon="add" onClick={newProfile} data-tip="New profile (N)" data-key="n">New profile</Btn>
          {canTransfer() && (
            <MoreMenu>
              <ImportButton asMenuItem />
              {blockSets.length > 0 && <button type="button" className="menu-item" onClick={() => downloadProfiles(blockSets, 'All profiles')}><Icon name="download" />Export all</button>}
            </MoreMenu>
          )}
        </div>
      </div>
      <PageBody split className="blocking">
        <div className="split-list" aria-label="What blocks">
          <StrictRow on={pathname === '/blocking' || pathname === '/blocking/strict'} />
          {/* Until the first load says what's there, the list keeps its own shape: nothing claims to be empty yet. */}
          {!loaded ? (
            <>
              <section className="col"><h2 className="sec-label">Profiles</h2><Skeleton variant="list" rows={Math.max(1, lastCount('profiles', 2))} /></section>
              <section className="col"><h2 className="sec-label">Adult content</h2><Skeleton variant="list" rows={lastCount('adult', 1)} /></section>
            </>
          ) : (
            <>
              <QuickBlocksSection desktop pauseFor={acts.pauseFor} />
              <section className="col" aria-labelledby="profiles-h">
                <h2 className="sec-label" id="profiles-h">Profiles</h2>
                <div className="rows">
                  {active.map(row)}
                  {/* The draft you're naming, or, with no profiles yet, the way to the first one. */}
                  {(openId === 'new' || active.length === 0) && (
                    <button type="button" className={cx('r click blk-row blk-new', openId === 'new' && 'on')} onClick={newProfile}>
                      <span className="lead-icon"><Icon name="add" /></span>
                      <span className="text"><span className="t-bl">New profile</span><span className="t-bs c-muted">Choose the apps and sites you want less of</span></span>
                    </button>
                  )}
                </div>
                {archived.length > 0 && (
                  <div className="rows blk-archived">
                    <button type="button" className="r click blk-arch-head" aria-expanded={archivedOpen} onClick={() => setArchivedOpen(!archivedOpen)}>
                      <span className="lead-icon"><Icon name={archivedOpen ? 'chevDown' : 'chevRight'} /></span>
                      <span className="text"><span className="t-bl">Archived</span></span>
                      <span className="end"><span className="t-bs c-muted t-num">{archived.length}</span></span>
                    </button>
                    {archivedOpen && archived.map(row)}
                  </div>
                )}
              </section>
              <AdultCard pauseFor={acts.pauseFor} />
              <DistractionCards pauseFor={acts.pauseFor} />
            </>
          )}
        </div>
        <Outlet />
      </PageBody>
      {acts.overlays}
    </>
  )
}

/** Strict Mode in the list: one line per device in the shared words (Off · Locked · Unlocked · On). */
function StrictRow({ on }: { on: boolean }) {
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
  const LINES = 3
  const shown = cells.slice(0, LINES)
  const more = cells.length - shown.length
  return (
    <button type="button" className={cx('strict-row state', on && 'on', anyLocked && 'locked')} onClick={() => nav('/blocking/strict')} aria-current={on ? 'true' : undefined}
      aria-label={`Strict Mode: ${cells.map((c) => `${c.name} ${c.words.word}`).join(', ')}`}>
      <span className={cx('lead-icon', anyOn && 'on')}><Icon name={anyLocked ? 'lock' : anyOn ? 'lockOpen' : 'shield'} /></span>
      <span className="col grow" style={{ minWidth: 0 }}>
        <span className="t-tm">Strict Mode</span>
        <span className="sr-devs" aria-hidden>
          {shown.map((c) => (
            <span key={c.name} className={cx('sr-dev', c.words.state)}>
              <Icon name={c.kind} size={14} />
              <span className="sr-name ellipsis">{c.name}</span>
              <span className="sr-state">{c.words.word}</span>
            </span>
          ))}
          {more > 0 && <span className="sr-dev more">{more} more {more === 1 ? 'phone' : 'phones'}</span>}
        </span>
      </span>
    </button>
  )
}
