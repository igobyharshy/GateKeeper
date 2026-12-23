// Quick blocks: one app or site blocked for an hour or until tomorrow, on every device, without editing a
// profile. Added from an app's Block menu, the extension popup, and the Windows timer and check; listed
// on Blocking as "Blocked for now" with Unblock, which the database refuses while Strict Mode is locked.
import { useEffect, useState } from 'react'
import { supabase } from '../supabase'
import { useStore } from '../store'
import { useLock } from '../strict'
import { LOCK_WHY } from '../strictLock'
import { activeQuick, addQuick, removeQuick, untilTomorrow, type QuickBlock } from '../../../shared/quickBlocks'
import { Icon } from '../ui/Icon'
import { Btn } from '../ui/kit'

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

/** Blocking › Blocked for now: only there while something is blocked; each row says until when. */
export function QuickBlocksSection({ desktop = false }: { desktop?: boolean }) {
  const { list, unblock } = useQuickBlocks()
  const { locked } = useLock()
  // Rows leave on their own when their time is up.
  const [, tick] = useState(0)
  useEffect(() => {
    if (!list.length) return
    const next = Math.min(...list.map((q) => q.until)) - Date.now() + 500
    const t = setTimeout(() => tick((n) => n + 1), Math.max(1000, Math.min(next, 2 ** 31 - 1)))
    return () => clearTimeout(t)
  }, [list])
  if (!list.length) return null
  const unblockBtn = (q: QuickBlock) => <Btn kind="text" disabled={locked} title={locked ? LOCK_WHY : undefined} onClick={() => void unblock(q)}>Unblock</Btn>
  if (desktop) return (
    <section className="col gap-8" aria-labelledby="quick-h">
      <h2 className="sec-label" id="quick-h">Blocked for now</h2>
      <div className="rows">
        {list.map((q) => (
          <div key={`${q.kind}:${q.id}`} className="r lrow">
            <span className="lead-icon"><Icon name={q.kind === 'app' ? 'apps' : 'globe'} /></span>
            <span className="text"><span className="t-bl">{q.name}</span><span className="t-bs c-muted">Until {at(q.until)} · every device</span></span>
            <span className="end">{unblockBtn(q)}</span>
          </div>
        ))}
      </div>
    </section>
  )
  return (
    <section className="col" aria-labelledby="quick-h">
      <div className="sec-head"><h2 id="quick-h">Blocked for now</h2></div>
      <div className="lgroup">
        {list.map((q) => (
          <div key={`${q.kind}:${q.id}`} className="lrow two">
            <span className="lrow-main" role="presentation">
              <span className="lrow-lead box"><Icon name={q.kind === 'app' ? 'apps' : 'globe'} /></span>
              <span className="lrow-text"><span className="lrow-title">{q.name}</span><span className="lrow-sub">Until {at(q.until)} · every device</span></span>
            </span>
            <span className="lrow-trail">
              {unblockBtn(q)}
            </span>
          </div>
        ))}
      </div>
    </section>
  )
}
