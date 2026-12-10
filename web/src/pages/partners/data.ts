// What the phone Partners pages read and do: shares, asks and blocks from the app's own polls,
// turned into people (model.ts), with the not-yet-final changes (Undo, answered asks) applied.
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { refreshAsks, useAsks, useUnseenBlockCount, type TheirAsk } from '../../asks'
import { useStore } from '../../store'
import { supabase } from '../../supabase'
import { shareApi, useShares, type Share } from '../../share'
import { haptic } from '../../ui/haptic'
import { A } from './copy'
import { askEnded, buildPeople, buildWaiting, friendlyError } from './model'
import type { Scope } from '../../lens'
import { UNDO_MS, deferEnd, latestWins, usePendingEnds } from './defer'

// Refreshing from outside the page -----------------------------------------------------------------
// A delayed "stop" finishes after the page that started it is gone, so the list that is showing
// now has to be told to reload.
const reloaders = new Set<() => Promise<void>>()
/** Reloads the shares of whichever Partners page is showing. */
export const refreshShares = () => Promise.all([...reloaders].map((f) => f())).then(() => undefined)

/** The last list, so a person's page opened from the list has it at once instead of a skeleton. */
let cache: { user: string; shares: Share[] } | null = null

// Asks answered a moment ago ------------------------------------------------------------------------
let answered: ReadonlySet<string> = new Set()
const answeredSubs = new Set<() => void>()
const setAnswered = (f: (s: Set<string>) => void) => { const next = new Set(answered); f(next); answered = next; answeredSubs.forEach((g) => g()) }
const useAnswered = () => useSyncExternalStore((f) => { answeredSubs.add(f); return () => { answeredSubs.delete(f) } }, () => answered)

// A beat after an answer ----------------------------------------------------------------------------
// When one ask leaves, the next one from the same person takes its place under the same finger. A
// second tap of the same gesture must not answer it unread (an Allow can turn Strict Mode off), so
// every ask's buttons stay inert for a moment after any answer.
export const ANSWER_SETTLE_MS = 600
let settling = false
let settleTimer: ReturnType<typeof setTimeout> | undefined
const settlingSubs = new Set<() => void>()
const setSettling = (on: boolean) => { settling = on; settlingSubs.forEach((f) => f()) }
const beginSettling = () => {
  clearTimeout(settleTimer)
  setSettling(true)
  settleTimer = setTimeout(() => setSettling(false), ANSWER_SETTLE_MS)
}
/** True for a moment after an ask was answered: its Allow and Not now buttons must ignore taps. */
export const useAnswerSettling = () => useSyncExternalStore((f) => { settlingSubs.add(f); return () => { settlingSubs.delete(f) } }, () => settling)

/** Shares, asks and blocks as people. [loaded] is false until the first answer; [error] is the load error while there is nothing to show. */
export function usePartnerData() {
  const { session } = useStore()
  const user = session?.user.id ?? ''
  const { shares: fetched, error, reload } = useShares()
  const { theirs, blocks } = useAsks()
  const stopping = usePendingEnds()
  const answeredIds = useAnswered()

  useEffect(() => { reloaders.add(reload); return () => { reloaders.delete(reload) } }, [reload])
  if (fetched) cache = { user, shares: fetched }
  const shares = fetched ?? (cache?.user === user ? cache.shares : null)

  return useMemo(() => {
    if (!shares) return { loaded: false as const, error, reload, shares: [] as Share[], people: [], waiting: [], asks: [], blocks: [] }
    const visible = shares.filter((s) => !stopping.has(s.id))
    const built = buildPeople(visible, theirs.filter((a) => !answeredIds.has(a.id)), blocks)
    return { loaded: true as const, error: null, reload, shares: visible, waiting: buildWaiting(visible), ...built }
  }, [shares, theirs, blocks, stopping, answeredIds, error, reload])
}

