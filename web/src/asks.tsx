// Strict Mode a partner unlocks (Build 35): you ask for 15 or 30 minutes or to turn it off, and
// any partner allows it, here, in their phone's notification, or after you call them.
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from './supabase'
import { Icon } from './ui/Icon'
import { Btn, Dialog } from './ui/kit'
import { useStore } from './store'

export interface MyAsk {
  id: string
  target: string
  action: 'unlock' | 'off'
  minutes: number | null
  status: 'pending' | 'allowed' | 'declined' | 'cancelled' | 'used' | 'expired'
  asked_at: string
  answered_at: string | null
  by: string | null
}
export interface TheirAsk { id: string; who: string; where: string; action: 'unlock' | 'off'; minutes: number | null; asked_at: string }
/** A partner's block (Build 37): what (when they share apps), when, on which device. */
export interface PartnerBlock { id: string; share: string; who: string; at: string; kind: string; what: string | null; app_name: string | null; device: string | null }
interface Asks { mine: MyAsk[]; theirs: TheirAsk[]; blocks: PartnerBlock[] }

// One poll for the whole app (the Partners dot, the cards and a waiting ask all read it).
let state: Asks = { mine: [], theirs: [], blocks: [] }
const subs = new Set<() => void>()
let timer: number | undefined
let fast = 0
let polls = 0
async function poll() {
  const [a, b] = await Promise.all([
    supabase.rpc('strict_asks'),
    // Partners' blocks once a minute (every third poll).
    polls++ % 3 === 0 ? supabase.rpc('partner_blocks') : Promise.resolve(null),
  ])
  if (!a.error && a.data) state = { ...state, ...(a.data as Omit<Asks, 'blocks'>) }
  if (b && !b.error && b.data) state = { ...state, blocks: b.data as PartnerBlock[] }
  subs.forEach((f) => f())
}
function schedule() {
  window.clearTimeout(timer)
  if (!subs.size) return
  // Every 20 s, every 4 s while one of yours waits for an answer.
  const waiting = state.mine.some((a) => a.status === 'pending') || Date.now() < fast
  timer = window.setTimeout(async () => { if (document.visibilityState === 'visible') await poll(); schedule() }, waiting ? 4000 : 20_000)
}
function subscribe(f: () => void) {
  subs.add(f)
  if (subs.size === 1) { void poll().then(schedule) }
  return () => { subs.delete(f); if (!subs.size) window.clearTimeout(timer) }
}
export const refreshAsks = async () => { await poll(); schedule() }

export function useAsks(): Asks {
  const { session } = useStore()
  return useSyncExternalStore(session ? subscribe : () => () => {}, () => state)
}

const SEEN = 'gk.partnerBlocksSeen'
const SEEN_BY = 'gk.partnerBlocksSeenBy'
const seenAt = () => { try { return Number(localStorage.getItem(SEEN) ?? 0) } catch { return 0 } }
/** Per partner (share id): when you last opened their page on a phone. */
const seenBy = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(SEEN_BY) ?? '{}') } catch { return {} } }

// Seen-ness is local, so a change here has to tell whoever shows it.
let seenVersion = 0
const seenSubs = new Set<() => void>()
const subscribeSeen = (f: () => void) => { seenSubs.add(f); return () => { seenSubs.delete(f) } }

/** A block is new when it's later than both the everyone-seen time and the time this partner's page was last opened. */
const isUnseen = (b: PartnerBlock, global: number, by: Record<string, number>) => Date.parse(b.at) > Math.max(global, by[b.share] ?? 0)

/** The blocks of one partner (share id) that you haven't looked at yet. Re-renders when they are marked seen. */
export function useUnseenBlocksOf(shareId: string | undefined): PartnerBlock[] {
  const { blocks } = useAsks()
  useSyncExternalStore(subscribeSeen, () => seenVersion)
  if (!shareId) return []
  const [global, by] = [seenAt(), seenBy()]
  return blocks.filter((b) => b.share === shareId && isUnseen(b, global, by))
}

/** How many of these partners' blocks (share ids) you haven't looked at yet. */
export function useUnseenBlockCount(shareIds: string[]): number {
  const { blocks } = useAsks()
  useSyncExternalStore(subscribeSeen, () => seenVersion)
  const [global, by] = [seenAt(), seenBy()]
  const listed = new Set(shareIds)
  return blocks.filter((b) => listed.has(b.share) && isUnseen(b, global, by)).length
}

