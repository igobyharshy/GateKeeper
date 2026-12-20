/**
 * Counting time once (Build 23).
 *
 * Devices report what was in front of you, but those reports overlap:
 *  - On a computer, the Windows app reports the browser window while the extension reports the
 *    site inside it. Same minutes, told twice.
 *  - A reinstalled extension is a new browser device until the server links it to its computer;
 *    until then it isn't known to be "inside" that computer.
 *  - Different devices at the same moment (phone and computer) are both real, but you only
 *    lived those minutes once.
 *
 * So time is resolved in two steps over the raw events (start, end):
 *  1. Per machine (a computer with its browsers, or a phone): at every moment exactly one thing.
 *     A non-browser window in front wins (the browser isn't in front, so its tab doesn't count);
 *     otherwise the site beats the browser's own window, because it says more. On a phone the
 *     same: a site the phone app saw beats the browser app's time (Build 29).
 *     Apps and sites are timed from this: nothing inside one machine is counted twice.
 *  2. Across machines: the moment counts once for your screen time. When two machines were in use
 *     at once, it goes to the lowest-rated of them (a video on the phone while coding on the
 *     computer counts as the video), so Well spent + Neutral + Wasted add up to screen time.
 */
import type { Device, UsageRow } from './model'
import { browserOfWindow, computeDay, isPhoneBrowser, machineOf, makeCategorizer, NEUTRAL, ratingOf, type CategoryIndex, type DayStats } from './stats'

export interface Ev {
  device_id: string
  source: 'app' | 'window' | 'web' | 'background'
  app: string
  app_name: string | null
  title: string | null
  domain: string | null
  url: string | null
  yt_channel?: string | null
  yt_category?: string | null
  /** Category already worked out (a partner's events, Build 29). */
  cat?: string
  /** ms */
  s: number
  e: number
}

/**
 * Something that played in a phone's browser with no site named (Firefox's player names none,
 * Builds 31–34) belongs to the site the browser showed when it began: a video in Firefox is
 * youtube.com, and its channel (the player's "artist", after the " · ") is the video's channel.
 * The phone does this itself from Build 35; this fixes what was counted before. Changes in place.
 */
export function fillPhoneMedia<T extends Pick<Ev, 'device_id' | 'source' | 'app' | 'title' | 'domain' | 's'> & { yt_channel?: string | null }>(evs: T[]): T[] {
  const pages = new Map<string, { s: number; domain: string }[]>()
  for (const e of evs) {
    if (e.source !== 'web' || !e.domain || !isPhoneBrowser(e.app)) continue
    const k = `${e.device_id}|${e.app}`
    let l = pages.get(k)
    if (!l) pages.set(k, (l = []))
    l.push({ s: e.s, domain: e.domain })
  }
  if (!pages.size) return evs
  for (const l of pages.values()) l.sort((a, b) => a.s - b.s)
  for (const e of evs) {
    if (e.source !== 'background' || e.domain || !isPhoneBrowser(e.app) || e.title === 'Call' || e.title === 'Phone call') continue
    const l = pages.get(`${e.device_id}|${e.app}`)
    if (!l) continue
    let hit: string | null = null
    for (const p of l) { if (p.s <= e.s + 60_000) { if (e.s - p.s < 6 * 3_600_000) hit = p.domain } else break }
    if (!hit) continue
    e.domain = hit
    const cut = e.title?.lastIndexOf(' · ') ?? -1
    if (hit === 'youtube.com' && e.title && cut > 0 && !e.yt_channel) {
      e.yt_channel = e.title.slice(cut + 3)
      e.title = e.title.slice(0, cut)
    }
  }
  return evs
}

/** A piece of one event that won its moment: [start, end) in ms. */
export interface Piece { i: number; s: number; e: number }

const BROWSER_KINDS = new Set(['chrome', 'firefox', 'edge', 'other'])

/**
 * The machine each browser device runs on: its link from the server, or, for a browser not linked
 * yet (just reinstalled), the computer whose browser windows its sites overlap most that day.
 * The extension in Firefox for Android goes the same way to the phone whose browser it overlaps:
 * the phone app sees Firefox in front while the extension sees the site, and that's one minute.
 */
