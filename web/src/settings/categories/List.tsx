// Categories on a phone: Not sorted first, then every category as a tree, then "Where does it go?".
// Reordering is a mode with Move up / Move down (touch never fires drag and drop).
import { useState, type ReactNode } from 'react'
import { fmtDuration } from '../../../../shared/stats'
import { Icon } from '../../ui/Icon'
import { Btn, Empty, Fab, Field, IBtn, ListGroup, ListRow, SectionHeader, Skeleton, TopBar, cx } from '../../ui/kit'
import { haptic } from '../../ui/haptic'
import { LOCK_WHY } from '../../strictLock'
import { Dot, SaveError } from '../parts'
import type { SaveState } from '../You'
import type { CatRow, NotSortedSummary, TestResult } from './model'

export function CategoryList({ rows, notSorted, loading, locked, notice, onOpen, onNotSorted, onNew, onMove, test, onBack, save }: {
  rows: CatRow[]; notSorted: NotSortedSummary; loading?: boolean; locked: boolean
  /** Shown under the top bar (Strict Mode). */
  notice?: ReactNode
  onOpen: (id: string) => void; onNotSorted: () => void; onNew: () => void
  /** One step up (-1) or down (1) among its siblings. */
  onMove: (id: string, dir: -1 | 1) => void
  test: (q: string) => TestResult
  onBack: () => void; save?: SaveState
}) {
  const [reordering, setReordering] = useState(false)
  const siblings = (r: CatRow) => rows.filter((x) => x.parentId === r.parentId)
  const time = (s: number | null) => (s == null ? ' ' : s > 0 ? fmtDuration(s) : '')
  const canReorder = !locked && rows.length > 1
  return (
    <>
      <TopBar title={reordering ? 'Reorder' : 'Categories'} back={reordering ? () => setReordering(false) : onBack}
        actions={reordering ? <Btn kind="text" onClick={() => setReordering(false)}>Done</Btn>
          : canReorder ? <IBtn icon="reorder" label="Reorder" onClick={() => setReordering(true)} /> : null} />
      {notice}
      <div className="set-page cat-page">
        <SaveError {...save} />
        {!reordering && (
          <ListGroup className="set-first">
            <ListRow box lead={<Dot color="var(--outline-variant)" />} title="Not sorted" trail="chev" onClick={onNotSorted}
              sub={notSorted.seconds == null ? ' ' : notSorted.seconds > 0 ? `${fmtDuration(notSorted.seconds)} in the last 7 days · ${notSorted.feeling}` : `Everything is sorted · ${notSorted.feeling}`} />
          </ListGroup>
        )}
        {loading ? (
          <><SectionHeader title="Your categories" /><Skeleton variant="list" remember="categories" /></>
        ) : rows.length === 0 ? (
          <Empty icon="category" title="No categories yet" body="Sort apps and sites into groups, and say how that time feels."
            action={locked ? undefined : <Btn kind="tonal" icon="add" onClick={onNew}>New category</Btn>} />
        ) : (
          <>
            <SectionHeader title={reordering ? 'Move within the same group' : 'Your categories'} action={reordering ? undefined : <span className="t-bs c-muted">Last 7 days</span>} />
            <ListGroup className={cx('cat-rows', reordering && 'reordering')}>
              {rows.map((r) => {
                const sib = siblings(r)
                const at = sib.findIndex((x) => x.id === r.id)
                return (
                  <ListRow key={r.id} box className={`depth-${Math.min(r.depth, 3)}`} lead={<Dot color={r.color} />} title={r.name}
                    sub={r.inheritedFrom ? `${r.feeling}, from ${r.inheritedFrom}` : r.feeling}
                    meta={reordering ? undefined : <span className="t-num">{time(r.seconds)}</span>}
                    onClick={reordering ? undefined : () => onOpen(r.id)} trail={reordering ? (
                      <span className="cat-move">
                        <IBtn icon="arrowUp" label={`Move ${r.name} up`} disabled={at <= 0} onClick={() => { haptic('tick'); onMove(r.id, -1) }} />
                        <IBtn icon="arrowDown" label={`Move ${r.name} down`} disabled={at >= sib.length - 1} onClick={() => { haptic('tick'); onMove(r.id, 1) }} />
                      </span>
                    ) : 'chev'} />
                )
              })}
            </ListGroup>
          </>
        )}
        {!reordering && !loading && rows.length > 0 && <WhereDoesItGo test={test} />}
      </div>
      {!reordering && !loading && rows.length > 0 && <Fab icon="add" label="New category" onClick={onNew} why={locked ? LOCK_WHY : undefined} />}
    </>
  )
}

/** Type an app, site or title: the category it lands in and why, and any others that also match. */
export function WhereDoesItGo({ test }: { test: (q: string) => TestResult }) {
  const [q, setQ] = useState('')
  const res = q.trim() ? test(q.trim()) : null
  return (
    <>
      <SectionHeader title="Where does it go?" />
      <div className="set-fields cat-test">
        <Field value={q} onChange={setQ} placeholder="An app, site or title" />
        {res && (
          res.winner ? (
            <div className="cat-test-result" aria-live="polite">
              <span className="cat-test-line"><Dot color={res.winner.color} /><span className="t-bl grow">{res.winner.path}</span><span className="t-bm c-muted">{res.winner.feeling}</span></span>
              <span className="t-bm c-muted">{res.winner.rule}</span>
              {res.others.length > 0 && (
                <div className="cat-test-others">
                  <span className="t-ll">Also matches</span>
                  {res.others.map((o) => <span key={o.path} className="t-bm"><b>{o.path}</b> · {o.rule} <span className="c-muted">({o.why})</span></span>)}
                </div>
              )}
            </div>
          ) : (
            <span className="cat-test-line t-bm c-muted" aria-live="polite"><Icon name="info" size={18} />Not sorted: no category matches it.</span>
          )
        )}
      </div>
    </>
  )
}
