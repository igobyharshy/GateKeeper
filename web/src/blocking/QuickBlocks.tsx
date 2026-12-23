// Quick blocks: one app or site blocked for an hour or until tomorrow, on every device, without editing a
// profile. Added from an app's Block menu, the extension popup, and the Windows timer and check; listed
// on Blocking as "Blocked for now" with Unblock, which the database refuses while Strict Mode is locked.
// In the phone app the same list also holds this phone's own blocks from the flow timer and the 30-minute
// check (blocking/Scrolling.tsx useFocus), so every "block it for now" is undone in one place.
import { useEffect, useState } from 'react'
import { supabase } from '../supabase'
import { useStore } from '../store'
import { useLock } from '../strict'
import { LOCK_WHY } from '../strictLock'
import { activeQuick, addQuick, removeQuick, untilTomorrow, type QuickBlock } from '../../../shared/quickBlocks'
import { Icon } from '../ui/Icon'
import { Btn } from '../ui/kit'
import { AppMark } from '../ui/AppMark'
import { useFocus } from './Scrolling'

const at = (ms: number) => {
  const d = new Date(ms)
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  return d.toDateString() === new Date().toDateString() ? time : `tomorrow ${time}`
}

/** Add and take away quick blocks; every write reads the list fresh first, so two devices don't undo each other. */
export function useQuickBlocks() {
  const { settings, patchSettings, toast } = useStore()
  const write = async (next: (cur: QuickBlock[]) => QuickBlock[], done: string) => {
    if (!settings) return false
    const fresh = await supabase.from('settings').select('quick_blocks').eq('user_id', settings.user_id).single()
    const list = next(((fresh.data as { quick_blocks?: QuickBlock[] } | null)?.quick_blocks) ?? settings.quick_blocks ?? [])
    const res = await supabase.from('settings').update({ quick_blocks: list }).eq('user_id', settings.user_id)
    if (res.error) { toast(/strict/i.test(res.error.message) ? LOCK_WHY : 'Couldn’t save. Check your connection and try again.'); return false }
    patchSettings({ quick_blocks: list })
    toast(done)
    return true
  }
  return {
    list: activeQuick(settings?.quick_blocks),
    block: (kind: QuickBlock['kind'], id: string, name: string, tomorrow: boolean) => {
      const until = tomorrow ? untilTomorrow(settings?.day_start_minute ?? 0) : Date.now() + 3_600_000
      return write((cur) => addQuick(cur, { kind, id, name, until }), `${name} is blocked until ${at(until)}, on every device`)
    },
    unblock: (q: QuickBlock) => write((cur) => removeQuick(cur, q.kind, q.id), `${q.name} is unblocked`),
  }
}

/** One row of Blocked for now: an account quick block, or (phone app) this phone's own from the timer or the check. */
interface Row { key: string; name: string; app?: string; site: boolean; until: number; sub: string; locked: boolean; unblock: () => void }

/**
 * Blocking › Blocked for now: only there while something is blocked; each row says until when and can be
 * unblocked (after the same short pause as turning a profile off), except while Strict Mode is locked.
 */
export function QuickBlocksSection({ desktop = false, pauseFor }: { desktop?: boolean; pauseFor: (title: string, line: string, run: () => void) => void }) {
  const { list, unblock } = useQuickBlocks()
  const { locked } = useLock()
  const focus = useFocus()
  const here = focus.value
  const rows: Row[] = [
    ...list.map((q) => ({ key: `${q.kind}:${q.id}`, name: q.name, app: q.kind === 'app' ? q.id : undefined, site: q.kind === 'site', until: q.until,
      sub: `Until ${at(q.until)} · every device`, locked, unblock: () => void unblock(q) })),
    ...(here?.apps ?? []).filter((a) => a.until && a.untilWords && !list.some((q) => q.id === a.pkg)).map((a) => ({
      key: `phone:${a.pkg}`, name: a.label, app: a.pkg, site: false, until: a.until!,
      sub: `${a.untilWords![0].toUpperCase()}${a.untilWords!.slice(1)} · this phone`, locked: here!.locked, unblock: () => focus.set({ unblock: a.pkg }) })),
  ].sort((a, b) => a.until - b.until)
  // Rows leave on their own when their time is up.
  const [, tick] = useState(0)
  useEffect(() => {
    if (!rows.length) return
    const next = Math.min(...rows.map((r) => r.until)) - Date.now() + 500
    const t = setTimeout(() => tick((n) => n + 1), Math.max(1000, Math.min(next, 2 ** 31 - 1)))
    return () => clearTimeout(t)
  })
  if (!rows.length) return null
  const ask = (r: Row) => pauseFor(`Unblock ${r.name}`, 'A short pause before you unblock it.', r.unblock)
  const btn = (r: Row) => <Btn kind="text" disabled={r.locked} title={r.locked ? LOCK_WHY : undefined} onClick={() => ask(r)}>Unblock</Btn>
  const lead = (r: Row) => (r.app ? <AppMark label={r.name} app={r.app} size={desktop ? 24 : 40} /> : <Icon name="globe" />)
  if (desktop) return (
    <section className="col gap-8" aria-labelledby="quick-h">
      <h2 className="sec-label" id="quick-h">Blocked for now</h2>
      <div className="rows">
        {rows.map((r) => (
          <div key={r.key} className="r lrow">
            <span className="lead-icon">{lead(r)}</span>
            <span className="text"><span className="t-bl">{r.name}</span><span className="t-bs c-muted">{r.locked ? 'Strict Mode keeps it blocked' : r.sub}</span></span>
            <span className="end">{btn(r)}</span>
          </div>
        ))}
      </div>
    </section>
  )
  return (
    <section className="col" aria-labelledby="quick-h">
      <div className="sec-head"><h2 id="quick-h">Blocked for now</h2></div>
      <div className="lgroup">
        {rows.map((r) => (
          <div key={r.key} className="lrow two">
            <span className="lrow-main" role="presentation">
              <span className={r.app ? 'lrow-lead' : 'lrow-lead box'}>{lead(r)}</span>
              <span className="lrow-text"><span className="lrow-title">{r.name}</span><span className="lrow-sub">{r.locked ? 'Strict Mode keeps it blocked' : r.sub}</span></span>
            </span>
            <span className="lrow-trail">{btn(r)}</span>
          </div>
        ))}
      </div>
    </section>
  )
}