export function machinesFor(events: Ev[], devices: Map<string, Device>): Map<string, string> {
  const out = new Map<string, string>()
  const ids = new Set(events.map((e) => e.device_id))
  for (const id of ids) out.set(id, machineOf(id, devices))
  const pcs = [...devices.values()].filter((d) => d.kind === 'windows')
  const phones = [...devices.values()].filter((d) => d.kind === 'android')
  if (!pcs.length && !phones.length) return out
  for (const id of ids) {
    const d = devices.get(id)
    if (!d || !BROWSER_KINDS.has(d.kind) || out.get(id) !== id) continue
    const web = events.filter((e) => e.device_id === id && e.source === 'web')
    const total = web.reduce((a, e) => a + (e.e - e.s), 0)
    if (!total) continue
    const onPhone = /android/i.test(d.platform ?? '') || / on android$/i.test(d.name)
    let best = '', bestMs = 0
    for (const m of onPhone ? phones : pcs) {
      const front = events.filter((e) => e.device_id === m.id && (onPhone ? e.source !== 'background' && isPhoneBrowser(e.app) : e.source === 'window' && browserOfWindow(e.app)))
      const ms = overlapMs(web, front)
      if (ms > bestMs) { best = m.id; bestMs = ms }
    }
    // Like the server's link_browsers: 5 minutes of overlap, or most of the browser's time.
    if (best && (bestMs >= Math.max(300_000, 0.3 * total) || bestMs >= 0.5 * total)) out.set(id, best)
  }
  return out
}

function overlapMs(a: Ev[], b: Ev[]): number {
  const x = [...a].sort((p, q) => p.s - q.s)
  const y = [...b].sort((p, q) => p.s - q.s)
  let i = 0, j = 0, ms = 0
  while (i < x.length && j < y.length) {
    const lo = Math.max(x[i].s, y[j].s), hi = Math.min(x[i].e, y[j].e)
    if (hi > lo) ms += hi - lo
    if (x[i].e < y[j].e) i++
    else j++
  }
  return ms
}

/**
 * Sweeps events and, for each stretch of time, lets `pick` choose one winner among the events
 * covering it. Adjacent stretches won by the same event are joined.
 */
function sweep(evs: { i: number; s: number; e: number }[], pick: (active: number[]) => number): Piece[] {
  const points = new Set<number>()
  for (const v of evs) { points.add(v.s); points.add(v.e) }
  const ts = [...points].sort((a, b) => a - b)
  const byStart = [...evs].sort((a, b) => a.s - b.s)
  const out: Piece[] = []
  let k = 0
  let active: { i: number; s: number; e: number }[] = []
  for (let n = 0; n < ts.length - 1; n++) {
    const t = ts[n], u = ts[n + 1]
    while (k < byStart.length && byStart[k].s <= t) active.push(byStart[k++])
    active = active.filter((v) => v.e > t)
    if (!active.length) continue
    const w = active.length === 1 ? active[0].i : pick(active.map((v) => v.i))
    const last = out[out.length - 1]
    if (last && last.i === w && last.e === t) last.e = u
    else out.push({ i: w, s: t, e: u })
  }
  return out
}

/**
 * The lane an event runs in: its machine, or for an app counted in the background (you chose it:
 * a call, a video on the second monitor) a lane of its own next to it, so it runs alongside
 * whatever is in front instead of competing with it.
 */
export function laneOf(e: Ev, machine: Map<string, string>): string {
  const m = machine.get(e.device_id) ?? e.device_id
  return e.source === 'background' ? `${m}#bg:${e.app}` : m
}

/** Step 1: one thing at a time on each machine. */
export function resolveMachines(events: Ev[], machine: Map<string, string>): Piece[] {
  const groups = new Map<string, { i: number; s: number; e: number }[]>()
  events.forEach((e, i) => {
    if (e.e <= e.s) return
    const m = laneOf(e, machine)
    let l = groups.get(m)
    if (!l) groups.set(m, (l = []))
    l.push({ i, s: e.s, e: e.e })
  })
  const rank = (e: Ev) => (e.source === 'window' ? (browserOfWindow(e.app) ? 1 : 3) : e.source === 'app' && isPhoneBrowser(e.app) ? 1 : 2)
  const out: Piece[] = []
  for (const l of groups.values()) {
    out.push(...sweep(l, (act) => act.reduce((a, b) => {
      const ra = rank(events[a]), rb = rank(events[b])
      return rb > ra || (rb === ra && events[b].s > events[a].s) ? b : a
    })))
  }
  return out.sort((a, b) => a.s - b.s)
}

