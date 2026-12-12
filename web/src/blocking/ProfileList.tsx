// The phone's list of profiles (owner's list 8 and 10): tap opens, the switch turns on and off,
// long-press starts selecting (the row is selected, taps add and remove). Archived profiles wait
// in a group at the end that opens in place, so nothing above it moves.
import { Icon } from '../ui/Icon'
import { Btn, Empty, Switch, cx } from '../ui/kit'
import { useLongPress } from './longPress'
import { LOCK_WHY } from '../strictLock'

export interface ProfileItem { id: string; name: string; enabled: boolean; line: string; archived: boolean }
export type Scope = 'active' | 'archived'

export interface ProfileListProps {
  items: ProfileItem[]
  /** Strict Mode locked: an on profile's switch can't be turned off. */
  locked: boolean
  /** Selection mode: the selected ids and the group it started in (the other group rests). */
  selected: Set<string> | null
  scope: Scope | null
  archivedOpen: boolean
  onArchivedOpen: (open: boolean) => void
  onOpen: (id: string) => void
  onToggle: (id: string, on: boolean) => void
  onLongPress: (id: string, scope: Scope) => void
  onSelect: (id: string) => void
  onNew: () => void
}

export function ProfileList(p: ProfileListProps) {
  const active = p.items.filter((i) => !i.archived)
  const archived = p.items.filter((i) => i.archived)
  return (
    <>
      <section className="col" aria-labelledby="profiles-h">
        <div className="sec-head"><h2 id="profiles-h">Profiles</h2></div>
        {active.length === 0 ? (
          <div className="prof-empty">
            <Empty icon="block" title="Nothing blocked yet" body="Make a profile for the apps and sites you want less of." action={<Btn kind="tonal" icon="add" onClick={p.onNew}>New profile</Btn>} />
          </div>
        ) : (
          <div className="lgroup">{active.map((it) => <Row key={it.id} {...p} it={it} group="active" />)}</div>
        )}
      </section>
      {archived.length > 0 && (
        <section className="col prof-archived" aria-label="Archived profiles">
          <div className="lgroup">
            <div className={cx('lrow', p.scope === 'active' && 'resting')}>
              <button type="button" className="lrow-main" aria-expanded={p.archivedOpen} onClick={() => p.onArchivedOpen(!p.archivedOpen)} disabled={p.scope === 'active'}>
                <span className="lrow-lead box"><Icon name="archive" /></span>
                <span className="lrow-text"><span className="lrow-title">Archived</span></span>
              </button>
              <span className="lrow-meta t-num">{archived.length}</span>
              <Icon name={p.archivedOpen ? 'chevUp' : 'chevDown'} className="lrow-chev" />
            </div>
            {p.archivedOpen && archived.map((it) => <Row key={it.id} {...p} it={it} group="archived" />)}
          </div>
        </section>
      )}
    </>
  )
}

function Row({ it, group, ...p }: { it: ProfileItem; group: Scope } & ProfileListProps) {
  const selecting = !!p.selected
  const resting = selecting && p.scope !== group
  const sel = !!p.selected?.has(it.id)
  const lp = useLongPress(selecting ? null : () => p.onLongPress(it.id, group))
  return (
    <div className={cx('lrow two prof-row', it.enabled && 'on', sel && 'sel', resting && 'resting', it.archived && 'archived')}>
      <button type="button" className="lrow-main" {...lp} disabled={resting} aria-pressed={selecting ? sel : undefined}
        onClick={() => (selecting ? p.onSelect(it.id) : p.onOpen(it.id))}>
        <span className="lrow-lead box">{sel ? <Icon name="check" /> : <Icon name={it.archived ? 'archive' : 'block'} />}</span>
        <span className="lrow-text">
          <span className="lrow-title">{it.name}</span>
          <span className="lrow-sub">{it.line}</span>
        </span>
      </button>
      {!it.archived && (
        <span className={cx('lrow-trail', selecting && 'resting')}>
          {p.locked && it.enabled && !selecting && <Icon name="lock" size={18} className="c-faint" />}
          <Switch on={it.enabled} label={`${it.name} on`} disabled={selecting || (p.locked && it.enabled)} why={p.locked && it.enabled && !selecting ? LOCK_WHY : undefined} onChange={(v) => p.onToggle(it.id, v)} />
        </span>
      )}
    </div>
  )
}
