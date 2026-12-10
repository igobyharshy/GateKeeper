// ⋮ button with a small menu of rarely used actions. Children are .menu-item buttons.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { IBtn } from './kit'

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
