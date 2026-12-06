// Blocking (Build 26): one page on every device. Profiles belong to the account and apply on
// computers, browsers and phones alike; adult content and hide distractions too. Only Strict Mode
// is per device: your computers share one, each phone has its own.
import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { NewProfileSheet } from './ProfileEditor'
import { useStore } from '../store'
import { supabase } from '../supabase'
import { StrictCard, useStrict } from '../strict'
import { shortSummary } from './Blocking'
import { ImportButton, canTransfer, downloadProfiles } from '../components/ProfileTransfer'
import { AdultCard, DistractionCards } from './Distractions'
import { inPhoneApp, openPhone, usePhoneInfo } from '../phone'
import type { BlockSet, Device } from '../../../shared/model'
import { Icon } from '../ui/Icon'
import { Btn, Empty, Switch, cx } from '../ui/kit'
import { MoreMenu } from '../ui/Menu'

const count = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`

export default function Blocking() {
  const { devices, blockSets, blockSetsChanged, toast } = useStore()
  const { locked } = useStrict()
  const nav = useNavigate()
  const phones = devices.filter((d) => d.kind === 'android')
  const loc = useLocation()
  const [creating, setCreating] = useState(!!(loc.state as { create?: boolean } | null)?.create)
  const newProfile = () => setCreating(true)
  const hasPc = devices.some((d) => d.kind !== 'android')

  const toggleSet = async (b: BlockSet, on: boolean) => {
    const r = await supabase.from('block_sets').update({ enabled: on }).eq('id', b.id)
    if (r.error) { toast(locked ? 'Strict Mode is on. Unlock it to turn a profile off.' : r.error.message); return }
    await blockSetsChanged()
  }

  return (
    <>
      <div className="page-head v2">
        <div className="title"><h1 className="t-hl">Blocking</h1></div>
        <div className="actions">
          <Btn kind="tonal" icon="add" onClick={newProfile}>New profile</Btn>
          {canTransfer() && (
            <MoreMenu>
              <ImportButton asMenuItem />
              {blockSets.length > 0 && <button type="button" className="menu-item" onClick={() => downloadProfiles(blockSets, 'All profiles')}><Icon name="download" />Export all</button>}
            </MoreMenu>
          )}
        </div>
      </div>

      <section className="col gap-8">
        <h2 className="sec-label">Strict Mode</h2>
        <div className="col gap-8">
          {(hasPc || !phones.length) && <StrictCard title="Computers" icon="pc" />}
          {phones.map((ph) => <PhoneStrictCard key={ph.id} phone={ph} />)}
        </div>
      </section>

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
                  <Switch on={b.enabled} label={`${b.name} on`} onChange={(v) => toggleSet(b, v)} />
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
      <AdultCard />
      <DistractionCards />
      {creating && <NewProfileSheet onClose={() => setCreating(false)} />}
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

/** A phone's own Strict Mode. In the phone app, this phone's opens its Strict Mode screen. */
function PhoneStrictCard({ phone }: { phone: Device }) {
  const info = usePhoneInfo()
  const here = inPhoneApp() && info?.deviceId === phone.id
  const s = here && info?.strict ? info.strict : phone.meta?.strict
  const status = !s ? 'Not reported yet' : !s.on ? 'Off' : s.locked ? 'Locked · you can add, not remove' : 'Unlocked for now'
  const open = () => openPhone('/phone/strict')
  return (
    <div className={cx('lock-banner', here && 'strict-card click state', s?.on && s.locked && 'locked')} role={here ? 'link' : undefined} tabIndex={here ? 0 : undefined}
      onClick={here ? open : undefined} onKeyDown={here ? (e) => e.key === 'Enter' && open() : undefined}>
      <Icon name={s?.on ? (s.locked ? 'lock' : 'lockOpen') : 'phone'} />
      <div className="col grow">
        <span className="t-tm">{here ? 'This phone' : phone.name}</span>
        <span className="t-bs c-muted">{status}{!here && s ? ' · change it on the phone' : ''}</span>
      </div>
      {here && <Icon name="chevRight" className="c-faint" />}
    </div>
  )
}
