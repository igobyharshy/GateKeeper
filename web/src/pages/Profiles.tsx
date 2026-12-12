// Blocking (Build 26): one page on every device. Profiles belong to the account and apply on
// computers, browsers and phones alike; adult content and hide distractions too. Only Strict Mode
// is per device: your computers share one, each phone has its own.
import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store'
import { supabase } from '../supabase'
import { useLock, useStrict } from '../strict'
import { LOCK_WHY } from '../strictLock'
import { shortSummary } from './Blocking'
import { ImportButton, canTransfer, downloadProfiles } from '../components/ProfileTransfer'
import { AdultCard, DistractionCards } from './Distractions'
import { inPhoneApp, usePhoneInfo } from '../phone'
import type { BlockSet, Device } from '../../../shared/model'
import { Icon } from '../ui/Icon'
import { Btn, Empty, Switch, cx, rememberCount, useNarrow } from '../ui/kit'
import BlockingPhone from './BlockingPhone'
import { MoreMenu } from '../ui/Menu'

const count = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`

// Phones get their own page (BlockingPhone.tsx); this one is the computer's, unchanged.
export default function Blocking() {
  return useNarrow() ? <BlockingPhone /> : <BlockingDesktop />
}

function BlockingDesktop() {
  const { devices, blockSets, blockSetsChanged, toast, loaded, settings } = useStore()
  const { locked } = useLock()
  const nav = useNavigate()
  const phones = devices.filter((d) => d.kind === 'android')
  const newProfile = () => nav('/blocking/browser/new')
  const hasPc = devices.some((d) => d.kind !== 'android')
  useEffect(() => {
    if (!loaded) return
    rememberCount('profiles', blockSets.length)
    rememberCount('adult', settings?.distractions?.adult?.on === true ? 2 : 1)
  }, [loaded, blockSets.length, settings?.distractions?.adult?.on])
  const transfer = canTransfer() && (
    <MoreMenu>
      <ImportButton asMenuItem />
      {blockSets.length > 0 && <button type="button" className="menu-item" onClick={() => downloadProfiles(blockSets, 'All profiles')}><Icon name="download" />Export all</button>}
    </MoreMenu>
  )

  const toggleSet = async (b: BlockSet, on: boolean) => {
    const r = await supabase.from('block_sets').update({ enabled: on }).eq('id', b.id)
    if (r.error) { toast(locked ? 'Strict Mode is on. Unlock it to turn a profile off.' : r.error.message); return }
    await blockSetsChanged()
  }

  return (
    <>
      <div className="page-head v2 one-line">
        <div className="title"><h1 className="t-hl">Blocking</h1></div>
        <div className="actions">
          <Btn kind="tonal" icon="add" onClick={newProfile}>New profile</Btn>
          {transfer}
        </div>
      </div>

      <StrictRow phones={phones} hasPc={hasPc} />

      <section className="col gap-8">
        <h2 className="sec-label">Profiles</h2>
        {blockSets.length === 0 ? (
          <div className="card pad"><Empty icon="block" title="Nothing blocked yet" action={<Btn kind="tonal" icon="add" onClick={newProfile}>New profile</Btn>} /></div>
        ) : (
          <div className="rows">
            {blockSets.map((b) => (
              <div key={b.id} className={cx('r click blk-row', !b.enabled && 'paused')} role="link" tabIndex={0}
                onClick={() => nav(`/blocking/browser/${b.id}`)} onKeyDown={(e) => e.key === 'Enter' && nav(`/blocking/browser/${b.id}`)}>
                <span className={cx('lead-icon', b.enabled && 'on')}><Icon name="block" /></span>
                <span className="text">
                  <span className="t-bl ellipsis">{b.name}</span>
                  <span className="t-bs c-muted ellipsis">{contents(b)}{b.enabled ? ` · ${shortSummary(b.config)}` : ' · Off'}</span>
                </span>
                <span className="end" onClick={(e) => e.stopPropagation()}>
                  <Switch on={b.enabled} label={`${b.name} on`} disabled={locked && b.enabled} why={LOCK_WHY} onChange={(v) => toggleSet(b, v)} />
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
      <AdultCard />
      <DistractionCards />
    </>
  )
}

/** "23 rules", "23 rules · Reels, Shorts". */
function contents(b: BlockSet): string {
  const n = b.config.block.length
  const sections = b.config.phone?.sections?.length ?? 0
  const parts = [n || !sections ? count(n, 'rule') : '']
  if (sections) parts.push(count(sections, 'app section'))
  if (b.config.phone?.allSites) parts.push('every website')
  return parts.filter(Boolean).join(' · ')
}

/** Strict Mode, one row for every device: how each stands. Opens the Strict Mode page. */
function StrictRow({ phones, hasPc }: { phones: Device[]; hasPc: boolean }) {
  const nav = useNavigate()
  const { st, locked } = useStrict()
  const info = usePhoneInfo()
  const phoneState = (ph: Device) => {
    const here = inPhoneApp() && info?.deviceId === ph.id
    const s = here && info?.strict ? info.strict : ph.meta?.strict
    return { here, on: !!s?.on, locked: !!s?.on && !!s?.locked }
  }
  const parts: string[] = []
  if (hasPc || !phones.length) parts.push(`Computers ${!st.enabled ? 'off' : locked ? 'locked' : 'on'}`)
  for (const ph of phones) { const p = phoneState(ph); parts.push(`${p.here ? 'This phone' : ph.name} ${!p.on ? 'off' : p.locked ? 'locked' : 'on'}`) }
  const anyLocked = locked || phones.some((ph) => phoneState(ph).locked)
  const anyOn = st.enabled || phones.some((ph) => phoneState(ph).on)
  return (
    <button type="button" className={cx('lock-banner strict-card click state strict-row', anyLocked && 'locked')} onClick={() => nav('/blocking/strict')}>
      <Icon name={anyLocked ? 'lock' : anyOn ? 'lockOpen' : 'shield'} />
      <span className="col grow" style={{ minWidth: 0 }}>
        <span className="t-tm">Strict Mode</span>
        <span className="t-bs c-muted ellipsis">{parts.join(' · ')}</span>
      </span>
      <Icon name="chevRight" className="c-faint" />
    </button>
  )
}
