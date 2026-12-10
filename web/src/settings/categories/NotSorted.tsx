// Not sorted on a phone: how unsorted time feels, and what's unsorted. Tap an item to put it in a
// category (a sheet opens where you tapped); it leaves the list, with Undo.
import { useState, type ReactNode } from 'react'
import { fmtDuration } from '../../../../shared/stats'
import { Icon } from '../../ui/Icon'
import { ListGroup, ListRow, SectionHeader, Skeleton, TopBar, cx } from '../../ui/kit'
import { haptic } from '../../ui/haptic'
import { Dot, Note, PickSheet, SaveError, useLeaving } from '../parts'
import type { SaveState } from '../You'
import { Feelings } from './Editor'
import { NEW, type CatOption, type ItemRow } from './model'

export function NotSortedList({ rating, items, more, categories, locked, notice, onRate, onAssign, onBack, save }: {
  rating: number
  /** Unsorted apps, sites and channels (null while usage loads), most time first. */
  items: ItemRow[] | null
  /** How many more there are beyond the list. */
  more: number
  categories: CatOption[]
  locked: boolean
  notice?: ReactNode
  onRate: (v: number) => void
  /** Puts the item in a category, or NEW to start one with it. */
  onAssign: (item: ItemRow, categoryId: string) => void
  onBack: () => void
  save?: SaveState
}) {
  const [picking, setPicking] = useState<ItemRow | null>(null)
  const [leaving, leave] = useLeaving()
  return (
    <>
      <TopBar title="Not sorted" back={onBack} />
      {notice}
      <div className="set-page">
        <SaveError {...save} />
        <SectionHeader title="How does unsorted time feel?" />
        <div className="set-fields">
          <Feelings value={rating} disabled={locked} onChange={(v) => { if (v != null) { haptic('tick'); onRate(v) } }} />
        </div>
        <SectionHeader title="Last 7 days" />
        {items == null ? <Skeleton variant="list" rows={5} />
          : items.length === 0 ? <Note icon="checkCircle">Everything is sorted.</Note> : (
            <ListGroup>
              {items.map((it) => (
                <ListRow key={it.key} className={cx(it.nested && 'sub', leaving.has(it.key) && 'leaving')} lead={<Icon name={it.icon} />}
                  title={it.label} sub={it.sub} meta={<span className="t-num">{fmtDuration(it.seconds)}</span>}
                  disabled={locked} onClick={locked ? undefined : () => setPicking(it)} />
              ))}
              {more > 0 && <ListRow title={<span className="c-muted">and {more} more</span>} />}
            </ListGroup>
          )}
      </div>
      {picking && (
        <PickSheet title={`Put ${picking.label} in`} value={null} onClose={() => setPicking(null)}
          options={[
            ...categories.map((c) => ({ value: c.id, label: c.label, sub: c.feeling, indent: c.depth, lead: <Dot color={c.color} /> })),
            { value: NEW, label: 'New category…', lead: <Icon name="add" /> },
          ]}
          onPick={(id) => {
            const it = picking
            setPicking(null)
            haptic('tick')
            if (id === NEW) onAssign(it, NEW)
            else leave(it.key, () => onAssign(it, id))
          }} />
      )}
    </>
  )
}
