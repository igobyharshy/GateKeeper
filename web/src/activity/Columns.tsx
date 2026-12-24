// Computers: one column per day (or per hour), the chart behind "Days", an app's 7 and 30 days and its
// hours. A real axis on the left, hairlines at round times, the average as a dashed line that says its
// name and number at its end, and a card with the numbers when a column is pointed at or focused.
// ← → walk the columns, Enter opens the day. Phones have their own charts (AppSheet.tsx).
import { useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { fmtDuration } from '../../../shared/stats'
import { cx } from '../ui/kit'

export interface ColPart { key: string; label: string; s: number; color: string }
export interface Col {
  key: string
  /** Under the column; '' leaves the place empty (every seventh day of thirty). */
  label: ReactNode
  /** Its full name, in the card and for screen readers. */
  name: string
  /** From the baseline up. */
  parts: ColPart[]
  total: number
  /** A second line in the card ("3 sessions"). */
  note?: string
  /** The day in progress, or the hours that stand out. */
  mark?: boolean
  /** The rest are quieter while some stand out. */
  quiet?: boolean
}

const MIN = 60
const ROUND = [1, 2, 5, 10, 15, 20, 30, 60, 120, 180, 240, 360, 480].map((m) => m * MIN)
/** Round times up the axis: three or four lines, the top one at or over the tallest column. */
export function axisOf(max: number, lines = 4): number[] {
  const step = ROUND.find((s) => max / s <= lines) ?? 480 * MIN
  const n = Math.max(1, Math.ceil(max / step))
  return Array.from({ length: n + 1 }, (_, i) => i * step)
}

export function Columns({ cols, avg, avgWord = 'Average', onOpen, focus, label, lines, className }: {
  cols: Col[]
  avg?: number
  avgWord?: string
  onOpen?: (key: string) => void
  /** Only this part keeps its colour (an app pointed at in the list, a rating picked above). */
  focus?: string | null
  /** What the chart shows, for screen readers. */
  label: string
  lines?: number
  className?: string
}) {
  const [at, setAt] = useState<number | null>(null)
  const [stop, setStop] = useState(Math.max(0, cols.findIndex((c) => c.mark)))
  const plot = useRef<HTMLDivElement>(null)
  const ticks = axisOf(Math.max(MIN, avg ?? 0, ...cols.map((c) => c.total)), lines)
  const top = ticks[ticks.length - 1]
  const wide = ticks.some((t) => fmtDuration(t).length > 4)
  const y = (s: number) => `${(s / top) * 100}%`
  const keys = (e: KeyboardEvent) => {
    const i = e.key === 'ArrowLeft' ? stop - 1 : e.key === 'ArrowRight' ? stop + 1 : e.key === 'Home' ? 0 : e.key === 'End' ? cols.length - 1 : null
    if (i == null) { if (e.key === 'Escape') setAt(null); return }
    e.preventDefault()
    e.stopPropagation()
    const n = Math.max(0, Math.min(cols.length - 1, i))
    setStop(n)
    plot.current?.querySelectorAll<HTMLElement>('.bin')[n]?.focus()
  }
  const cur = at == null ? null : cols[at]
  return (
    <div className={cx('cols', focus && 'has-focus', cols.length > 14 && 'many', avg != null && 'has-avg', wide && 'wide-y', className)}>
      <div className="cols-y" aria-hidden>{ticks.map((t) => <span key={t} style={{ bottom: y(t) }}>{t ? fmtDuration(t) : '0'}</span>)}</div>
      <div className="cols-plot" ref={plot} role="group" aria-label={label} onKeyDown={keys} onPointerLeave={() => setAt(null)}>
        {ticks.map((t) => <i key={t} className="cols-line" style={{ bottom: y(t) }} aria-hidden />)}
        {cols.map((c, i) => (
          <button key={c.key} type="button" className={cx('bin', c.mark && 'mark', c.quiet && 'quiet', at === i && 'at')} tabIndex={i === stop ? 0 : -1}
            aria-label={`${c.name}: ${c.total ? fmtDuration(c.total) : 'nothing tracked'}${c.note ? `, ${c.note}` : ''}`}
            onPointerEnter={() => setAt(i)} onFocus={(e) => { setStop(i); if (e.currentTarget.matches(':focus-visible')) setAt(i) }} onBlur={() => setAt(null)}
            aria-disabled={!onOpen || !c.total || undefined} onClick={() => c.total && onOpen?.(c.key)}>
            {c.total > 0 && (
              <span className="col-bar" style={{ height: `max(2px, ${y(c.total)})` }}>
                {c.parts.map((p) => <i key={p.key} className={cx(focus && p.key !== focus && 'dim')} style={{ flexGrow: p.s, background: p.color }} />)}
              </span>
            )}
          </button>
        ))}
        {avg != null && avg > 0 && <i className="cols-avg" style={{ bottom: y(avg) }} aria-hidden />}
      </div>
      {avg != null && avg > 0 && <div className="cols-end" aria-hidden><span style={{ bottom: y(avg) }}>{avgWord}<b className="t-num">{fmtDuration(avg)}</b></span></div>}
      <div className="cols-x" aria-hidden>{cols.map((c) => <span key={c.key} className={cx(c.mark && 'mark')}>{c.label}</span>)}</div>
      {cur && plot.current && <ColCard c={cur} el={plot.current.querySelectorAll<HTMLElement>('.bin')[at!]} open={!!onOpen && cur.total > 0} />}
    </div>
  )
}

/** What a column holds: its day, its total, then each part from the top of the column down. */
export function ColCard({ c, el, open }: { c: Pick<Col, 'name' | 'total' | 'note' | 'parts'>; el?: HTMLElement | null; open: boolean }) {
  if (!el) return null
  const r = el.getBoundingClientRect()
  const W = 248
  const right = r.right + 8 + W < window.innerWidth - 8
  const style: CSSProperties = { width: W, left: right ? r.right + 8 : r.left - 8 - W, top: Math.max(8, Math.min(r.top, window.innerHeight - 260)) }
  const parts = [...c.parts].reverse().filter((p) => p.s >= 30)
  return createPortal(
    <div className="tl2-tip col-card" style={style}>
      <div className="row gap-8"><b className="ellipsis">{c.name}</b><span className="spacer" /><b className="t-num">{c.total ? fmtDuration(c.total) : '–'}</b></div>
      {!c.total && <div className="meta">Nothing tracked</div>}
      {c.note && <div className="meta">{c.note}</div>}
      {parts.length > 1 && <div className="col-parts">{parts.map((p) => <div key={p.key}><i className="sw" style={{ background: p.color }} /><span className="ellipsis">{p.label}</span><span className="t-num">{fmtDuration(p.s)}</span></div>)}</div>}
      {open && <div className="meta">Click to open the day</div>}
    </div>,
    document.body,
  )
}
