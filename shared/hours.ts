// Hours of the day (Build 52): a custom range can count only some hours of each day, such as 8 PM to
// 8 AM. When the end is earlier than the start, the window runs into the next morning and belongs to
// the day it started on. Clock times are local wall-clock times, so a daylight-saving night is still
// "8 PM to 8 AM".

/** Minutes after midnight, [from, to). from === to is never stored: that is the whole day. */
export interface Hours { from: number; to: number }

const pad = (n: number) => String(n).padStart(2, '0')

/** "20:00" → 1200. */
export function parseClock(s: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s)
  if (!m) return null
  const h = Number(m[1]), min = Number(m[2])
  return h < 24 && min < 60 ? h * 60 + min : null
}

/** 1200 → "20:00" (what a time input holds). */
export const clock = (min: number) => `${pad(Math.floor(min / 60) % 24)}:${pad(min % 60)}`

/** In a link: "2000-0800". */
export function hoursParam(h: Hours | null): string | null {
  return h ? `${clock(h.from).replace(':', '')}-${clock(h.to).replace(':', '')}` : null
}

export function parseHoursParam(s: string | null | undefined): Hours | null {
  const m = /^(\d{2})(\d{2})-(\d{2})(\d{2})$/.exec(s ?? '')
  if (!m) return null
  const from = parseClock(`${m[1]}:${m[2]}`), to = parseClock(`${m[3]}:${m[4]}`)
  return from == null || to == null || from === to ? null : { from, to }
}

/** True when the window runs past midnight into the next day. */
export const overnight = (h: Hours) => h.to < h.from

/** How long one window is, in minutes. */
export const windowMinutes = (h: Hours) => (overnight(h) ? 24 * 60 - h.from + h.to : h.to - h.from)

/** The window that starts on [key] (yyyy-mm-dd), as epoch ms [start, end). */
export function windowOf(key: string, h: Hours): [number, number] {
  const [y, m, d] = key.split('-').map(Number)
  const a = new Date(y, m - 1, d, 0, h.from).getTime()
  const b = new Date(y, m - 1, d + (overnight(h) ? 1 : 0), 0, h.to).getTime()
  return [a, b]
}

/** The parts of [evs] inside [a, b): a session that runs across an edge counts only its inside part. */
export function clipTo<T extends { s: number; e: number }>(evs: T[], a: number, b: number): T[] {
  const out: T[] = []
  for (const v of evs) {
    const s = Math.max(a, v.s), e = Math.min(b, v.e)
    if (e > s) out.push(s === v.s && e === v.e ? v : { ...v, s, e })
  }
  return out
}

/** "8 PM – 8 AM", in the device's own clock style. */
export function hoursLabel(h: Hours): string {
  const f = (min: number) => new Date(2000, 0, 1, 0, min).toLocaleTimeString([], min % 60 ? { hour: 'numeric', minute: '2-digit' } : { hour: 'numeric' })
  return `${f(h.from)} – ${f(h.to)}`
}

const nextKey = (key: string, n: number) => {
  const [y, m, d] = key.split('-').map(Number)
  const x = new Date(y, m - 1, d + n)
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`
}

/**
 * The events of the window that starts on [key], from days already cut to the day (each event is in
 * one day only, so nothing counts twice): the day before (a day can start after midnight), the day
 * itself and the next one (where an overnight window ends).
 */
export function eventsInWindow<T extends { s: number; e: number }>(byDay: Map<string, T[]>, key: string, h: Hours): T[] {
  const [a, b] = windowOf(key, h)
  return [-1, 0, 1].flatMap((n) => clipTo(byDay.get(nextKey(key, n)) ?? [], a, b))
}
