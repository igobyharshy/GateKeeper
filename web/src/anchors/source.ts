// Where "When you're blocked" lives: on this phone only. The Android app keeps the plan and the
// journal (block/anchors/AnchorStore.kt) and the pages read and write them through its bridge:
// GatekeeperAndroid.getAnchors / setAnchors / getAnchorJournal / editAnchorEntry. Nothing goes to
// the account. Dev pages give the pages a source of fake data instead (AnchorSourceProvider).
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { defaultPlan, normalizePlan, type AnchorPlan, type JournalEntry } from '../../../shared/anchors'

/** A change to the journal (AnchorStore.edit). A blank or null feeling or note clears it. */
export type EntryChange =
  | { id: string; feeling?: string | null; note?: string | null }
  | { id: string; delete: true }
  | { restore: JournalEntry }
  | { deleteAll: true }

export interface AnchorSource {
  /** The plan, or null when this app can't keep one (an older app, a browser). */
  plan(): AnchorPlan | null
  /** Saves the whole plan; the plan as saved (sizes clamped), or null when it wasn't saved. */
  setPlan(p: AnchorPlan): AnchorPlan | null
  /** The journal from [since] (ms) on, oldest first. */
  journal(since: number): JournalEntry[]
  edit(change: EntryChange): boolean
}

type Bridge = { getAnchors?(): string; setAnchors?(json: string): string; getAnchorJournal?(sinceMs: number): string; editAnchorEntry?(json: string): boolean }
const bridge = () => (window as unknown as { GatekeeperAndroid?: Bridge }).GatekeeperAndroid

/** This Android app can keep a plan (older apps have no such bridge calls). */
export const anchorsHere = () => typeof window !== 'undefined' && typeof bridge()?.getAnchors === 'function'

const phoneSource: AnchorSource = {
  plan() {
    try { const raw = bridge()?.getAnchors?.(); return raw ? normalizePlan(JSON.parse(raw)) : null } catch { return null }
  },
  setPlan(p) {
    try { const raw = bridge()?.setAnchors?.(JSON.stringify(p)); return raw ? normalizePlan(JSON.parse(raw)) : null } catch { return null }
  },
  journal(since) {
    try {
      const raw = bridge()?.getAnchorJournal?.(since)
      const list = raw ? (JSON.parse(raw) as unknown) : []
      return Array.isArray(list) ? (list as JournalEntry[]).filter((e) => e && typeof e.id === 'string' && typeof e.at === 'number') : []
    } catch { return [] }
  },
  edit(change) {
    try { return bridge()?.editAnchorEntry?.(JSON.stringify(change)) === true } catch { return false }
  },
}

const Source = createContext<AnchorSource>(phoneSource)
/** Dev pages: the pages under it read and write this source instead of the phone. */
export const AnchorSourceProvider = Source.Provider
export const useAnchorSource = () => useContext(Source)
/** A plan can be kept here: in this Android app, or on a dev page with its own source. */
export function useHere(): boolean {
  const src = useAnchorSource()
  return src !== phoneSource || anchorsHere()
}

/**
 * The plan and a way to change it. Every change is saved at once (no Save button); [saved] is false
 * after a change the phone didn't take. [here] is false where no plan can be kept (the page then
 * works on its own copy, so it can still be seen).
 */
export function usePlan(): { plan: AnchorPlan; here: boolean; saved: boolean; change: (fn: (p: AnchorPlan) => AnchorPlan) => void } {
  const src = useAnchorSource()
  const [first] = useState(() => src.plan())
  const [plan, setPlan] = useState<AnchorPlan>(() => first ?? defaultPlan())
  const [saved, setSaved] = useState(true)
  const cur = useRef(plan)
  const change = useCallback((fn: (p: AnchorPlan) => AnchorPlan) => {
    const out = fn(cur.current)
    if (out === cur.current) return
    const next = { ...out, updatedAt: Date.now() }
    cur.current = next
    setPlan(next)
    if (first !== null) setSaved(src.setPlan(next) !== null)
  }, [src, first])
  return { plan, here: first !== null, saved, change }
}

/**
 * The journal from [since] on, newest first, read again when the app comes back to the front (a block
 * screen may have added to it). [edit] changes it on the phone and re-reads.
 */
export function useJournal(since: number): { entries: JournalEntry[]; edit: (c: EntryChange) => boolean; reload: () => void } {
  const src = useAnchorSource()
  const read = useCallback(() => src.journal(since).sort((a, b) => b.at - a.at), [src, since])
  const [entries, setEntries] = useState<JournalEntry[]>(read)
  const reload = useCallback(() => setEntries(read()), [read])
  useEffect(() => {
    reload()
    const vis = () => document.visibilityState === 'visible' && reload()
    document.addEventListener('visibilitychange', vis)
    window.addEventListener('focus', reload)
    return () => { document.removeEventListener('visibilitychange', vis); window.removeEventListener('focus', reload) }
  }, [reload])
  const edit = useCallback((c: EntryChange) => { const ok = src.edit(c); reload(); return ok }, [src, reload])
  return { entries, edit, reload }
}