/** Allow or decline a partner's Strict Mode ask. The ask leaves at once; it comes back only if the answer didn't reach the server. */
export function useAnswerAsk() {
  const { toast } = useStore()
  return useCallback(async (ask: TheirAsk, yes: boolean, name: string) => {
    beginSettling()
    setAnswered((s) => s.add(ask.id))
    if (yes) haptic('confirm')
    try {
      const { error } = await supabase.rpc('strict_answer', { p_id: ask.id, p_yes: yes })
      if (error) throw new Error(error.message)
      toast(yes ? A.ask.allowed(name, ask.minutes) : A.ask.declined(name))
    } catch (e) {
      // Too late: it has ended, so it stays gone. Anything else: it comes back, to try again.
      toast(askEnded(e) ? A.errors.askEnded : friendlyError(e, A.errors.answer))
      if (!askEnded(e)) setAnswered((s) => s.delete(ask.id))
    }
    await refreshAsks()
    setAnswered((s) => s.delete(ask.id))
  }, [toast])
}

/** A boolean that stays set for [ms] after [fold] is called: rows fade out before they are removed. */
export const FOLD_MS = 180
export function useFold() {
  const [folding, setFolding] = useState<ReadonlySet<string>>(new Set())
  // A second press before the fold ends (a fast double tap or a repeated Enter) does nothing: one answer per row.
  const busy = useRef(new Set<string>())
  const fold = useCallback((id: string, then: () => void) => {
    if (busy.current.has(id)) return
    busy.current.add(id)
    window.setTimeout(() => busy.current.delete(id), FOLD_MS + ANSWER_SETTLE_MS)
    setFolding((s) => new Set(s).add(id))
    window.setTimeout(() => { then(); setFolding((s) => { const n = new Set(s); n.delete(id); return n }) }, FOLD_MS)
  }, [])
  return [folding, fold] as const
}

/**
 * What someone sees of my days, saved as I tap: the control shows my choice at once, taps are saved
 * one at a time (the newest wins), and if a save fails the control goes back to the last saved value.
 * [server] is the stored value; [reload] refreshes it once the saving is done.
 */
export function useScopeSaver(server: Scope, save: (scope: Scope) => Promise<unknown>, reload?: () => Promise<unknown>) {
  const { toast } = useStore()
  const [shown, setShown] = useState(server)
  const confirmed = useRef(server)
  const busy = useRef(false)
  const latest = useRef({ save, reload })
  latest.current = { save, reload }
  const serverKey = JSON.stringify(server)
  useEffect(() => {
    if (busy.current) return
    confirmed.current = server
    setShown(server)
  }, [serverKey]) // eslint-disable-line react-hooks/exhaustive-deps
  const queue = useRef<(scope: Scope) => void>(null)
  queue.current ??= latestWins<Scope>(
    async (scope) => { await latest.current.save(scope); confirmed.current = scope },
    async (failure) => {
      if (failure) { toast(A.errors.saveScope); setShown(confirmed.current) }
      await latest.current.reload?.()
      busy.current = false
    },
  )
  return [shown, (scope: Scope) => { busy.current = true; setShown(scope); queue.current!(scope) }] as const
}

/** Stop sharing, stop seeing or cancel a link, with Undo: the share ends after the Undo time (see defer.ts). */
export function useStopLater() {
  const { toast, dismissToast } = useStore()
  return useCallback((shareId: string, message: string, failure: string) => {
    // Once the ending has started (the app was hidden, so it ran early) Undo can't work: take it away.
    let snack = 0
    const undo = deferEnd(shareId, async () => { await shareApi.end(shareId); await refreshShares() }, () => toast(failure), UNDO_MS, () => dismissToast(snack))
    snack = toast(message, { action: { label: A.person.undo, run: undo }, ms: UNDO_MS })
  }, [toast, dismissToast])
}

/**
 * The dot on Partners (phones): there is something to answer, or something new to read. Counts what
 * the list shows, so the dot never lights for a thing that has no card or row to open.
 */
export function usePartnersNeedYou(): boolean {
  const { people } = usePartnerData()
  const { theirs } = useAsks()
  const answeredIds = useAnswered()
  const unseen = useUnseenBlockCount(people.flatMap((p) => (p.iSee ? [p.iSee.id] : [])))
  // Every ask that is still open gets a card, even before the list has loaded.
  return theirs.some((a) => !answeredIds.has(a.id)) || unseen > 0
}
