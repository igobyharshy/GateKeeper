/**
 * Reels and posts seen (usage_events.seen, Build 53): each one counted is its own row, with no
 * duration, at the moment it counted (it stayed on screen 1.5 s; once a day each). Its url is the
 * part of the app ("app:reels", "app:home", "app:community"…), yt_channel whose it was when the
 * screen showed it (r/name, @handle, creator, channel), title the post or caption when read.
 *
 * Time stays in the ordinary rows; these only count.
 */
import { appSiteOf, type SocialSite } from './breakdown'
import { parseChannel } from './stats'

export type SeenKind = 'reel' | 'post'

export interface SeenRow {
  device_id: string
  app: string
  app_name: string | null
  url: string | null
  yt_channel: string | null
  title: string | null
  seen: SeenKind
  /** When it counted (ms). */
  at: number
}

export interface Counts { reels: number; posts: number }

export interface SeenApp extends Counts {
  app: string
  label: string
}

export interface SeenSummary extends Counts {
  /** Apps with anything counted, most first. */
  apps: SeenApp[]
}

const add = (c: Counts, k: SeenKind) => { if (k === 'reel') c.reels++; else c.posts++ }
export const countOf = (c: Counts) => c.reels + c.posts

/** Every app's reels and posts in [rows], most first. */
export function seenSummary(rows: SeenRow[]): SeenSummary {
  const by = new Map<string, SeenApp>()
  const out: SeenSummary = { reels: 0, posts: 0, apps: [] }
  for (const r of rows) {
    let a = by.get(r.app)
    if (!a) by.set(r.app, (a = { app: r.app, label: r.app_name || r.app, reels: 0, posts: 0 }))
    add(a, r.seen)
    add(out, r.seen)
  }
  out.apps = [...by.values()].sort((a, b) => countOf(b) - countOf(a) || a.label.localeCompare(b.label))
  return out
}

/** Reels and posts in each of [n] slots of [size] ms from [from] (hours of a day, days of a period). */
export function seenSlots(rows: SeenRow[], from: number, size: number, n: number, edges?: number[]): Counts[] {
  const out = Array.from({ length: n }, () => ({ reels: 0, posts: 0 }))
  for (const r of rows) {
    let i: number
    if (edges) { i = edges.findIndex((e, j) => r.at >= e && r.at < (edges[j + 1] ?? Infinity)) } else i = Math.floor((r.at - from) / size)
    if (i >= 0 && i < n) add(out[i], r.seen)
  }
  return out
}

/** The part of an app a row counted in ("reels", "home", "community"…), as the breakdown keys it. */
export const partOf = (r: Pick<SeenRow, 'url'>) => (r.url?.startsWith('app:') ? r.url.slice(4) || 'other' : 'other')

/**
 * Whose a counted row was, keyed as the breakdown keys its groups (shared/breakdown.ts whoOf), so
 * the two meet: r/gta, an Instagram account, a YouTube channel's key.
 */
export function seenKeyOf(site: SocialSite, raw: string | null): string | null {
  const v = (raw ?? '').trim()
  if (!v) return null
  if (site === 'youtube') {
    return parseChannel(v)?.key ?? null
  }
  if (site === 'twitter') return v.replace(/^@/, '').toLowerCase()
  return v.toLowerCase()
}

/** An app's counts by part and by whose, for its breakdown. */
export interface SeenInside { parts: Map<string, Counts>; groups: Map<string, Counts & { label: string }>; total: Counts }

export function seenInside(rows: SeenRow[], app: string): SeenInside | null {
  const mine = rows.filter((r) => r.app === app)
  if (!mine.length) return null
  const site = appSiteOf(app) ?? 'app'
  const parts = new Map<string, Counts>()
  const groups = new Map<string, Counts & { label: string }>()
  const total = { reels: 0, posts: 0 }
  for (const r of mine) {
    const p = partOf(r)
    let pc = parts.get(p)
    if (!pc) parts.set(p, (pc = { reels: 0, posts: 0 }))
    add(pc, r.seen)
    add(total, r.seen)
    const k = seenKeyOf(site, r.yt_channel)
    if (k) {
      let g = groups.get(k)
      if (!g) groups.set(k, (g = { reels: 0, posts: 0, label: site === 'youtube' ? parseChannel(r.yt_channel)?.name ?? '' : site === 'twitter' ? `@${(r.yt_channel ?? '').trim().replace(/^@/, '')}` : (r.yt_channel ?? '').trim() }))
      add(g, r.seen)
    }
  }
  return { parts, groups, total }
}

/** "12 reels", "1 post", "12 reels · 3 posts" (nothing when both are 0). */
export function countsLabel(c: Counts, words: { reel: string; reels: string; post: string; posts: string } = WORDS): string {
  return [c.reels ? `${c.reels.toLocaleString()} ${c.reels === 1 ? words.reel : words.reels}` : '', c.posts ? `${c.posts.toLocaleString()} ${c.posts === 1 ? words.post : words.posts}` : '']
    .filter(Boolean).join(' · ')
}
export const WORDS = { reel: 'reel', reels: 'reels', post: 'post', posts: 'posts' }
/** YouTube calls its reels Shorts. */
export const wordsFor = (site: SocialSite | null) => (site === 'youtube' ? { ...WORDS, reel: 'Short', reels: 'Shorts', post: 'video', posts: 'videos' } : site === 'pinterest' ? { ...WORDS, post: 'pin', posts: 'pins' } : WORDS)
