// ⋮ button with a small menu of rarely used actions. Children are .menu-item buttons.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Btn, IBtn } from './kit'
import { Icon, type IconName } from './Icon'

/** [trigger] replaces the ⋮ button (a selection bar's labelled "More"). */
export function MoreMenu({ children, label = 'More', trigger }: { children: ReactNode; label?: string; trigger?: (p: { onClick: () => void; expanded: boolean }) => ReactNode }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', h)
    document.addEventListener('keydown', k)
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k) }
  }, [open])
  return (
    <div className="pop-wrap" ref={ref}>
      {trigger ? trigger({ onClick: () => setOpen(!open), expanded: open }) : <IBtn icon="moreV" label={label} onClick={() => setOpen(!open)} aria-expanded={open} />}
      {/* Kept mounted (hidden) so a file picker started from the menu survives it closing. */}
      <div className="menu" role="menu" hidden={!open} onClick={(e) => { if ((e.target as HTMLElement).closest('.menu-item')) setOpen(false) }}>{children}</div>
    </div>
  )
}

/**
 * M3 split button: the main action, and beside it a menu of its variants (Quick Strict: "Lock for 1 hour"
 * with other lengths in the menu). [kind] is the button style; children are .menu-item buttons.
 */
export function SplitButton({ label, icon, onClick, menuLabel, kind = 'filled', disabled, children }: {
  label: string; icon?: IconName; onClick: () => void; menuLabel: string; kind?: 'filled' | 'tonal' | 'outlined' | 'elevated'; disabled?: boolean; children: ReactNode
}) {
  return (
    <div className="split-btn">
      <Btn kind={kind} icon={icon} onClick={onClick} disabled={disabled}>{label}</Btn>
      <MoreMenu label={menuLabel} trigger={({ onClick: toggle, expanded }) => (
        <button type="button" className={`btn state ${kind} split-menu`} aria-label={menuLabel} aria-haspopup="menu" aria-expanded={expanded} onClick={toggle} disabled={disabled}>
          <Icon name="chevDown" />
        </button>
      )}>{children}</MoreMenu>
    </div>
  )
}
