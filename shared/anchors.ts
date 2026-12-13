/**
 * When you're blocked (working name "Anchors"): the person's plan for the moment a block screen
 * appears, and the private journal of those moments. Pure functions, no browser APIs, shared by the
 * web pages and their tests. The Android app has the same logic in Kotlin (block/anchors/AnchorPick.kt);
 * keep the two in step (docs/work/anchors/shape.md §6).
 *
 * Everything here lives on the phone (version 1): the web reads and writes it through the app's
 * bridge, never through the account.
 */
import { setMatches } from './engine'
import { isArchived, onDevice } from './profiles'
import type { BlockSet } from './model'

export type AnchorKind = 'breathe' | 'note' | 'think' | 'do' | 'link' | 'app'
export type TimeOfDay = 'morning' | 'afternoon' | 'evening' | 'night'

export interface Anchor {
  id: string
  kind: AnchorKind
  on: boolean
  /** Note: the note. Something to do: the action. Link: its name (optional). App: the app's name. */
  text?: string
  /** Think it through: right now, in 15 minutes, tonight at bedtime. */
  lines?: string[]
  /** Link: an http(s) address. */
  url?: string
  /** App: the package to open. */
  pkg?: string
  /** Breathe: 1, 3 or 5. */
  minutes?: number
  /** When it may show; empty or missing = any time. */
  times?: TimeOfDay[]
  /** Which feelings it is for; empty or missing = any feeling. */
  feelings?: string[]
  createdAt?: number
}

export interface Feeling { id: string; label: string }

export interface AnchorPlan {
  v: 1
  anchors: Anchor[]
  /** "What's going on?" on the block screen. */
  ask: boolean
  /** The feelings shown on the block screen, in order (ids). */
  shown: string[]
  /** The person's own feelings (ids start with "own-"). */
  own: Feeling[]
  updatedAt: number
}

/** One block screen, as the phone logged it. */
export interface JournalEntry {
  id: string
  /** When the block screen appeared (ms). */
  at: number
  /** What was blocked: the matched rule or app ("Instagram", "Daily Drama"). */
  what: string
  /** Where: the app or site it happened in. */
  where?: string
  profile?: string
  feeling?: string
  note?: string
  /** The anchor on screen when it closed (or the one acted on). */
  anchor?: string
  acted?: 'did' | 'opened' | 'breathed'
  breathedS?: number
  closedAt?: number
}

// Limits (the phone clamps the same) ------------------------------------------------------------

export const LIMITS = { note: 400, do: 80, title: 60, line: 160, url: 500, own: 8, ownLabel: 24, shown: 8, anchors: 60, entryNote: 280 } as const

/** Blocks less than this apart are one episode: the block screen keeps the same anchor. */
export const EPISODE_MS = 10 * 60_000
/** An anchor "helped" when the next block came at least this long after the screen closed. */
export const HELP_MS = 10 * 60_000
/** A minute of breathing counts as choosing something else. */
export const BREATHE_COUNTS_S = 60
export const BREATHE_MINUTES = [1, 3, 5] as const
export const BREATHE_ID = 'breathe'

// Feelings ----------------------------------------------------------------------------------------

export const FEELINGS: Feeling[] = [
  { id: 'bored', label: 'Bored' },
  { id: 'stressed', label: 'Stressed' },
  { id: 'lonely', label: 'Lonely' },
  { id: 'tired', label: 'Tired' },
  { id: 'avoiding', label: 'Avoiding something' },
  { id: 'habit', label: 'Out of habit' },
  { id: 'sad', label: 'Sad' },
  { id: 'anxious', label: 'Anxious' },
  { id: 'angry', label: 'Angry' },
  { id: 'restless', label: 'Restless' },
  { id: 'hungry', label: 'Hungry' },
]
export const DEFAULT_SHOWN = ['bored', 'stressed', 'lonely', 'tired', 'avoiding', 'habit']

/** Every feeling the person can pick from: the catalogue, then their own. */
export const allFeelings = (plan: Pick<AnchorPlan, 'own'>): Feeling[] => [...FEELINGS, ...plan.own]
export function feelingLabel(plan: Pick<AnchorPlan, 'own'>, id: string | undefined): string {
  if (!id) return ''
  return allFeelings(plan).find((f) => f.id === id)?.label ?? 'A feeling you removed'
}

