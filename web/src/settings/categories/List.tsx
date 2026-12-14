// Categories on a phone: Not sorted first, then every category as a tree, then "Where would this go?".
// Hold a row (or press its handle) and drag: up or down to reorder, onto another to put it inside,
// left to take it out. "Move to…" on a category's page does the same without dragging.
import { useMemo, useState, type ReactNode } from 'react'
import { fmtDuration } from '../../../../shared/stats'
import { visibleRows, type Drop, type TreeCat } from '../../../../shared/catTree'
import { Icon } from '../../ui/Icon'
import { Btn, Empty, Fab, Field, IBtn, ListGroup, ListRow, SectionHeader, Skeleton, TopBar, cx } from '../../ui/kit'
import { LOCK_WHY } from '../../strictLock'
import { Dot, SaveError } from '../parts'
import type { SaveState } from '../You'
import type { CatRow, NotSortedSummary, TestResult } from './model'
import { useClosed } from './tree'
import { useTreeDrag } from './useTreeDrag'

/** Pixels per level (--space-4). */
const INDENT = 16

export function CategoryList({ rows, notSorted, loading, locked, notice, onOpen, onNotSorted, onNew, onDrop, test, onBack, save }: {
  rows: CatRow[]; notSorted: NotSortedSummary; loading?: boolean; locked: boolean
  /** Shown under the top bar (Strict Mode). */
  notice?: ReactNode
  onOpen: (id: string) => void; onNotSorted: () => void; onNew: () => void
  /** A category dropped somewhere new (shared/catTree.ts says where). */
  onDrop: (id: string, drop: Drop) => void
  test: (q: string) => TestResult
  onBack: () => void; save?: SaveState
}) {
  const time = (s: number | null) => (s == null ? ' ' : s > 0 ? fmtDuration(s) : '')
  const [closed, toggle] = useClosed()
  // The tree as the rows give it (already in order): positions are places among siblings.
  const cats = useMemo<TreeCat[]>(() => {
    const seen = new Map<string | null, number>()
    return rows.map((r) => { const i = seen.get(r.parentId) ?? 0; seen.set(r.parentId, i + 1); return { id: r.id, parent_id: r.parentId, position: i, name: r.name } })
  }, [rows])
  const visible = useMemo(() => visibleRows(cats, closed), [cats, closed])
  const byId = useMemo(() => new Map(rows.map((r) => [r.id, r])), [rows])
  const parents = useMemo(() => new Set(rows.map((r) => r.parentId).filter(Boolean)), [rows])
  const { box, state, rowDown, handleDown } = useTreeDrag({ cats, rows: visible, indent: INDENT, disabled: locked, onDrop })
  const dragging = state?.id ?? null
  const inside = (id: string) => { for (let r = byId.get(id); r?.parentId; r = byId.get(r.parentId)) if (r.parentId === dragging) return true; return false }
  const nested = parents.size > 0
  return (
    <>
      <TopBar title="Categories" back={onBack} />
      {notice}
      <div className="set-page cat-page">
        <SaveError {...save} />
        <ListGroup className="set-first">
          <ListRow box lead={<Dot color="var(--outline-variant)" />} title="Not sorted" trail="chev" onClick={onNotSorted}
            sub={notSorted.seconds == null ? ' ' : notSorted.seconds > 0 ? `${fmtDuration(notSorted.seconds)} in the last 7 days · ${notSorted.feeling}` : `Everything is sorted · ${notSorted.feeling}`} />
        </ListGroup>
        {loading ? (
          <><SectionHeader title="Your categories" /><Skeleton variant="list" remember="categories" /></>
        ) : rows.length === 0 ? (
          <Empty icon="category" title="No categories yet" body="Sort apps and sites into groups, and say how that time feels."
            action={locked ? undefined : <Btn kind="tonal" icon="add" onClick={onNew}>New category</Btn>} />
        ) : (
          <>
            <SectionHeader title="Your categories" action={<span className="t-bs c-muted">Last 7 days</span>} />
            <div className={cx('lgroup cat-rows', nested && 'nested', dragging && 'is-dragging')} ref={box}>
              {visible.map(({ id, depth }) => {
                const r = byId.get(id)!
                const kids = parents.has(id)
                const open = !closed.has(id)
                return (
                  <div key={id} data-row-id={id} onPointerDown={rowDown(id)}
                    className={cx('lrow two cat-row', `depth-${Math.min(depth, 3)}`, (dragging === id || (dragging && inside(id))) && 'dragging', state?.drop?.kind === 'into' && state.drop.row === id && 'drop-into')}>
                    {nested && (kids
                      ? <IBtn className="cat-fold" data-nodrag icon={open ? 'chevDown' : 'chevRight'} aria-expanded={open} label={`${open ? 'Hide' : 'Show'} what’s inside ${r.name}`} onClick={() => toggle(id)} />
                      : <span className="cat-fold" aria-hidden />)}
                    <button type="button" className="lrow-main" onClick={() => onOpen(id)}>
                      <span className="lrow-lead box"><Dot color={r.color} /></span>
                      <span className="lrow-text">
                        <span className="lrow-title">{r.name}</span>
                        <span className="lrow-sub">{r.inheritedFrom ? `${r.feeling}, from ${r.inheritedFrom}` : r.feeling}</span>
                      </span>
                    </button>
                    <span className="lrow-meta t-num">{time(r.seconds)}</span>
                    {!locked && <span className="cat-handle" onPointerDown={handleDown(id)} aria-hidden><Icon name="drag" /></span>}
                  </div>
                )
              })}
              {state?.line && <div className="tree-line" style={{ top: state.line.top, left: `calc(var(--space-4) + ${state.line.left}px)` }} aria-hidden />}
            </div>
            {state && <div className="drag-ghost t-ll" style={{ transform: `translate(${state.x - 40}px, ${state.y - 64}px)` }} aria-hidden>{byId.get(state.id)?.name}</div>}
          </>
        )}
        {!loading && rows.length > 0 && <WhereWouldThisGo test={test} />}
      </div>
      {!loading && rows.length > 0 && <Fab icon="add" label="New category" onClick={onNew} why={locked ? LOCK_WHY : undefined} />}
    </>
  )
}

/** Type an app, site or title: the category it lands in and why, and any others that also match. */
export function WhereWouldThisGo({ test }: { test: (q: string) => TestResult }) {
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
