// Drag categories to reorder and nest them: one pointer-driven drag for the PC tree and the phone
// list (HTML drag and drop never fires for touch). Where a drop lands is decided in
// shared/catTree.ts; this hook follows the pointer, scrolls near the edges and draws the preview.
//
// Mouse: press and move. Touch: hold a row (or press its handle) and move; the page doesn't scroll
// while you drag. Esc cancels. Moving left or right by one indent changes the level.
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { dropAt, type Drop, type TreeCat, type VisibleRow } from '../../../../shared/catTree'
import { haptic } from '../../ui/haptic'

const HOLD_MS = 380
const SLOP = 8

export interface Line { top: number; left: number }
export interface DragState { id: string; drop: Drop | null; line: Line | null; x: number; y: number }

export function useTreeDrag({ cats, rows, indent, disabled, onDrop }: {
  cats: TreeCat[]; rows: VisibleRow[]
  /** Pixels per level, as the rows are indented. */
  indent: number
  disabled?: boolean
  onDrop: (id: string, drop: Drop) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<DragState | null>(null)
  const live = useRef<{ id: string; sx: number; drop: Drop | null; pointer: number } | null>(null)
  const pending = useRef<{ id: string; sx: number; sy: number; pointer: number; touch: boolean; timer?: number } | null>(null)
  const latest = useRef({ cats, rows, indent, onDrop })
  latest.current = { cats, rows, indent, onDrop }
  const scroll = useRef<{ el: Element | null; v: number; raf: number }>({ el: null, v: 0, raf: 0 })
  const last = useRef({ x: 0, y: 0 })

  const measure = useCallback((x: number, y: number) => {
    const d = live.current
    const el = box.current
    if (!d || !el) return
    const { cats, rows, indent } = latest.current
    const nodes = [...el.querySelectorAll<HTMLElement>('[data-row-id]')]
    if (!nodes.length) return
    let over = nodes.findIndex((n) => { const r = n.getBoundingClientRect(); return y >= r.top && y < r.bottom })
    if (over < 0) over = y < nodes[0].getBoundingClientRect().top ? 0 : nodes.length - 1
    const node = nodes[over]
    const r = node.getBoundingClientRect()
    const frac = Math.min(1, Math.max(0, (y - r.top) / r.height))
    const idx = rows.findIndex((row) => row.id === node.dataset.rowId)
    const drop = idx < 0 ? null : dropAt(cats, rows, d.id, idx, frac, Math.round((x - d.sx) / indent))
    if (drop && (drop.kind !== d.drop?.kind || drop.parent !== d.drop?.parent || drop.index !== d.drop?.index)) haptic('tick')
    d.drop = drop
    let line: Line | null = null
    if (drop?.kind === 'between') {
      const base = el.getBoundingClientRect()
      const anchor = nodes.find((n) => n.dataset.rowId === drop.row)
      if (anchor) {
        const a = anchor.getBoundingClientRect()
        line = { top: (drop.side === 'after' ? a.bottom : a.top) - base.top, left: drop.depth * indent }
      }
    }
    setState({ id: d.id, drop, line, x, y })
  }, [])

  const stopScroll = () => { cancelAnimationFrame(scroll.current.raf); scroll.current.v = 0 }
  const autoScroll = useCallback((y: number) => {
    const el = scrollParent(box.current)
    const top = el === document.scrollingElement ? 0 : (el as HTMLElement).getBoundingClientRect().top
    const bottom = el === document.scrollingElement ? window.innerHeight : (el as HTMLElement).getBoundingClientRect().bottom
    const edge = 56
    const v = y < top + edge ? -Math.ceil((top + edge - y) / 6) : y > bottom - edge ? Math.ceil((y - (bottom - edge)) / 6) : 0
    scroll.current.el = el
    if (v === scroll.current.v) return
    scroll.current.v = v
    cancelAnimationFrame(scroll.current.raf)
    if (!v) return
    const step = () => {
      if (!live.current || !scroll.current.v) return
      scroll.current.el?.scrollBy(0, scroll.current.v)
      measure(last.current.x, last.current.y)
      scroll.current.raf = requestAnimationFrame(step)
    }
    scroll.current.raf = requestAnimationFrame(step)
  }, [measure])

  const end = useCallback((commit: boolean) => {
    const d = live.current
    live.current = null
    stopScroll()
    document.documentElement.classList.remove('tree-dragging')
    setState(null)
    if (commit && d?.drop) { haptic('confirm'); latest.current.onDrop(d.id, d.drop) }
  }, [])

  const begin = useCallback((id: string, sx: number, x: number, y: number, pointer: number) => {
    live.current = { id, sx, drop: null, pointer }
    document.documentElement.classList.add('tree-dragging')
    haptic('tick')
    measure(x, y)
  }, [measure])

  // While a drag (or a hold that may become one) is on: follow the pointer, keep the page still.
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const p = pending.current
      if (p && e.pointerId === p.pointer && !live.current) {
        const far = Math.hypot(e.clientX - p.sx, e.clientY - p.sy) > SLOP
        if (far && p.touch) { clearTimeout(p.timer); pending.current = null; return } // a scroll, not a hold
        if (far) { pending.current = null; begin(p.id, p.sx, e.clientX, e.clientY, p.pointer) }
        return
      }
      if (!live.current || e.pointerId !== live.current.pointer) return
      last.current = { x: e.clientX, y: e.clientY }
      measure(e.clientX, e.clientY)
      autoScroll(e.clientY)
    }
    const up = (e: PointerEvent) => {
      if (pending.current?.pointer === e.pointerId) { clearTimeout(pending.current.timer); pending.current = null }
      if (live.current?.pointer === e.pointerId) {
        // The click that follows a mouse drag must not open the row.
        const swallow = (ev: Event) => { ev.stopPropagation(); ev.preventDefault() }
        window.addEventListener('click', swallow, { capture: true, once: true })
        setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 0)
        end(e.type === 'pointerup')
      }
    }
    const touch = (e: TouchEvent) => { if (live.current) e.preventDefault() }
    const menu = (e: Event) => { if (live.current || pending.current?.touch) e.preventDefault() }
    const key = (e: KeyboardEvent) => { if (live.current && e.key === 'Escape') { e.preventDefault(); end(false) } }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    window.addEventListener('touchmove', touch, { passive: false })
    window.addEventListener('contextmenu', menu)
    window.addEventListener('keydown', key, true)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      window.removeEventListener('touchmove', touch)
      window.removeEventListener('contextmenu', menu)
      window.removeEventListener('keydown', key, true)
    }
  }, [begin, end, measure, autoScroll])
  useEffect(() => () => { if (live.current) end(false) }, [end])

  /** On a row: press and move (mouse), or hold (touch). */
  const rowDown = (id: string) => (e: ReactPointerEvent) => {
    if (disabled || e.button !== 0 || live.current) return
    if ((e.target as Element).closest('[data-nodrag]')) return
    const touch = e.pointerType !== 'mouse'
    const p = { id, sx: e.clientX, sy: e.clientY, pointer: e.pointerId, touch } as NonNullable<typeof pending.current>
    if (touch) p.timer = window.setTimeout(() => { if (pending.current === p) { pending.current = null; begin(id, p.sx, p.sx, p.sy, p.pointer) } }, HOLD_MS)
    pending.current = p
  }
  /** On the handle: a drag starts at once, for touch too. */
  const handleDown = (id: string) => (e: ReactPointerEvent) => {
    if (disabled || e.button !== 0 || live.current) return
    e.stopPropagation()
    if (e.pointerType === 'mouse') { pending.current = { id, sx: e.clientX, sy: e.clientY, pointer: e.pointerId, touch: false }; return }
    begin(id, e.clientX, e.clientX, e.clientY, e.pointerId)
  }
  return { box, state, rowDown, handleDown, cancel: () => end(false) }
}

function scrollParent(el: Element | null): Element {
  for (let n = el?.parentElement; n; n = n.parentElement) {
    const o = getComputedStyle(n).overflowY
    if ((o === 'auto' || o === 'scroll') && n.scrollHeight > n.clientHeight) return n
  }
  return document.scrollingElement ?? document.documentElement
}
