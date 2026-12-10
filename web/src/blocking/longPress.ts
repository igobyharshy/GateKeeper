// Long-press (the Android pattern everyone knows): hold a row for half a second to start selecting.
// A light tick confirms it (DESIGN.md, Motion & Haptics). The click that ends a long-press is
// swallowed, so holding never also opens the row. The context-menu key (or the WebView's own
// long-press event) does the same, so selection is reachable without a finger.
import { useRef, type MouseEvent, type PointerEvent } from 'react'
import { haptic } from '../ui/haptic'

export const LONG_PRESS_MS = 500
const SLOP_PX = 10

export interface LongPressHandlers {
  onPointerDown?: (e: PointerEvent) => void
  onPointerMove?: (e: PointerEvent) => void
  onPointerUp?: () => void
  onPointerLeave?: () => void
  onPointerCancel?: () => void
  onContextMenu?: (e: MouseEvent) => void
  onClickCapture?: (e: MouseEvent) => void
}

/** Handlers to spread on the element; [onLong] null turns long-press off. */
export function useLongPress(onLong: (() => void) | null, ms = LONG_PRESS_MS): LongPressHandlers {
  const timer = useRef<number | undefined>(undefined)
  const start = useRef<{ x: number; y: number } | null>(null)
  const fired = useRef(false)
  const cb = useRef(onLong)
  cb.current = onLong
  const cancel = () => { window.clearTimeout(timer.current); start.current = null }
  const fire = () => { fired.current = true; start.current = null; haptic('tick'); cb.current?.() }
  // The click that ends a long-press is swallowed even after the list has switched to selecting
  // (and turned long-press off), or it would unselect the row it just selected.
  const swallow = (e: MouseEvent) => {
    if (!fired.current) return
    e.preventDefault()
    e.stopPropagation()
    fired.current = false
  }
  if (!onLong) return { onClickCapture: swallow }
  return {
    onPointerDown: (e) => {
      if (e.button !== 0) return
      fired.current = false
      start.current = { x: e.clientX, y: e.clientY }
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(fire, ms)
    },
    onPointerMove: (e) => {
      const s = start.current
      if (s && Math.hypot(e.clientX - s.x, e.clientY - s.y) > SLOP_PX) cancel()
    },
    onPointerUp: cancel,
    onPointerLeave: cancel,
    onPointerCancel: cancel,
    onContextMenu: (e) => {
      e.preventDefault()
      if (fired.current) return
      cancel()
      fire()
    },
    onClickCapture: swallow,
  }
}

/** The same gesture for every row of a list: `for(key)` gives one row's handlers ([onLong] null turns it off). */
export function useLongPressFor<K>(onLong: ((key: K) => void) | null, ms = LONG_PRESS_MS): (key: K) => LongPressHandlers {
  const key = useRef<K | null>(null)
  const h = useLongPress(onLong ? () => { if (key.current !== null) onLong(key.current) } : null, ms)
  return (k: K) => (onLong ? {
    ...h,
    onPointerDown: (e) => { key.current = k; h.onPointerDown?.(e) },
    onContextMenu: (e) => { key.current = k; h.onContextMenu?.(e) },
  } : { onClickCapture: h.onClickCapture })
}
