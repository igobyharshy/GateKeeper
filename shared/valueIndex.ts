/**
 * Search over every YouTube channel or subreddit you've ever had time in, or named in a rule, for
 * the rule editor's value box (web: settings/categories/ValueInput.tsx). Pure and tested
 * (shared/test/valueIndex.test.ts).
 *
 * - One entry per channel (by @handle, else UC… id, else name) or subreddit (by name, any case).
 *   A channel seen once by name only joins the entry that has that name and a handle.
 * - Search is case-insensitive and matches anywhere in the handle or the name ("@" optional):
 *   exact first, then starts-with, then a word that starts with it, then anywhere; ties by time.
 */
import { parseChannel } from './stats'
import { normReddit, redditOf } from './rules'

export interface IndexEntry {
  key: string
  /** What a rule stores: the @handle (else the id, else the name), or "r/name". */
  value: string
  /** The display name ("Veritasium"; "r/AskReddit"). */
  name: string
  handle: string
  /** For matching rules and finding its category: the channel as the extension saved it. */
  raw: string
  seconds: number
}

/** Channels from tracked time (yt_channel as saved: "Name\n@handle\nUC…") and from rules (value, label). */
export function channelIndex(rows: { raw?: string | null; seconds: number }[], rules: { value: string; label?: string }[] = []): IndexEntry[] {
  const byKey = new Map<string, IndexEntry>()
  const add = (raw: string, seconds: number) => {
    const c = parseChannel(raw)
    if (!c) return
    const e = byKey.get(c.key)
    if (e) {
      e.seconds += seconds
      if (!e.handle && c.handle) e.handle = c.handle
      if ((e.name === e.handle || e.name === e.value) && c.name && c.name !== c.handle) e.name = c.name
      if (c.raw.length > e.raw.length) e.raw = c.raw
      return
    }
    byKey.set(c.key, { key: c.key, value: c.handle || c.id || c.name, name: c.name, handle: c.handle, raw: c.raw, seconds })
  }
  for (const r of rows) if (r.raw) add(r.raw, Math.max(0, r.seconds || 0))
  for (const r of rules) {
    const v = r.value.trim()
    if (!v) continue
    add([r.label && r.label !== v ? r.label : '', v.startsWith('@') || /^UC[\w-]{20,}$/.test(v) ? v : r.label ? `@${v.replace(/^@/, '')}` : v].filter(Boolean).join('\n'), 0)
  }
  // Fold name-only entries into the entry with that name and a handle.
  const named = new Map<string, IndexEntry>()
  for (const e of byKey.values()) if (e.handle) named.set(e.name.toLowerCase(), e)
  for (const [k, e] of byKey) {
    if (e.handle) continue
    const into = named.get(e.name.toLowerCase())
    if (into && into !== e) { into.seconds += e.seconds; byKey.delete(k) }
  }
  return [...byKey.values()]
}

const SUB = /(?:^|[\s(/[])r\/([A-Za-z0-9][A-Za-z0-9_]{1,20})\b/g

/** Subreddits from tracked time (reddit.com addresses; "r/name" in a title, as the Reddit app shows it) and rules. */
export function redditIndex(rows: { url?: string | null; title?: string | null; seconds: number }[], rules: { value: string }[] = []): IndexEntry[] {
  const byKey = new Map<string, IndexEntry>()
  const add = (sub: string, seconds: number) => {
    const name = sub.replace(/^r\//i, '')
    if (!/^[A-Za-z0-9][A-Za-z0-9_]{1,20}$/.test(name) || /^(popular|all|home)$/i.test(name)) return
    const key = name.toLowerCase()
    const e = byKey.get(key)
    if (e) { e.seconds += seconds; return }
    byKey.set(key, { key, value: `r/${name}`, name: `r/${name}`, handle: '', raw: `r/${name}`, seconds })
  }
  for (const r of rows) {
    const s = Math.max(0, r.seconds || 0)
    const fromUrl = redditOf(r.url ?? '').filter((x) => x.startsWith('r/'))
    const fromTitle = [...(r.title ?? '').matchAll(SUB)].map((m) => `r/${m[1]}`)
    // One subreddit per moment: the address wins, else the first one the title names.
    const sub = fromUrl[0] ?? fromTitle[0]
    if (sub) add(sub, s)
  }
  for (const r of rules) { const v = normReddit(r.value); if (v.startsWith('r/')) add(v, 0) }
  return [...byKey.values()]
}

/** The best [limit] entries for [q]; with nothing typed, the ones with the most time. */
export function searchIndex(idx: IndexEntry[], q: string, limit = 8): IndexEntry[] {
  const n = q.trim().toLowerCase().replace(/^@/, '').replace(/^\/?r\//, '')
  const byTime = (a: IndexEntry, b: IndexEntry) => b.seconds - a.seconds || a.name.localeCompare(b.name)
  if (!n) return [...idx].sort(byTime).slice(0, limit)
  const score = (e: IndexEntry): number => {
    const hs = [e.handle.toLowerCase().replace(/^@/, ''), e.name.toLowerCase().replace(/^r\//, ''), e.value.toLowerCase().replace(/^@|^r\//, '')].filter(Boolean)
    if (hs.some((h) => h === n)) return 0
    if (hs.some((h) => h.startsWith(n))) return 1
    if (hs.some((h) => h.split(/[\s_.-]+/).some((w) => w.startsWith(n)))) return 2
    if (hs.some((h) => h.includes(n))) return 3
    return -1
  }
  const hits: [number, IndexEntry][] = []
  for (const e of idx) { const s = score(e); if (s >= 0) hits.push([s, e]) }
  return hits.sort((a, b) => a[0] - b[0] || byTime(a[1], b[1])).slice(0, limit).map((x) => x[1])
}