// Times of day ------------------------------------------------------------------------------------

export const TIMES: { id: TimeOfDay; label: string; from: number; to: number }[] = [
  { id: 'morning', label: 'Morning', from: 5, to: 12 },
  { id: 'afternoon', label: 'Afternoon', from: 12, to: 17 },
  { id: 'evening', label: 'Evening', from: 17, to: 22 },
  { id: 'night', label: 'Night', from: 22, to: 5 },
]

export function timeOfDay(d: Date): TimeOfDay {
  const h = d.getHours()
  if (h >= 5 && h < 12) return 'morning'
  if (h >= 12 && h < 17) return 'afternoon'
  if (h >= 17 && h < 22) return 'evening'
  return 'night'
}

const hour12 = (h: number) => `${h % 12 || 12} ${h < 12 || h === 24 ? 'AM' : 'PM'}`
/** "Night is 10 PM to 5 AM." for the times picked; '' for any time. */
export function timesLine(times: TimeOfDay[] | undefined): string {
  if (!times?.length) return ''
  const picked = TIMES.filter((t) => times.includes(t.id))
  return picked.map((t) => `${t.label} is ${hour12(t.from)} to ${hour12(t.to)}`).join(', ') + '.'
}

// The plan ----------------------------------------------------------------------------------------

export function defaultPlan(now = 0): AnchorPlan {
  return { v: 1, anchors: [{ id: BREATHE_ID, kind: 'breathe', on: false, minutes: 3 }], ask: false, shown: [...DEFAULT_SHOWN], own: [], updatedAt: now }
}

const clip = (s: unknown, n: number) => (typeof s === 'string' ? s.slice(0, n) : undefined)
const KINDS: AnchorKind[] = ['breathe', 'note', 'think', 'do', 'link', 'app']

/** A plan from anything (the bridge, an older app): sizes clamped, unknown parts dropped, Breathe always there. */
export function normalizePlan(raw: unknown): AnchorPlan {
  const base = defaultPlan()
  if (!raw || typeof raw !== 'object') return base
  const r = raw as Partial<AnchorPlan>
  const own = (Array.isArray(r.own) ? r.own : [])
    .filter((f): f is Feeling => !!f && typeof f.id === 'string' && typeof f.label === 'string' && f.label.trim() !== '')
    .slice(0, LIMITS.own).map((f) => ({ id: f.id.slice(0, 40), label: f.label.trim().slice(0, LIMITS.ownLabel) }))
  const known = new Set(allFeelings({ own }).map((f) => f.id))
  const anchors: Anchor[] = []
  for (const a of Array.isArray(r.anchors) ? r.anchors : []) {
    if (!a || typeof a.id !== 'string' || !KINDS.includes(a.kind)) continue
    if (anchors.some((x) => x.id === a.id)) continue
    const n: Anchor = { id: a.id.slice(0, 40), kind: a.kind, on: a.on !== false }
    if (a.kind === 'note') n.text = clip(a.text, LIMITS.note)
    if (a.kind === 'do') n.text = clip(a.text, LIMITS.do)
    if (a.kind === 'link') { n.text = clip(a.text, LIMITS.title); n.url = clip(a.url, LIMITS.url) }
    if (a.kind === 'app') { n.text = clip(a.text, LIMITS.title); n.pkg = clip(a.pkg, 200) }
    if (a.kind === 'think') n.lines = [0, 1, 2].map((i) => clip(a.lines?.[i], LIMITS.line) ?? '')
    if (a.kind === 'breathe') n.minutes = (BREATHE_MINUTES as readonly number[]).includes(a.minutes ?? 0) ? a.minutes : 3
    const times = (a.times ?? []).filter((t) => TIMES.some((x) => x.id === t))
    if (times.length && times.length < TIMES.length) n.times = times
    const feelings = (a.feelings ?? []).filter((f) => known.has(f))
    if (feelings.length) n.feelings = feelings
    if (typeof a.createdAt === 'number') n.createdAt = a.createdAt
    anchors.push(n)
    if (anchors.length >= LIMITS.anchors) break
  }
  if (!anchors.some((a) => a.id === BREATHE_ID)) anchors.unshift(base.anchors[0])
  const shown = (Array.isArray(r.shown) ? r.shown : base.shown).filter((id) => known.has(id))
  return {
    v: 1, anchors, ask: r.ask === true, own,
    shown: [...new Set(shown)].slice(0, LIMITS.shown),
    updatedAt: typeof r.updatedAt === 'number' ? r.updatedAt : 0,
  }
}