/** Step 2: each moment once across machines, to the lowest-rated thing in use. */
export function resolveAcross(pieces: Piece[], rating: (i: number) => number): Piece[] {
  const evs = pieces.map((p, n) => ({ i: n, s: p.s, e: p.e }))
  const won = sweep(evs, (act) => act.reduce((a, b) => {
    const ra = rating(pieces[a].i), rb = rating(pieces[b].i)
    return rb < ra || (rb === ra && pieces[b].s > pieces[a].s) ? b : a
  }))
  // Back to event indexes; join neighbours from the same event.
  const out: Piece[] = []
  for (const w of won) {
    const i = pieces[w.i].i
    const last = out[out.length - 1]
    if (last && last.i === i && last.e === w.s) last.e = w.e
    else out.push({ i, s: w.s, e: w.e })
  }
  return out
}

/** A piece as a usage row (one per piece), for the per-app statistics. */
export function pieceRow(e: Ev, p: Piece, machineId: string): UsageRow & { machine: string } {
  return {
    device_id: e.device_id, source: e.source, app: e.app, app_name: e.app_name, domain: e.domain, title: e.title,
    url: e.url, yt_channel: e.yt_channel ?? null, yt_category: e.yt_category ?? null, cat: e.cat, seconds: (p.e - p.s) / 1000, day: 'd', s: p.s, e: p.e, machine: machineId,
  }
}

// Day statistics from events -----------------------------------------------------------------


export interface Activity {
  events: Ev[]
  /** Machine of each device that day (links, or inferred for browsers not linked yet). */
  machine: Map<string, string>
  /** One thing at a time per machine. */
  pieces: Piece[]
  /** One thing at a time overall: what screen time and the worth split are made of. */
  across: Piece[]
  stats: DayStats
}

export function evRow(e: Ev): UsageRow {
  return { device_id: e.device_id, source: e.source, app: e.app, app_name: e.app_name, domain: e.domain, title: e.title, url: e.url, yt_channel: e.yt_channel ?? null, yt_category: e.yt_category ?? null, cat: e.cat, seconds: (e.e - e.s) / 1000, day: 'd' }
}

/**
 * Apps, sites, categories and devices from step 1 (each counted in full, even while another
 * machine was in use too); total, Well spent / Neutral / Wasted and the score from step 2.
 */
export function activityOf(events: Ev[], idx: CategoryIndex, devices: Map<string, Device>, cat = makeCategorizer(idx)): Activity {
  const machine = machinesFor(events, devices)
  const pieces = resolveMachines(events, machine)
  const rows = pieces.map((p) => pieceRow(events[p.i], p, machine.get(events[p.i].device_id) ?? events[p.i].device_id))
  const stats = computeDay(rows, idx, devices, cat, { resolved: true, machine: (r) => (r as UsageRow & { machine: string }).machine })
  const memo = new Map<number, number>()
  const rating = (i: number) => {
    let r = memo.get(i)
    if (r === undefined) memo.set(i, (r = ratingOf(cat(evRow(events[i])), idx)))
    return r
  }
  const across = resolveAcross(pieces, rating)
  stats.totalS = 0
  stats.lowS = 0
  stats.goodS = 0
  stats.lowWeightedS = 0
  stats.byRating = Array(11).fill(0)
  for (const p of across) {
    const s = (p.e - p.s) / 1000
    const r = rating(p.i)
    stats.totalS += s
    stats.byRating[Math.max(0, Math.min(10, Math.round(r)))] += s
    if (r < NEUTRAL) {
      stats.lowS += s
      stats.lowWeightedS += (s * (NEUTRAL - r)) / NEUTRAL
    } else if (r > NEUTRAL) stats.goodS += s
  }
  // A machine's time is the time it was in use: an app in the background alongside the window in
  // front doesn't make the computer's day longer.
  const perMachine = new Map<string, Piece[]>()
  for (const p of pieces) {
    const m = machine.get(events[p.i].device_id) ?? events[p.i].device_id
    let l = perMachine.get(m)
    if (!l) perMachine.set(m, (l = []))
    l.push(p)
  }
  stats.byMachine = new Map([...perMachine].map(([m, l]) => [m, unionMs(l) / 1000]))
  stats.sameTimeS = Math.max(0, [...stats.byMachine.values()].reduce((a, b) => a + b, 0) - stats.totalS)
  return { events, machine, pieces, across, stats }
}

/** Length of the union of pieces, in ms. */
export function unionMs(pieces: { s: number; e: number }[]): number {
  const l = [...pieces].sort((a, b) => a.s - b.s)
  let ms = 0, cs = -Infinity, ce = -Infinity
  for (const p of l) {
    if (p.s > ce) { if (ce > cs) ms += ce - cs; cs = p.s; ce = p.e }
    else ce = Math.max(ce, p.e)
  }
  if (ce > cs) ms += ce - cs
  return ms
}
