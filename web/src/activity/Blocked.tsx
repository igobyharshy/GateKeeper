// What got blocked in a period (Build 37): yours, or a partner's as much as they share.
import { useEffect, useMemo, useState } from 'react'
import type { BlockEvent } from '../../../shared/model'
import { useLens } from '../lens'
import { Icon } from '../ui/Icon'
import { deviceIcon } from '../report/parts'

export const KIND: Record<string, string> = {
  app: 'An app', site: 'A site', keyword: 'A keyword', section: 'Part of an app', limit: 'A time limit',
  opens: 'A limit on opens', reels: 'A limit on Reels', posts: 'A limit on posts', settings: 'A protected setting', allow_only: 'An app not allowed',
}

/** One thing that was blocked: each time it was, newest first. */
export interface BlockedThing { key: string; label: string; n: number; last: number; device?: string | null; hits: BlockEvent[] }

/** What was blocked in [from, to), latest first; null while it loads. */
export function useBlocked(from: number, to: number, on = true): BlockedThing[] | null {
  const lens = useLens()
  const [list, setList] = useState<BlockEvent[] | null>(null)
  useEffect(() => {
    if (!on) return
    let alive = true
    void lens.blocks(new Date(from).toISOString(), new Date(to).toISOString()).then((l) => alive && setList(l)).catch(() => alive && setList([]))
    return () => { alive = false }
  }, [lens, from, to, on])
  return useMemo(() => {
    if (!list) return null
    const groups = new Map<string, BlockedThing>()
    for (const b of list) {
      const label = b.what || b.app_name || KIND[b.kind] || 'Something'
      const k = label.toLowerCase()
      const t = Date.parse(b.at)
      const g = groups.get(k)
      if (g) { g.n++; g.hits.push(b); if (t > g.last) { g.last = t; g.device = b.device_id } } else groups.set(k, { key: k, label, n: 1, last: t, device: b.device_id, hits: [b] })
    }
    return [...groups.values()].sort((a, b) => b.last - a.last)
  }, [list])
}

/** Blocked in [from, to): each thing with how many times and when last. Hidden when nothing was. */
export function BlockedCard({ from, to, multiDay }: { from: number; to: number; multiDay: boolean }) {
  const lens = useLens()
  const rows = useBlocked(from, to)
  const [all, setAll] = useState(false)
  if (!rows?.length) return null
  const total = rows.reduce((a, g) => a + g.n, 0)
  const when = (t: number) => new Date(t).toLocaleString([], multiDay ? { weekday: 'short', hour: 'numeric', minute: '2-digit' } : { hour: 'numeric', minute: '2-digit' })
  const shown = all ? rows : rows.slice(0, 6)
  return (
    <section className="card pad blocked-card">
      <div className="card-head">
        <h2 className="t-tm">Blocked</h2>
        <span className="t-bm c-muted">{total} time{total === 1 ? '' : 's'}</span>
      </div>
      <div className="rows flat">
        {shown.map((g) => {
          const d = g.device ? lens.deviceMap.get(lens.aliases.get(g.device) ?? g.device) : undefined
          return (
            <div key={g.label} className="blk-row">
              <Icon name="block" className="c-error" />
              <span className="ellipsis t-bl">{g.label}</span>
              {d && <Icon name={deviceIcon(d.kind)} size={16} className="c-faint" />}
              <span className="t-bs c-muted t-num">{g.n > 1 ? `${g.n}× · ` : ''}{when(g.last)}</span>
            </div>
          )
        })}
      </div>
      {rows.length > 6 && <button type="button" className="link t-bm" onClick={() => setAll(!all)}>{all ? 'Fewer' : `${rows.length - 6} more`}</button>}
    </section>
  )
}
