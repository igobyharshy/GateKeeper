// Things the database can't take back, made undoable by waiting: "stop sharing" and "cancel link"
// are deleted or ended for good, so they run only once the Undo time has passed. The wait lives
// here, not in a page, so leaving the page doesn't lose it.
import { useSyncExternalStore } from 'react'

/** How long the Undo snackbar stays (the app's action-snackbar time; passed on explicitly so the two can't drift). */
export const UNDO_MS = 8000

interface Pending { run: () => Promise<void>; onFail: (e: unknown) => void; onStart?: () => void; timer: ReturnType<typeof setTimeout>; started: boolean }
const pending = new Map<string, Pending>()
let ids: ReadonlySet<string> = new Set()
const subs = new Set<() => void>()
const publish = () => { ids = new Set(pending.keys()); subs.forEach((f) => f()) }
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }

/** Share ids waiting to end: hide them everywhere, and don't let a refresh bring them back. */
export const usePendingEnds = (): ReadonlySet<string> => useSyncExternalStore(subscribe, () => ids)

let listening = false
function flushWhenHidden() {
  if (listening || typeof document === 'undefined') return
  listening = true
  // Closing or hiding the app must not leave someone seeing your days: do it now (privacy first).
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushPendingEnds() })
  window.addEventListener('pagehide', flushPendingEnds)
}

async function settle(id: string) {
  const p = pending.get(id)
  if (!p || p.started) return
  p.started = true
  clearTimeout(p.timer)
  p.onStart?.()
  try { await p.run() } catch (e) { p.onFail(e) }
  pending.delete(id)
  publish()
}

/** Runs everything that is waiting, now. */
export const flushPendingEnds = () => Promise.all([...pending.keys()].map(settle)).then(() => undefined)

/**
 * Ends [id] after [ms] unless the returned function (Undo) is called first. [run] does the ending
 * and the refresh; if it throws, [onFail] runs and the id stops being hidden. [onStart] runs the
 * moment the ending begins, when Undo is no longer possible (the caller removes its Undo button).
 */
export function deferEnd(id: string, run: () => Promise<void>, onFail: (e: unknown) => void, ms = UNDO_MS, onStart?: () => void): () => void {
  flushWhenHidden()
  if (pending.has(id)) return () => undefined
  pending.set(id, { run, onFail, onStart, timer: setTimeout(() => void settle(id), ms), started: false })
  publish()
  return () => {
    const p = pending.get(id)
    if (!p || p.started) return
    clearTimeout(p.timer)
    pending.delete(id)
    publish()
  }
}

/**
 * Saves a value as it changes: one request at a time, and only the newest value after a busy
 * spell (taps never pile up or arrive out of order). [onSettled] runs when the queue is empty,
 * with the error if a save failed (the rest of the queue is dropped).
 */
export function latestWins<T>(save: (value: T) => Promise<unknown>, onSettled: (error?: { cause: unknown }) => void) {
  let next: { value: T } | null = null
  let running = false
  return (value: T) => {
    next = { value }
    if (running) return
    running = true
    void (async () => {
      let failure: { cause: unknown } | undefined
      while (next && !failure) {
        const { value: v } = next
        next = null
        try { await save(v) } catch (cause) { failure = { cause } }
      }
      next = null
      running = false
      onSettled(failure)
    })()
  }
}
