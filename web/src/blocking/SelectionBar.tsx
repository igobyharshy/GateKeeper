// The contextual top bar of selection mode (M3): ✕, how many are selected, and what you can do
// with them, each action an icon with its name under it. It takes the place of the page's top bar,
// or of a sheet's title row (portalled into the sheet's header slot), while selecting.
import type { ReactNode } from 'react'
import { Icon, type IconName } from '../ui/Icon'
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

/** One action in the bar: its icon with its name under it, so nobody has to guess what a glyph does. */
export function SelAction({ icon, label, onClick, disabled, ...rest }: { icon: IconName; label: string; onClick?: () => void; disabled?: boolean; 'aria-expanded'?: boolean }) {
  return (
    <button type="button" className="sel-act" onClick={onClick} disabled={disabled} {...rest}>
      <Icon name={icon} size={22} />
      <span>{label}</span>
    </button>
  )
}