/** Marks one partner's blocks as seen (their page was opened). */
export function markBlocksSeen(shareId: string) {
  const newest = Math.max(0, ...state.blocks.filter((b) => b.share === shareId).map((b) => Date.parse(b.at)))
  const by = seenBy()
  if (newest <= (by[shareId] ?? 0)) return
  try { localStorage.setItem(SEEN_BY, JSON.stringify({ ...by, [shareId]: newest })) } catch { /* private mode */ }
  seenVersion++
  seenSubs.forEach((f) => f())
}

/** Partners' blocks you haven't looked at yet (a dot on Partners). */
export function useUnseenBlocks(): number {
  const { blocks } = useAsks()
  useSyncExternalStore(subscribeSeen, () => seenVersion)
  const [global, by] = [seenAt(), seenBy()]
  return blocks.filter((b) => isUnseen(b, global, by)).length
}

const KIND: Record<string, string> = { app: 'an app', site: 'a site', keyword: 'a keyword', section: 'part of an app', limit: 'a time limit', opens: 'an opens limit', settings: 'a protected setting', allow_only: 'an app not allowed' }

/** Bursts (the same thing, by the same partner, within 10 minutes) become one line with a count. Newest first in, newest first out. */
export function groupBlocks<B extends PartnerBlock>(blocks: B[]): (B & { n: number })[] {
  const lines: (B & { n: number })[] = []
  for (const b of blocks) {
    const l = lines[lines.length - 1]
    if (l && l.who === b.who && (l.what ?? l.kind) === (b.what ?? b.kind) && Date.parse(l.at) - Date.parse(b.at) < 10 * 60_000) l.n++
    else lines.push({ ...b, n: 1 })
  }
  return lines
}

/** For the partner: the blocks your partners hit in the last two days, newest first. Atop Partners. */
export function PartnerBlocks() {
  const { blocks } = useAsks()
  const [, bump] = useState(0)
  useEffect(() => {
    // Seeing them here clears the dot.
    const newest = Math.max(0, ...blocks.map((b) => Date.parse(b.at)))
    if (newest > seenAt()) { try { localStorage.setItem(SEEN, String(newest)) } catch { /* private mode */ } bump((x) => x + 1) }
  }, [blocks])
  const [all, setAll] = useState(false)
  if (!blocks.length) return null
  const lines = groupBlocks(blocks)
  const shown = all ? lines : lines.slice(0, 8)
  const when = (iso: string) => {
    const d = new Date(iso)
    const today = new Date().toDateString() === d.toDateString()
    return d.toLocaleString([], today ? { hour: 'numeric', minute: '2-digit' } : { weekday: 'short', hour: 'numeric', minute: '2-digit' })
  }
  return (
    <section className="set-card asks blocks">
      <h3 className="t-tm">Partners' blocks</h3>
      <div className="rows flat">
        {shown.map((b) => (
          <Link key={b.id} className="ask-row click" to={`/partners/${b.share}`}>
            <Icon name="block" className="c-error" />
            <span className="text">
              <span className="t-bl">{b.who} hit {b.what ? <b>{b.what}</b> : KIND[b.kind] ?? 'a block'}{b.n > 1 ? ` ${b.n} times` : ''}</span>
              <span className="t-bs c-muted">{when(b.at)}{b.device ? ` · ${b.device}` : ''}</span>
            </span>
          </Link>
        ))}
      </div>
      {lines.length > 8 && <button type="button" className="link t-bm" onClick={() => setAll(!all)}>{all ? 'Fewer' : `${lines.length - 8} more`}</button>}
    </section>
  )
}

