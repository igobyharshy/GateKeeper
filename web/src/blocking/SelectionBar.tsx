// The contextual top bar of selection mode (M3): ✕, how many are selected, and what you can do
// with them. It takes the place of the page's top bar (or a sheet's title row) while selecting.
import type { ReactNode } from 'react'
import { IBtn, cx } from '../ui/kit'

export function SelectionBar({ count, onExit, actions, inSheet }: { count: number; onExit: () => void; actions: ReactNode; inSheet?: boolean }) {
  return (
    <div className={cx('sel-bar', inSheet ? 'in-sheet' : 'topbar')} role="toolbar" aria-label={`${count} selected`}>
      <div className="tb-row">
        <IBtn className="tb-lead" icon="close" label="Stop selecting" onClick={onExit} />
        <span className="tb-title" aria-live="polite">{count} selected</span>
        <div className="tb-actions">{actions}</div>
      </div>
    </div>
  )
}