/** Has something to show (empty notes and links don't). */
export function usable(a: Anchor): boolean {
  switch (a.kind) {
    case 'breathe': return true
    case 'note': case 'do': return !!a.text?.trim()
    case 'think': return !!a.lines?.some((l) => l.trim())
    case 'link': return !!linkInfo(a.url ?? '')
    case 'app': return !!a.pkg
  }
}

/** The block screen changes only once the person has set something up (the owner's choice). */
export const isSetUp = (p: AnchorPlan) => p.ask || p.anchors.some((a) => a.on && usable(a))

/** Kinds that keep you on a wait screen (the profile pause, the Strict cooldown): no links or apps. */
export const STAY_KINDS: AnchorKind[] = ['breathe', 'note', 'think', 'do']

// Words -------------------------------------------------------------------------------------------

export const KIND_LABELS: Record<AnchorKind, string> = {
  breathe: 'Breathe', note: 'Note to self', think: 'Think it through', do: 'Something to do', link: 'Link', app: 'App to open',
}
export const THINK_LABELS = ['Right now', 'In 15 minutes', 'Tonight at bedtime']

/** The words a row or the block screen leads with. */
export function anchorTitle(a: Anchor): string {
  switch (a.kind) {
    case 'breathe': return `Breathe for ${a.minutes ?? 3} minute${(a.minutes ?? 3) === 1 ? '' : 's'}`
    case 'note': case 'do': return a.text?.trim() || KIND_LABELS[a.kind]
    case 'think': return a.lines?.find((l) => l.trim())?.trim() || KIND_LABELS.think
    case 'link': return a.text?.trim() || linkInfo(a.url ?? '')?.label || 'Link'
    case 'app': return a.text?.trim() || a.pkg || 'App'
  }
}