const what = (a: { action: string; minutes: number | null }) => (a.action === 'off' ? 'turn Strict Mode off' : `unlock for ${a.minutes} minutes`)
const ago = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000))
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`
}

/** For the partner: what people who share with you are asking. Shown at the top of Partners. */
export function PartnerAsks() {
  const { theirs } = useAsks()
  const { toast } = useStore()
  const [busy, setBusy] = useState<string | null>(null)
  if (!theirs.length) return null
  const answer = async (a: TheirAsk, yes: boolean) => {
    setBusy(a.id)
    const { error } = await supabase.rpc('strict_answer', { p_id: a.id, p_yes: yes })
    setBusy(null)
    toast(error ? error.message : yes ? `Allowed: ${a.who} can ${what(a)}` : 'Not allowed')
    await refreshAsks()
  }
  return (
    <section className="set-card asks">
      <h3 className="t-tm">Asking you</h3>
      <div className="rows flat">
        {theirs.map((a) => (
          <div key={a.id} className="ask-row">
            <Icon name="lockOpen" className="c-primary" />
            <span className="text">
              <span className="t-bl">{a.who} asks to {what(a)}</span>
              <span className="t-bs c-muted">Strict Mode on {a.where} · {ago(a.asked_at)}</span>
            </span>
            <span className="ask-btns">
              <Btn kind="text" disabled={busy === a.id} onClick={() => answer(a, false)}>Don't allow</Btn>
              <Btn disabled={busy === a.id} onClick={() => answer(a, true)}>Allow</Btn>
            </span>
          </div>
        ))}
      </div>
    </section>
  )
}

const CHOICES = [15, 30]

/**
 * Unlocking when a partner decides: choose 15 or 30 minutes or off, then wait for their answer.
 * [target] is "computers" or a phone's device id.
 */
export function AskStep({ target, onClose, onDone }: { target: string; onClose: () => void; onDone: () => void }) {
  const { mine } = useAsks()
  const [id, setId] = useState<string | null>(() => mine.find((a) => a.target === target && a.status === 'pending')?.id ?? null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const mineNow = mine.find((a) => a.id === id)
  const ask = async (action: 'unlock' | 'off', minutes?: number) => {
    setBusy(true)
    setErr(null)
    const { data, error } = await supabase.rpc('strict_ask', { p_target: target, p_action: action, ...(minutes ? { p_minutes: minutes } : {}) })
    setBusy(false)
    if (error) { setErr(error.message); return }
    setId(String(data))
    fast = Date.now() + 10 * 60_000
    await refreshAsks()
  }
  const cancel = useCallback(async () => {
    if (id && mineNow?.status === 'pending') await supabase.rpc('strict_cancel_ask', { p_id: id })
    await refreshAsks()
    onClose()
  }, [id, mineNow?.status, onClose])
  const done = mineNow?.status === 'used' || mineNow?.status === 'allowed'
  useEffect(() => { if (done) onDone() }, [done]) // eslint-disable-line react-hooks/exhaustive-deps

  if (id && mineNow && mineNow.status !== 'cancelled') {
    const no = mineNow.status === 'declined' || mineNow.status === 'expired'
    return (
      <Dialog title={no ? (mineNow.status === 'declined' ? `${mineNow.by ?? 'Your partner'} said no` : 'No answer') : 'Waiting for your partner'} onClose={onClose}
        actions={no ? <><Btn kind="text" onClick={onClose}>Close</Btn><Btn onClick={() => setId(null)}>Ask again</Btn></> : <Btn kind="text" onClick={cancel}>Cancel the ask</Btn>}>
        <div className="ask-wait">
          <Icon name={no ? 'lock' : 'clock'} size={32} className={no ? 'c-muted' : 'c-primary'} />
          <span className="t-bm">{no ? 'It stays locked.' : `You asked to ${what(mineNow)}. Your partners see it in Gatekeeper and get a notification on their phone. You can also call them.`}</span>
        </div>
      </Dialog>
    )
  }
  return (
    <Dialog title="Ask a partner to unlock" onClose={onClose} actions={<Btn kind="text" onClick={onClose}>Keep it locked</Btn>}>
      <span className="t-bm c-muted">It unlocks when a partner allows it, then locks again by itself.</span>
      <div className="unlock-choices">
        {CHOICES.map((m) => (
          <button key={m} type="button" className="state" disabled={busy} onClick={() => ask('unlock', m)}>
            <span className="n">{m}</span><span className="t-ls">minutes</span>
          </button>
        ))}
      </div>
      <div className="rows flat">
        <button type="button" className="r click" disabled={busy} onClick={() => ask('off')}>
          <Icon name="lockOpen" className="c-muted" />
          <span className="text"><span className="t-bl">Ask to turn it off</span><span className="t-bs c-muted">Stays off until you turn it on again</span></span>
          <Icon name="chevRight" className="c-faint" />
        </button>
      </div>
      {err && <span className="t-bs c-error">{err}</span>}
    </Dialog>
  )
}
