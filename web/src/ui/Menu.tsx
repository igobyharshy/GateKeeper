// ⋮ button with a small menu of rarely used actions. Children are .menu-item buttons.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Btn, IBtn, useNarrow } from './kit'
import { Icon, type IconName } from './Icon'

const ITEMS = '.menu-item:not(:disabled)'
const EDGE = 8

/**
 * [trigger] replaces the ⋮ button (a selection bar's labelled "More").
 * Computers: the menu is placed on the window, not inside its row, so a scrolling pane never clips it: under the
 * button (over it when there's no room), or at the pointer when the row was right-clicked (ui/Desk.tsx sends
 * gk-menu). ↑ ↓ Home End walk it and a letter jumps, as in any Windows menu.
 */
export function MoreMenu({ children, label = 'More', trigger }: { children: ReactNode; label?: string; trigger?: (p: { onClick: () => void; expanded: boolean }) => ReactNode }) {
  const [open, setOpen] = useState(false)
  const [at, setAt] = useState<{ x: number; y: number } | null>(null)
  const [style, setStyle] = useState<CSSProperties>()
  const ref = useRef<HTMLDivElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const phone = useNarrow()
  const toggle = () => { setAt(null); setOpen(!open) }
  useEffect(() => {
    const el = ref.current
    if (!el || phone || trigger) return
    const h = (e: Event) => { setAt((e as CustomEvent<{ x: number; y: number }>).detail); setOpen(true) }
    el.addEventListener('gk-menu', h)
    return () => el.removeEventListener('gk-menu', h)
  }, [phone, !trigger]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!open) return
    const close = () => setOpen(false)
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) close() }
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Tab') { if (e.key === 'Escape') e.preventDefault(); close(); ref.current?.querySelector<HTMLElement>('button')?.focus(); return }
      const items = [...(menu.current?.querySelectorAll<HTMLElement>(ITEMS) ?? [])]
      if (phone || !items.length) return
      const i = items.indexOf(document.activeElement as HTMLElement)
      const letter = /^[a-z]$/i.test(e.key) && !e.ctrlKey && !e.altKey && !e.metaKey
      const next = e.key === 'ArrowDown' ? items[(i + 1) % items.length] : e.key === 'ArrowUp' ? items[(i <= 0 ? items.length : i) - 1]
        : e.key === 'Home' ? items[0] : e.key === 'End' ? items[items.length - 1]
          : letter ? [...items.slice(i + 1), ...items.slice(0, i + 1)].find((x) => x.innerText.trim().toLowerCase().startsWith(e.key.toLowerCase())) : undefined
      if (next) { next.focus(); e.preventDefault(); e.stopPropagation() } else if (letter) e.stopPropagation()
    }
    document.addEventListener('mousedown', h)
    document.addEventListener('keydown', k, true)
    // The menu stands still on the window: when what's under it moves, it closes (so does Windows).
    const moved = (e: Event) => { if (!phone && !menu.current?.contains(e.target as Node)) close() }
    window.addEventListener('scroll', moved, true)
    window.addEventListener('resize', close)
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k, true); window.removeEventListener('scroll', moved, true); window.removeEventListener('resize', close) }
  }, [open, phone])
  useLayoutEffect(() => {
    const m = menu.current, box = ref.current
    if (!open || phone || !m || !box) return
    const { offsetWidth: w, scrollHeight: h } = m
    const r = box.getBoundingClientRect()
    const fit = (x: number) => Math.max(EDGE, Math.min(x, window.innerWidth - w - EDGE))
    const tall = Math.min(h, window.innerHeight - 2 * EDGE)
    const [below, above] = at ? [at.y, at.y] : [r.bottom + 4, r.top - 4]
    const up = below + tall > window.innerHeight - EDGE && above - tall >= EDGE
    setStyle({ position: 'fixed', right: 'auto', bottom: 'auto', left: fit(at ? at.x : r.right - w < EDGE ? r.left : r.right - w), top: up ? above - tall : Math.max(EDGE, Math.min(below, window.innerHeight - tall - EDGE)),
      maxHeight: tall, transformOrigin: up ? 'bottom' : 'top', zIndex: 60 })
    m.focus({ preventScroll: true })
  }, [open, at, phone])
  return (
    <div className="pop-wrap" ref={ref} data-menu={trigger ? undefined : ''}>
      {trigger ? trigger({ onClick: toggle, expanded: open }) : <IBtn icon="moreV" label={label} onClick={toggle} aria-haspopup="menu" aria-expanded={open} />}
      {/* Kept mounted (hidden) so a file picker started from the menu survives it closing. */}
      <div className="menu" role="menu" aria-label={label} tabIndex={-1} ref={menu} hidden={!open} style={phone ? undefined : style}
        onClick={(e) => { if ((e.target as HTMLElement).closest('.menu-item')) setOpen(false) }}>{children}</div>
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