/** "Note · Evenings · When bored or tired". */
export function anchorLine(a: Anchor, plan: Pick<AnchorPlan, 'own'>): string {
  const kind = a.kind === 'link' ? linkInfo(a.url ?? '')?.kindLabel ?? 'Link' : a.kind === 'breathe' ? 'A slow breathing guide' : KIND_LABELS[a.kind]
  const parts = [kind]
  if (a.times?.length) parts.push(TIMES.filter((t) => a.times!.includes(t.id)).map((t) => t.label).join(', '))
  if (a.feelings?.length) {
    const names = a.feelings.map((f) => feelingLabel(plan, f).toLowerCase())
    parts.push(`When ${names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}` : names[0]}`)
  }
  return parts.join(' · ')
}

// Links -------------------------------------------------------------------------------------------

export interface LinkInfo {
  url: string
  domain: string
  kind: 'youtube-channel' | 'youtube-video' | 'youtube-short' | 'website'
  /** "YouTube channel", "YouTube video", "Website". */
  kindLabel: string
  /** "@handle" for a channel address. */
  handle?: string
  /** What to call it when the person gives no name. */
  label: string
}

/** An http(s) address, understood; null when it isn't one. A bare "example.com" gets https://. */
export function linkInfo(raw: string): LinkInfo | null {
  const s = raw.trim()
  if (!s || /\s/.test(s)) return null
  let u: URL
  try { u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`) } catch { return null }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null
  const host = u.hostname.toLowerCase()
  if (!host.includes('.') || host.endsWith('.')) return null
  const domain = host.replace(/^(www|m)\./, '')
  const url = u.toString()
  if (domain === 'youtube.com' || domain === 'music.youtube.com' || domain === 'youtu.be') {
    const path = u.pathname
    const at = path.match(/^\/(@[\w.-]+)/)
    if (at) return { url, domain, kind: 'youtube-channel', kindLabel: 'YouTube channel', handle: at[1].toLowerCase(), label: at[1] }
    if (/^\/(channel|c|user)\//.test(path)) return { url, domain, kind: 'youtube-channel', kindLabel: 'YouTube channel', label: decodeURIComponent(path.split('/')[2] ?? 'YouTube channel') }
    if (/^\/shorts\//.test(path)) return { url, domain, kind: 'youtube-short', kindLabel: 'YouTube Short', label: 'YouTube Short' }
    if (domain === 'youtu.be' || u.searchParams.get('v') || /^\/(watch|live|embed)/.test(path)) return { url, domain, kind: 'youtube-video', kindLabel: 'YouTube video', label: 'YouTube video' }
  }
  return { url, domain, kind: 'website', kindLabel: 'Website', label: domain }
}

const YOUTUBE_APP = 'com.google.android.youtube'

/**
 * The profile that blocks this link or app on this phone, or null. Same matching as the blocker
 * (setMatches: on, not allow-listed; the schedule is ignored, so "blocked at some times" counts),
 * plus "every website", allow-only profiles, and a YouTube link opening the YouTube app.
 * [ids]: this phone's device id(s), so profiles meant for other devices don't count.
 */
export function blockedBy(a: Pick<Anchor, 'kind' | 'url' | 'pkg' | 'text'>, sets: BlockSet[], ids: (string | null | undefined)[] = []): string | null {
  const live = sets.filter((s) => s.enabled && !isArchived(s) && onDevice(s.config, ids))
  if (a.kind === 'link') {
    const info = linkInfo(a.url ?? '')
    if (!info) return null
    const yt = info.kind !== 'website'
    for (const s of live) {
      if (s.config.phone?.allSites) return s.name
      if (setMatches(s, { domain: info.domain, url: info.url, title: null, ytChannel: info.handle ?? null })) return s.name
      if (yt && setMatches(s, { app: YOUTUBE_APP, appName: 'YouTube' })) return s.name
      if (info.kind === 'youtube-short' && s.config.phone?.sections?.includes('yt_shorts')) return s.name
    }
    return null
  }
  if (a.kind === 'app' && a.pkg) {
    for (const s of live) {
      // Allow-only: the listed phone apps are the allowed ones; every other app is blocked.
      if (s.config.phone?.allowOnly) {
        if (!s.config.block.some((r) => r.field === 'app' && r.value.toLowerCase() === a.pkg!.toLowerCase())) return s.name
      } else if (setMatches(s, { app: a.pkg, appName: a.text ?? null })) return s.name
    }
  }
  return null
}

// Choosing ----------------------------------------------------------------------------------------

export interface PickContext {
  now: Date
  /** The feeling tapped on this block screen. */
  feeling?: string
  journal: JournalEntry[]
  /** Only these kinds (wait screens: STAY_KINDS). */
  kinds?: AnchorKind[]
  /** Links and apps blocked right now. */
  blocked?: (a: Anchor) => boolean
  /** The entry of the block screen being shown, so it isn't read as the previous one. */
  currentId?: string
}

/** Per anchor: how often it was on screen when a block screen closed, and how often no block followed for 10 minutes. */
export function helpedStats(journal: JournalEntry[], nowMs: number): Map<string, { shown: number; helped: number }> {
  const out = new Map<string, { shown: number; helped: number }>()
  const sorted = [...journal].sort((a, b) => a.at - b.at)
  sorted.forEach((e, i) => {
    if (!e.anchor) return
    const next = sorted[i + 1]
    const end = e.closedAt ?? e.at
    const gap = (next ? next.at : nowMs) - end
    if (!next && gap < HELP_MS) return // too soon to tell
    const s = out.get(e.anchor) ?? { shown: 0, helped: 0 }
    s.shown++
    if (gap >= HELP_MS) s.helped++
    out.set(e.anchor, s)
  })
  return out
}

/**
 * The anchors to show, best first (docs/work/anchors/shape.md §6): on, usable, not blocked, right
 * time of day; a tapped feeling brings its anchors first and drops anchors only for other feelings;
 * the same anchor stays first within one episode (unless a tapped feeling brings a better fit);
 * otherwise more specific first, then the higher
 * "helped" rate, then the one shown longest ago, and not the previous episode's anchor first again.
 */
export function pickOrder(plan: AnchorPlan, c: PickContext): Anchor[] {
  const tod = timeOfDay(c.now)
  const nowMs = c.now.getTime()
  const list = plan.anchors.filter((a) => a.on && usable(a) && (!c.kinds || c.kinds.includes(a.kind)) && !c.blocked?.(a))
    .filter((a) => !a.times?.length || a.times.includes(tod))
    .filter((a) => !c.feeling || !a.feelings?.length || a.feelings.includes(c.feeling))
  if (!list.length) return []
  const past = c.journal.filter((e) => e.id !== c.currentId && e.at <= nowMs)
  const stats = helpedStats(past, nowMs)
  const lastShown = new Map<string, number>()
  for (const e of past) if (e.anchor && (lastShown.get(e.anchor) ?? -1) < e.at) lastShown.set(e.anchor, e.at)
  const spec = (a: Anchor) => (c.feeling && a.feelings?.includes(c.feeling) ? 2 : 0) + (a.times?.length ? 1 : 0)
  const rate = (a: Anchor) => { const s = stats.get(a.id); return ((s?.helped ?? 0) + 1) / ((s?.shown ?? 0) + 2) }
  const order = new Map(plan.anchors.map((a, i) => [a.id, i]))
  const sorted = [...list].sort((a, b) =>
    spec(b) - spec(a) || rate(b) - rate(a) || (lastShown.get(a.id) ?? -1) - (lastShown.get(b.id) ?? -1) || order.get(a.id)! - order.get(b.id)!)
  const prev = past.reduce<JournalEntry | undefined>((m, e) => (!m || e.at > m.at ? e : m), undefined)
  const prevAnchor = prev?.anchor ? sorted.find((a) => a.id === prev.anchor) : undefined
  if (prev && prevAnchor) {
    const end = prev.closedAt ?? prev.at
    // Same episode: keep it first, unless something fits better now (the feeling just tapped).
    if (nowMs - end < EPISODE_MS) return spec(prevAnchor) >= spec(sorted[0]) ? [prevAnchor, ...sorted.filter((a) => a !== prevAnchor)] : sorted
    if (sorted[0] === prevAnchor && sorted.length > 1) return [sorted[1], sorted[0], ...sorted.slice(2)]
  }
  return sorted
}

// The journal -------------------------------------------------------------------------------------

/** "Chose something else": I'll do this, Open, or a minute or more of breathing. */
export const chose = (e: JournalEntry) => e.acted === 'did' || e.acted === 'opened' || (e.breathedS ?? 0) >= BREATHE_COUNTS_S

export interface JournalSummary {
  blocks: number
  chose: number
  /** Most named first; `none` counts blocks without a feeling. */
  feelings: { id: string; count: number }[]
  none: number
  /** Blocks per hour of the day, 0..23. */
  hours: number[]
  /** Anchors acted on, most first. */
  chosen: { id: string; count: number }[]
}

export function summarize(journal: JournalEntry[], from: number, to: number): JournalSummary {
  const list = journal.filter((e) => e.at >= from && e.at < to)
  const feel = new Map<string, number>()
  const used = new Map<string, number>()
  const hours = Array.from({ length: 24 }, () => 0)
  let none = 0
  for (const e of list) {
    if (e.feeling) feel.set(e.feeling, (feel.get(e.feeling) ?? 0) + 1)
    else none++
    hours[new Date(e.at).getHours()]++
    if (chose(e) && e.anchor) used.set(e.anchor, (used.get(e.anchor) ?? 0) + 1)
  }
  const sortMap = (m: Map<string, number>) => [...m].map(([id, count]) => ({ id, count })).sort((a, b) => b.count - a.count || a.id.localeCompare(b.id))
  return { blocks: list.length, chose: list.filter(chose).length, feelings: sortMap(feel), none, hours, chosen: sortMap(used) }
}

/** The busiest stretch of hours, as "10 PM – 1 AM" (up to [span] hours), or null with too few blocks to say. */
export function busiestHours(hours: number[], span = 3, minBlocks = 5): string | null {
  const total = hours.reduce((s, n) => s + n, 0)
  if (total < minBlocks) return null
  let best = 0, at = 0
  for (let h = 0; h < 24; h++) {
    let s = 0
    for (let k = 0; k < span; k++) s += hours[(h + k) % 24]
    if (s > best) { best = s; at = h }
  }
  return `${hour12(at)} – ${hour12((at + span) % 24 || 24)}`
}

/** Monday 00:00 of the week [d] is in (local time). */
export function weekStart(d: Date): number {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7))
  return x.getTime()
}
