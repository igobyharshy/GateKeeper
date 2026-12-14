/**
 * When something was used: the moments a title, video, channel or page was in front ([start, end]
 * spans in ms, as shared/stats.ts and shared/breakdown.ts note them) joined into sessions.
 *
 * Pieces less than [gap] apart are one session (the timeline joins blocks the same way, 90 s), so
 * a video paused for a minute, or the same page coming back after a quick look elsewhere, is one
 * session; a title seen again an hour later is a second one. A session's time is the time it was
 * really in front (gaps don't count), so the sessions add up to the row's total.
 */

export const JOIN_MS = 90_000

export interface Session {
  /** First moment (ms). */
  s: number
  /** Last moment (ms). */
  e: number
  /** Time really in front, ms (the gaps inside it don't count). */
  ms: number
}

/** Spans (any order, may overlap) joined into sessions, oldest first. */
export function joinSpans(spans: readonly (readonly [number, number])[], gap = JOIN_MS): Session[] {
  const l = spans.filter(([s, e]) => e > s).map(([s, e]) => [s, e] as const).sort((a, b) => a[0] - b[0])
  const out: Session[] = []
  let cur: Session | null = null
  // The union inside a session: overlapping spans (two devices, a background lane) count once.
  let coveredTo = -Infinity
  for (const [s, e] of l) {
    if (cur && s - cur.e < gap) {
      const from = Math.max(s, coveredTo)
      if (e > from) cur.ms += e - from
      cur.e = Math.max(cur.e, e)
    } else {
      if (cur) out.push(cur)
      cur = { s, e, ms: e - s }
    }
    coveredTo = Math.max(coveredTo, e)
  }
  if (cur) out.push(cur)
  return out
}

/** Sessions by the day they started on ([dayOf] gives the day's key for a moment), days in order. */
export function byDay<T extends { s: number }>(sessions: readonly T[], dayOf: (ms: number) => string): [string, T[]][] {
  const m = new Map<string, T[]>()
  for (const x of sessions) {
    const k = dayOf(x.s)
    const l = m.get(k)
    if (l) l.push(x)
    else m.set(k, [x])
  }
  return [...m.entries()].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
}

/**
 * Minutes in each hour of the day (24, from the day's start), averaged over [days] days: when it
 * usually happens. [dayStartOf] gives the start (ms) of the day a moment belongs to.
 */
export function hourly(spans: readonly (readonly [number, number])[], days: number, dayStartOf: (ms: number) => number): number[] {
  const out = Array<number>(24).fill(0)
  const H = 3_600_000
  for (const [s, e] of spans) {
    for (let t = s; t < e;) {
      const d0 = dayStartOf(t)
      const h = Math.min(23, Math.max(0, Math.floor((t - d0) / H)))
      const next = Math.min(e, d0 + (h + 1) * H)
      out[h] += (Math.max(next, t + 1) - t) / 60_000
      t = Math.max(next, t + 1)
    }
  }
  return out.map((m) => (days > 0 ? m / days : 0))
}
