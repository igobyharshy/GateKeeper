/**
 * Reels and posts seen (usage_events.seen, Build 53): each one counted is its own row, with no
 * duration, at the moment it counted (it stayed on screen 1.5 s; once a day each). Its url is the
 * part of the app ("app:reels", "app:home", "app:community"…), yt_channel whose it was when the
 * screen showed it (r/name, @handle, creator, channel), title the post or caption when read.
 *
 * Time stays in the ordinary rows; these only count.
 */
import { appSiteOf, socialSite, type SocialSite } from './breakdown'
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
  /** 'web' for a browser's (Build 53): those are filed under their site, not the browser. */
  source?: string | null
  domain?: string | null
}

/** What a row is counted under: a phone app's package, or a browser's site ("reddit.com"). */
export const seenAppOf = (r: Pick<SeenRow, 'app' | 'source' | 'domain'>) => (r.source === 'web' && r.domain ? r.domain.replace(/^www\./, '') : r.app)
/** A browser's site ("reddit.com"), not a phone app's package ("com.reddit.frontpage"). */
export const isSiteKey = (key: string) => /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(key) && !/^(com|org|net|app|io|dev|de|ch|me)\.[a-z0-9]+\./i.test(key)
/** The site an app or a site is, for its words and its breakdown. */
export const seenSiteOf = (key: string): SocialSite | null => (isSiteKey(key) ? socialSite(key) ?? (key.replace(/^www\./, '') === 'instagram.com' ? 'instagram' : 'browser') : appSiteOf(key))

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
    const key = seenAppOf(r)
    let a = by.get(key)
    if (!a) by.set(key, (a = { app: key, label: key === r.app ? r.app_name || r.app : key, reels: 0, posts: 0 }))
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
  const mine = rows.filter((r) => seenAppOf(r) === app)
  if (!mine.length) return null
  const site = seenSiteOf(app) ?? 'app'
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
export const WORDS = { reel: 'Reel', reels: 'Reels', post: 'post', posts: 'posts' }
/** YouTube calls its reels Shorts. */
export const wordsFor = (site: SocialSite | null) => (site === 'youtube' ? { ...WORDS, reel: 'Short', reels: 'Shorts', post: 'video', posts: 'videos' } : site === 'pinterest' ? { ...WORDS, post: 'pin', posts: 'pins' } : WORDS)

/**
 * The part of a site a browser counted a Reel or post in, named as the phone names an app's parts
 * (APP_PART): "home", "community", "post", "shorts", "reels", "profile", "explore", "search".
 */
export function seenPartOf(url: string): string {
  let u: URL
  try { u = new URL(url) } catch { return 'other' }
  const h = u.hostname.replace(/^(www|m|mobile|old|new|sh)\./, '')
  const p = u.pathname
  if (h === 'youtube.com') return p.startsWith('/shorts') ? 'shorts' : p === '/watch' ? 'video' : p === '/' ? 'home' : p.startsWith('/@') || p.startsWith('/channel') ? 'channel' : p.startsWith('/results') ? 'search' : 'other'
  if (h === 'reddit.com') {
    if (/\/comments\//.test(p)) return 'post'
    if (/^\/r\/[^/]+/.test(p)) return 'community'
    if (/^\/(u|user)\//.test(p)) return 'profile'
    if (p.startsWith('/search')) return 'search'
    return /^\/(best|hot|new|top|rising)?\/?$/.test(p) || p === '/' ? 'home' : 'other'
  }
  if (h === 'x.com' || h === 'twitter.com') {
    if (/\/status\//.test(p)) return 'post'
    if (p === '/home' || p === '/') return 'home'
    if (p.startsWith('/explore') || p.startsWith('/search')) return 'explore'
    if (p.startsWith('/notifications')) return 'notifications'
    return /^\/\w{1,15}\/?$/.test(p) ? 'profile' : 'other'
  }
  if (h === 'instagram.com') {
    if (/^\/(?:[\w.]+\/)?reels?\//.test(p) || p === '/reels/') return 'reels'
    if (/^\/(?:[\w.]+\/)?p\//.test(p)) return 'post'
    if (p === '/') return 'home'
    if (p.startsWith('/explore')) return 'explore'
    return /^\/[\w.]+\/?$/.test(p) ? 'profile' : 'other'
  }
  return 'other'
}
