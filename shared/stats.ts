/**
 * Turns usage rows into what the reports show: category time (ActivityWatch-style tree), time
 * per device and app with the titles inside, how well each day went (0–100, 0–5 stars) and a
 * level from the last 7 days (Your Hour's ladder).
 *
 * Categories carry a personal rating from 0 (pure brain rot) to 10 (great use of time). Time in
 * low-rated categories eats a daily budget; time rated 6+ doesn't count as screen time at all.
 */
import { socialSite, type PageTime } from './breakdown'
import type { Category, Device, UsageRow } from './model'
import { ruleMatches, specificity, type Subject } from './rules'

export const UNCATEGORIZED = '__uncategorized__'
export const NEUTRAL = 5

// Browsers ------------------------------------------------------------------------------------

/** Which browser a PC window belongs to, in the same words the extension uses for `app`. */
export function browserOfWindow(app: string): string | null {
  const exe = (app.split(/[\\/]/).pop() ?? app).toLowerCase().replace(/\.exe$/, '')
  if (exe === 'chrome') return 'chrome'
  if (exe === 'msedge') return 'msedge'
  if (['firefox', 'librewolf', 'waterfox', 'floorp', 'zen', 'palemoon', 'mercury'].includes(exe)) return 'firefox'
  if (exe === 'brave') return 'brave'
  if (exe === 'opera' || exe === 'opera_gx') return 'opera'
  if (['vivaldi', 'arc', 'chromium', 'thorium', 'yandex', 'supermium'].includes(exe)) return 'chromium'
  return null
}

/** Sites a browser tab's title names in its last part ("Video - YouTube", "Home / X"). */
const TITLE_SITES: Record<string, string> = {
  youtube: 'youtube.com', 'youtube music': 'music.youtube.com', reddit: 'reddit.com', instagram: 'instagram.com',
  facebook: 'facebook.com', netflix: 'netflix.com', twitch: 'twitch.tv', gmail: 'mail.google.com', 'google search': 'google.com',
  wikipedia: 'wikipedia.org', github: 'github.com', linkedin: 'linkedin.com', 'prime video': 'primevideo.com', discord: 'discord.com',
  whatsapp: 'web.whatsapp.com', chatgpt: 'chatgpt.com', claude: 'claude.ai', tiktok: 'tiktok.com', pinterest: 'pinterest.com',
  quora: 'quora.com', 'stack overflow': 'stackoverflow.com', medium: 'medium.com', 'google docs': 'docs.google.com',
  'google sheets': 'docs.google.com', 'google slides': 'docs.google.com', 'google drive': 'drive.google.com',
  'google calendar': 'calendar.google.com', crunchyroll: 'crunchyroll.com', threads: 'threads.net', bluesky: 'bsky.app',
  tumblr: 'tumblr.com', imdb: 'imdb.com', duckduckgo: 'duckduckgo.com', 'disney+': 'disneyplus.com', hotstar: 'hotstar.com',
  'jiohotstar': 'hotstar.com', 'spotify': 'open.spotify.com', 'amazon.com': 'amazon.com', 'amazon.in': 'amazon.in',
}
const BROWSER_TAIL = /\s+[-\u2014\u2013]\s+(mozilla firefox|firefox|librewolf|waterfox|floorp|zen browser|zen|mercury|pale moon|google chrome|microsoft\u200b?\s?edge|brave|opera|vivaldi|chromium|thorium|supermium|arc|private browsing|personal|work)$/i
const ADDRESS = /^(?:https?:\/\/)?(?:www\.|m\.)?((?:[a-z0-9-]+\.)+[a-z]{2,})(?:[/:?#]\S*)?$/i

/**
 * The site a PC browser window shows, read from its title, for time the browser extension didn't
 * report (it isn't in that browser). Only a title that names the site clearly counts: an address
 * ("example.com") or a well-known site after the page's own title ("Video - YouTube", "Home / X").
 * Anything else stays the browser's own time.
 */
export function siteOfTitle(title: string | null | undefined): string | null {
  let t = (title ?? '').trim()
  for (let i = 0; i < 3; i++) t = t.replace(BROWSER_TAIL, '').trim()
  t = t.replace(/\s+and \d+ more pages?$/i, '').replace(/^\(\d+\+?\)\s*/, '').trim()
  if (!t) return null
  const whole = ADDRESS.exec(t)
  if (whole) return whole[1].toLowerCase()
  const known = TITLE_SITES[t.toLowerCase()]
  if (known) return known
  if (/\s\/\s(X|Twitter)$/.test(t) || t === 'X' || t === 'Twitter') return 'x.com'
  const last = t.split(/\s[-\u2014\u2013|\u00b7]\s/).pop()!.trim()
  if (last === t) return null
  const a = ADDRESS.exec(last)
  if (a) return a[1].toLowerCase()
  return TITLE_SITES[last.toLowerCase()] ?? null
}

/** A title's first and last parts ("Episode 13 | Aniwatch" → Episode 13, Aniwatch), without the browser's name. */
function titleEnds(title: string | null | undefined): { first: string; last: string; whole: string } | null {
  let t = (title ?? '').trim()
  for (let i = 0; i < 3; i++) t = t.replace(BROWSER_TAIL, '').trim()
  t = t.replace(/^\(\d+\+?\)\s*/, '').trim()
  const parts = t.split(/\s[-\u2014\u2013|\u00b7]\s/).map((x) => x.trim()).filter(Boolean)
  if (parts.length < 2) return null
  return { first: parts[0], last: parts[parts.length - 1], whole: t }
}

/** A part that can be a site's name: short, with letters, not a number or a counter. */
const nameLike = (x: string) => x.length >= 2 && x.length <= 40 && /\p{L}/u.test(x) && x.split(/\s+/).length <= 4 && !/^(new tab|untitled|home|loading)/i.test(x)

/**
 * Site names learned from PC browser windows the extension didn't report (Build 40): a title's last
 * part that comes back on two or more different pages is the site's name ("…Episode 13 | Aniwatch",
 * "…Episode 11 | Aniwatch" → Aniwatch). Adds to [names] (lower-case → as written) and returns it.
 */
export function learnTitleSites(rows: Iterable<{ source: string; app: string; title: string | null; domain: string | null }>, names: Map<string, string> = new Map()): Map<string, string> {
  const seen = new Map<string, { name: string; pages: Set<string> }>()
  for (const r of rows) {
    if (r.source !== 'window' || r.domain || !browserOfWindow(r.app) || siteOfTitle(r.title)) continue
    const t = titleEnds(r.title)
    if (!t || !nameLike(t.last)) continue
    const k = t.last.toLowerCase()
    let v = seen.get(k)
    if (!v) seen.set(k, (v = { name: t.last, pages: new Set() }))
    v.pages.add(t.whole.toLowerCase())
  }
  for (const [k, v] of seen) if (v.pages.size >= 2 && !names.has(k)) names.set(k, v.name)
  return names
}

/**
 * A PC browser window with its site read from the title: an address or a well-known site (see
 * siteOfTitle), else a site name learned from its other pages (learnTitleSites), at the end of the
 * title or, on the site's own front page, at its start. Others unchanged.
 */
export function withTitleSite<T extends { source: string; app: string; title: string | null; domain: string | null }>(r: T, names?: Map<string, string>): T {
  if (r.source !== 'window' || r.domain || !browserOfWindow(r.app)) return r
  let d = siteOfTitle(r.title)
  if (!d && names?.size) {
    const t = titleEnds(r.title)
    if (t) d = names.get(t.last.toLowerCase()) ?? names.get(t.first.toLowerCase()) ?? null
  }
  return d ? { ...r, domain: d } : r
}

/**
 * Whether a phone app is a web browser (Build 29). The phone app reports the pages it shows as
 * sites, so on a phone, like on a computer, a site beats its browser's own time.
 */
export function isPhoneBrowser(pkg: string): boolean {
  return /^(com\.android\.chrome|com\.chrome\.(beta|dev|canary)|org\.mozilla\.|com\.microsoft\.emmx|com\.sec\.android\.app\.sbrowser|com\.brave\.browser|com\.opera\.|com\.duckduckgo\.mobile|com\.vivaldi\.browser|app\.vanadium\.browser|com\.kiwibrowser\.|org\.cromite\.|org\.bromite\.|io\.github\.forkmaintainers\.iceraven|us\.spotco\.fennec|org\.ironfoxoss\.|org\.torproject\.|com\.ecosia\.android|com\.sec\.android\.app\.sbrowser\.beta)/.test(pkg)
}

/**
 * Which line of "Where your time went" a row belongs to (Build 31). Apps are one line per app,
 * sites one line per site, on a phone too: a page whose site the phone could read is that site's
 * line, like on a computer, so youtube.com is youtube.com whichever browser showed it. Only what a
 * phone's browser showed without a readable site stays the browser's line (Build 37 folded every
 * page into the browser, which hid what you were doing behind "Firefox").
 */
export function lineOf(r: Pick<UsageRow, 'source' | 'app' | 'app_name' | 'domain'> & { title?: string | null }, c: string): { key: string; label: string; source: UsageRow['source']; folded: boolean } {
  // Calls the phone counted (screen on or off) are a line of their own: "WhatsApp calls".
  if (r.source === 'background' && (r.title === 'Call' || r.title === 'Phone call')) {
    const label = r.title === 'Phone call' ? 'Phone calls' : `${prettyApp(r.app, r.app_name)} calls`
    return { key: `call:${label.toLowerCase()}`, label, source: 'background', folded: false }
  }
  // A phone's browser: a page with its site is that site's line; the rest is the browser's.
  if (isPhoneBrowser(r.app) && r.domain) return { key: `web:${r.domain}`, label: r.domain, source: 'web', folded: false }
  // A PC browser window whose site its title named (the extension wasn't in that browser).
  if (r.source === 'window' && r.domain && browserOfWindow(r.app)) return { key: `web:${r.domain}`, label: r.domain, source: 'web', folded: false }
  if (isPhoneBrowser(r.app)) {
    const label = prettyApp(r.app, r.app_name)
    return { key: `app:${label.toLowerCase()}`, label, source: 'app', folded: r.source !== 'app' }
  }
  // Played in the background from a site: that site's line.
  if (r.source === 'background' && r.domain) return lineOf({ ...r, source: 'web' }, c)
  if (r.source === 'web') return { key: `web:${r.domain}`, label: r.domain || 'Website', source: 'web', folded: false }
  const label = prettyApp(r.app, r.app_name)
  return { key: `app:${label.toLowerCase()}`, label, source: r.source, folded: false }
}

/**
 * Browser windows on the PC are replaced by the extension's per-site detail for the same browser
 * and day. Older extension builds called every Chromium browser "chrome", so "chrome" covers them.
 */
/** The computer a device belongs to: a linked browser's PC, otherwise the device itself. */
export function machineOf(id: string, devices?: Map<string, Device>): string {
  const p = devices?.get(id)?.parent_id
  return p && devices?.has(p) ? p : id
}

/**
 * Browser time on a PC is reported twice: as the browser's window (Windows app) and as sites (extension).
 * For browsers linked to their PC the server already split it exactly (usage_rows), so only unlinked
 * browsers fall back to dropping the PC's window time for that browser on days the extension reported.
 */
export function dedupeBrowsers(rows: UsageRow[], devices?: Map<string, Device>): UsageRow[] {
  const linked = new Set<string>()
  if (devices) for (const d of devices.values()) if (d.parent_id && d.browser) linked.add(`${d.parent_id}|${d.browser.toLowerCase()}`)
  const web = new Set<string>()
  for (const r of rows) if (r.source === 'web' && !devices?.get(r.device_id)?.parent_id) web.add(`${r.day ?? ''}|${r.app}`)
  if (web.size === 0) return rows
  return rows.filter((r) => {
    if (r.source !== 'window') return true
    const b = browserOfWindow(r.app)
    if (!b) return true
    if (linked.has(`${r.device_id}|${r.app.toLowerCase()}`)) return true
    const d = r.day ?? ''
    return !(web.has(`${d}|${b}`) || (b === 'chromium' && web.has(`${d}|chrome`)))
  })
}

// Categories ----------------------------------------------------------------------------------

export function subjectOf(r: UsageRow): Subject {
  return { app: r.app, appName: r.app_name, title: r.title, domain: r.domain, url: r.url ?? r.domain, page: r.title, ytChannel: r.yt_channel ?? null, ytCategory: r.yt_category ?? null }
}

/** A YouTube channel as the extension saved it ("Name\n@handle\nUC…"), split into its parts. */
export interface ChannelId {
  /** Stable key: the @handle, else the UC… id, else the name (lower case). */
  key: string
  name: string
  handle: string
  id: string
  /** The raw value, for matching rules against it. */
  raw: string
}

export function parseChannel(raw: string | null | undefined): ChannelId | null {
  const parts = (raw ?? '').split('\n').map((x) => x.trim()).filter(Boolean)
  if (!parts.length) return null
  const handle = parts.find((x) => x.startsWith('@')) ?? ''
  const id = parts.find((x) => /^UC[\w-]{20,}$/.test(x)) ?? ''
  const name = parts.find((x) => x !== handle && x !== id) ?? handle ?? id
  const key = (handle || id || name).toLowerCase()
  return { key, name: name || handle || id, handle, id, raw: raw ?? '' }
}

export interface CategoryIndex {
  byId: Map<string, Category>
  depth: Map<string, number>
  children: Map<string | null, Category[]>
  /** Rating for time nobody categorized. */
  uncategorizedRating: number
}

export function indexCategories(categories: Category[], uncategorizedRating = NEUTRAL): CategoryIndex {
  const byId = new Map(categories.map((c) => [c.id, c]))
  const children = new Map<string | null, Category[]>()
  for (const c of categories) {
    const k = c.parent_id && byId.has(c.parent_id) ? c.parent_id : null
    children.set(k, [...(children.get(k) ?? []), c])
  }
  for (const list of children.values()) list.sort((a, b) => a.position - b.position || a.name.localeCompare(b.name))
  const depth = new Map<string, number>()
  const walk = (parent: string | null, d: number) => {
    for (const c of children.get(parent) ?? []) {
      depth.set(c.id, d)
      walk(c.id, d + 1)
    }
  }
  walk(null, 0)
  return { byId, depth, children, uncategorizedRating }
}

/**
 * The most specific matching rule wins (a title or channel rule beats a whole site, which beats a
 * whole app). Ties go to the deeper category, then the one listed first.
 */
export function categorize(s: Subject, idx: CategoryIndex): string {
  let best: Category | null = null
  let bestKey = [-1, -1, 0]
  for (const c of idx.byId.values()) {
    let spec = -1
    for (const r of c.rules ?? []) if (ruleMatches(r, s)) spec = Math.max(spec, specificity(r))
    if (spec < 0) continue
    const key = [spec, idx.depth.get(c.id) ?? 0, -c.position]
    if (key[0] > bestKey[0] || (key[0] === bestKey[0] && (key[1] > bestKey[1] || (key[1] === bestKey[1] && key[2] > bestKey[2])))) {
      best = c
      bestKey = key
    }
  }
  return best?.id ?? UNCATEGORIZED
}

export function pathOf(categoryId: string, idx: CategoryIndex): Category[] {
  const out: Category[] = []
  let c = idx.byId.get(categoryId)
  while (c && out.length < 20) {
    out.unshift(c)
    c = c.parent_id ? idx.byId.get(c.parent_id) : undefined
  }
  return out
}

/** A category's own rating, else its nearest parent's, else neutral. */
export function ratingOf(categoryId: string, idx: CategoryIndex): number {
  if (categoryId === UNCATEGORIZED) return idx.uncategorizedRating
  const path = pathOf(categoryId, idx)
  for (let i = path.length - 1; i >= 0; i--) if (path[i].rating != null) return path[i].rating!
  return NEUTRAL
}

export interface Band {
  id: 'rot' | 'bad' | 'meh' | 'neutral' | 'okay' | 'good' | 'great'
  name: string
  /** CSS colour (a variable from the theme). */
  color: string
}

const BANDS: Band[] = [
  { id: 'rot', name: 'Brain rot', color: 'var(--r-rot)' },
  { id: 'bad', name: 'Bad', color: 'var(--r-bad)' },
  { id: 'meh', name: 'Meh', color: 'var(--r-meh)' },
  { id: 'neutral', name: 'Neutral', color: 'var(--r-neutral)' },
  { id: 'okay', name: 'Okay', color: 'var(--r-okay)' },
  { id: 'good', name: 'Good', color: 'var(--r-good)' },
  { id: 'great', name: 'Great', color: 'var(--r-great)' },
]

/** 0–1 brain rot, 2–3 bad, 4 meh, 5 neutral, 6 okay, 7–8 good, 9–10 great. */
export function bandOf(rating: number): Band {
  const r = Math.round(rating)
  return BANDS[r <= 1 ? 0 : r <= 3 ? 1 : r === 4 ? 2 : r === 5 ? 3 : r === 6 ? 4 : r <= 8 ? 5 : 6]
}

// Devices and apps ----------------------------------------------------------------------------

export type DeviceGroup = 'phone' | 'pc'

export function groupOf(kind: string | undefined): DeviceGroup {
  return kind === 'android' ? 'phone' : 'pc'
}

export function prettyApp(app: string, appName: string | null | undefined): string {
  if (appName) return appName
  const base = app.split(/[\\/]/).pop() ?? app
  if (base.includes('.') && !base.toLowerCase().endsWith('.exe')) {
    const last = base.split('.').filter((p) => !['com', 'android', 'app', 'apps', 'google', 'org', 'www', 'mobile'].includes(p)).pop() ?? base
    return last.charAt(0).toUpperCase() + last.slice(1)
  }
  const name = base.replace(/\.exe$/i, '')
  return name.charAt(0).toUpperCase() + name.slice(1)
}

// Day stats -----------------------------------------------------------------------------------

export interface Item {
  key: string
  /** App name, or the site for browser time. */
  label: string
  source: UsageRow['source']
  app: string
  domain: string | null
  seconds: number
  categoryId: string
  rating: number
  /** Seconds per device. */
  devices: Map<string, number>
  /** Seconds per window / tab title, for "what exactly". */
  titles: Map<string, number>
  /** Where each title happened ([start, end] in ms), to show it on the timeline. */
  spans?: Map<string, [number, number][]>
  /** YouTube: time per channel inside this site, each categorized on its own. */
  channels: Map<string, ChannelTime>
  /** YouTube, Reddit, Twitter: every page title with its address, for the breakdown (shared/breakdown.ts). */
  pages?: PageTime[]
  /** When it was last used (ms), for "Latest first". */
  lastAt?: number
  /** Addresses seen, with time (for search). */
  urls?: Map<string, number>
}

export interface ChannelTime extends ChannelId {
  seconds: number
  categoryId: string
  rating: number
}

export interface DayStats {
  totalS: number
  /** Time in categories rated below 5, weighted by how low (0 counts fully, 4 counts a fifth). */
  lowWeightedS: number
  /** Time in categories rated below 5, unweighted. */
  lowS: number
  /** Time in categories rated 6 or more (not counted as screen time). */
  goodS: number
  /** Seconds per category, including parents (tree totals). */
  byCategory: Map<string, number>
  /** Seconds per rating 0..10. */
  byRating: number[]
  byGroup: Record<DeviceGroup, number>
  byDevice: Map<string, number>
  /** Seconds per computer or phone: a linked browser's time counts toward its PC. */
  byMachine: Map<string, number>
  /** Build 23: time on more than one machine at once, counted once in totalS (sum of byMachine − totalS). */
  sameTimeS?: number
  items: Item[]
}

export function emptyDay(): DayStats {
  return { totalS: 0, lowWeightedS: 0, lowS: 0, goodS: 0, byCategory: new Map(), byRating: Array(11).fill(0), byGroup: { phone: 0, pc: 0 }, byDevice: new Map(), byMachine: new Map(), items: [] }
}

/** Categorize once per distinct subject; reports run this over thousands of rows. */
export function makeCategorizer(idx: CategoryIndex) {
  const cache = new Map<string, string>()
  return (r: UsageRow): string => {
    if (r.cat) return r.cat
    const k = `${r.source}|${r.app}|${r.app_name}|${r.domain}|${r.title}|${r.url}|${r.yt_channel ?? ''}|${r.yt_category ?? ''}`
    let c = cache.get(k)
    if (c === undefined) {
      c = categorize(subjectOf(r), idx)
      cache.set(k, c)
    }
    return c
  }
}

export function computeDay(rows: UsageRow[], idx: CategoryIndex, devices: Map<string, Device>, cat = makeCategorizer(idx),
  opts: { resolved?: boolean; machine?: (r: UsageRow) => string } = {}): DayStats {
  const d = emptyDay()
  const items = new Map<string, Item>()
  const byCat = new Map<string, Map<string, number>>()
  // Rows from shared/overlap.ts are already one-thing-at-a-time per machine.
  for (const r of opts.resolved ? rows : dedupeBrowsers(rows, devices)) {
    const s = Number(r.seconds) || 0
    if (s <= 0) continue
    const c = cat(r)
    const rating = ratingOf(c, idx)
    d.totalS += s
    d.byRating[Math.max(0, Math.min(10, Math.round(rating)))] += s
    if (rating < NEUTRAL) {
      d.lowS += s
      d.lowWeightedS += (s * (NEUTRAL - rating)) / NEUTRAL
    } else if (rating > NEUTRAL) d.goodS += s
    if (c === UNCATEGORIZED) d.byCategory.set(c, (d.byCategory.get(c) ?? 0) + s)
    else for (const p of pathOf(c, idx)) d.byCategory.set(p.id, (d.byCategory.get(p.id) ?? 0) + s)
    d.byGroup[groupOf(devices.get(r.device_id)?.kind)] += s
    d.byDevice.set(r.device_id, (d.byDevice.get(r.device_id) ?? 0) + s)
    const m = opts.machine ? opts.machine(r) : machineOf(r.device_id, devices)
    d.byMachine.set(m, (d.byMachine.get(m) ?? 0) + s)

    // The same app on the phone and the PC (WhatsApp, Spotify…) is one line with both device tags.
    const line = lineOf(r, c)
    const { key, label } = line
    let it = items.get(key)
    if (!it) {
      it = {
        key,
        label,
        source: line.source,
        app: r.app,
        // A phone browser's own line is the browser, whatever site it showed first.
        domain: line.source === 'web' ? r.domain : line.folded || isPhoneBrowser(r.app) ? null : r.domain,
        seconds: 0,
        categoryId: c,
        rating,
        devices: new Map(),
        titles: new Map(),
        channels: new Map(),
      }
      items.set(key, it)
    }
    it.seconds += s
    if (r.e != null && r.e > (it.lastAt ?? 0)) it.lastAt = r.e
    if (r.url) { const u = (it.urls ??= new Map()); u.set(r.url, (u.get(r.url) ?? 0) + s) }
    let bc = byCat.get(key)
    if (!bc) byCat.set(key, (bc = new Map()))
    bc.set(c, (bc.get(c) ?? 0) + s)
    it.devices.set(r.device_id, (it.devices.get(r.device_id) ?? 0) + s)
    // Inside a browser's line, a folded page says which site it was on.
    const t0 = (r.title ?? '').trim()
    const t = line.folded ? (t0 && r.domain ? `${t0} · ${r.domain}` : t0 || r.domain || '') : t0
    if (t) it.titles.set(t, (it.titles.get(t) ?? 0) + s)
    if (t && r.s != null && r.e != null) {
      const sp = (it.spans ??= new Map())
      const l = sp.get(t)
      if (l) l.push([r.s, r.e])
      else sp.set(t, [[r.s, r.e]])
    }
    // What was inside: a social site's pages (from a phone's browser too); a phone app's moments
    // and screens (Builds 36–37); and a phone browser's own time, the pages it couldn't read.
    const when = r.s != null && r.e != null ? { t: [r.s, r.e] as [number, number] } : {}
    const site = line.source === 'web' && (r.source === 'web' || r.source === 'window' || isPhoneBrowser(r.app))
    if (isPhoneBrowser(r.app) && r.source !== 'window' && !site) (it.pages ??= []).push({ title: t0, url: r.url ?? '', ch: r.yt_channel ?? '', seconds: s, site: r.domain ?? '', ...when })
    else if ((site && r.source !== 'window' && socialSite(r.domain)) || (r.source === 'app' && r.url?.startsWith('app:'))) (it.pages ??= []).push({ title: t, url: r.url ?? '', ch: r.yt_channel ?? '', seconds: s, ...when })
    const ch = site ? parseChannel(r.yt_channel) : null
    if (ch) {
      let ct = it.channels.get(ch.key)
      if (!ct) it.channels.set(ch.key, (ct = { ...ch, seconds: 0, categoryId: c, rating }))
      ct.seconds += s
      // Keep the fullest form of the channel (a later row may also know its @handle or id).
      if (ch.raw.length > ct.raw.length) Object.assign(ct, ch, { key: ct.key })
    }
  }
  // An item's category is the one most of its time went to (one categorized channel doesn't take all of youtube.com).
  for (const it of items.values()) {
    const by = byCat.get(it.key)!
    if (by.size > 1) {
      const top = [...by.entries()].sort((a, b) => b[1] - a[1])[0][0]
      it.categoryId = top
      it.rating = ratingOf(top, idx)
    }
  }
  d.items = [...items.values()].sort((a, b) => b.seconds - a.seconds)
  return d
}

/**
 * Where a word was seen (Build 31): every line whose name, site or app has it whole, and inside
 * the others only the titles, addresses and channels that have it, with their time. Most time first.
 */
export function searchItems(items: Item[], query: string): Item[] {
  const q = query.trim().toLowerCase()
  if (!q) return items
  const has = (v: string | null | undefined) => !!v && v.toLowerCase().includes(q)
  const out: Item[] = []
  for (const it of items) {
    if (has(it.label) || has(it.domain) || has(it.app)) { out.push(it); continue }
    const titles = new Map([...it.titles].filter(([t]) => has(t)))
    let s = [...titles.values()].reduce((a, b) => a + b, 0)
    // Addresses and channels add only time their titles didn't already count.
    const pages = (it.pages ?? []).filter((p) => !titles.has(p.title) && (has(p.url) || has(p.ch)))
    s += pages.reduce((a, p) => a + p.seconds, 0)
    if (!it.pages) for (const [u, us] of it.urls ?? []) if (has(u)) s += us
    const channels = new Map([...it.channels].filter(([, c]) => has(c.raw) || has(c.name)))
    if (!s && channels.size) s = [...channels.values()].reduce((a, c) => a + c.seconds, 0)
    if (s > 0) out.push({ ...it, seconds: Math.min(s, it.seconds), titles: titles.size ? titles : it.titles, channels: channels.size ? channels : it.channels, pages: it.pages?.filter((p) => has(p.title) || has(p.url) || has(p.ch)) })
  }
  return out.sort((a, b) => b.seconds - a.seconds)
}

/** Splits rows by day (rows carry `day`). */
export function byDay(rows: UsageRow[]): Map<string, UsageRow[]> {
  const m = new Map<string, UsageRow[]>()
  for (const r of rows) {
    const k = r.day ?? ''
    let l = m.get(k)
    if (!l) m.set(k, (l = []))
    l.push(r)
  }
  return m
}

// Score, stars, levels ------------------------------------------------------------------------

export type Stars = 0 | 1 | 2 | 3 | 4 | 5

export interface DayScore {
  score: number
  stars: Stars
  /** Share of the time (with the half-hour prior) that was rated good, and that was rated bad. */
  goodShare: number
  wastedShare: number
}

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x))

/** A day starts as if it already had half an hour of neutral time, so ten green minutes aren't five stars. */
const PRIOR_S = 30 * 60
/** Bad time counts a quarter more than good time (you lose a bit more than you gain). */
const PUNISH = 1.25

/**
 * The stars come from how green the time was, and nothing else. Every second is worth what it was
 * rated: 10 is +1, 5 is 0, 0 is −1 (bad counts ×1.25). The day's score is 50 plus 50 × the average,
 * so a neutral day sits at 50, an all-great day at 100 and a day of brain rot at 0.
 */
export function scoreDay(d: Pick<DayStats, 'totalS' | 'byRating'>): DayScore {
  let net = 0
  let good = 0
  let bad = 0
  for (let r = 0; r <= 10; r++) {
    const s = d.byRating[r] ?? 0
    if (!s) continue
    const v = (r - NEUTRAL) / NEUTRAL
    net += s * (v < 0 ? v * PUNISH : v)
    if (r > NEUTRAL) good += s
    else if (r < NEUTRAL) bad += s
  }
  const n = d.totalS + PRIOR_S
  const score = Math.round(clamp(50 + 50 * (net / n), 0, 100))
  return { score, stars: starsFor(score), goodShare: good / n, wastedShare: bad / n }
}

export function starsFor(score: number): Stars {
  return score >= 90 ? 5 : score >= 75 ? 4 : score >= 58 ? 3 : score >= 40 ? 2 : score >= 20 ? 1 : 0
}

export interface Level {
  n: number
  name: string
  line: string
}

/** Your Hour's ladder, from the last 7 days' average score. */
export const LEVELS: Level[] = [
  { n: 1, name: 'Addicted', line: 'Screens decide most of your day right now. Every hour you win back counts.' },
  { n: 2, name: 'Obsessed', line: 'Better than before, but your screens are still on your mind most of the time.' },
  { n: 3, name: 'Dependent', line: 'You lean on your screens for lots of little things. Pick one habit to drop.' },
  { n: 4, name: 'Habitual', line: 'Screens are part of every day. You are close to taking charge.' },
  { n: 5, name: 'Achiever', line: 'You are mostly in control. One step from the top.' },
  { n: 6, name: 'Champion', line: 'Your time goes where you want it. Stay watchful, old habits creep back.' },
]

export function levelFor(avgScore: number): Level {
  const i = avgScore >= 80 ? 5 : avgScore >= 65 ? 4 : avgScore >= 50 ? 3 : avgScore >= 35 ? 2 : avgScore >= 20 ? 1 : 0
  return LEVELS[i]
}

export function average(nums: number[]): number {
  return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0
}

export function fmtDuration(seconds: number): string {
  const m = Math.round(seconds / 60)
  if (m < 1) return seconds > 0 ? '<1m' : '0m'
  const h = Math.floor(m / 60)
  const r = m % 60
  return h ? (r ? `${h}h ${r}m` : `${h}h`) : `${r}m`
}

// Browser time on linked computers, for raw events (hour chart, timeline) ---------------------

export interface TimedEvent {
  device_id: string
  source: string
  app: string
  started_at: string
  duration_s: number
}

type Span = [number, number]

/** Removes the sorted, non-overlapping-or-not `holes` from `span`; walks only holes that can touch it. */
function cut(span: Span, holes: Span[], starts: number[]): Span[] {
  // First hole that could overlap: binary search on start, then step back over long holes.
  let lo = 0, hi = starts.length
  while (lo < hi) { const m = (lo + hi) >> 1; if (starts[m] < span[1]) lo = m + 1; else hi = m }
  const out: Span[] = []
  let cur = span[0]
  const touching: Span[] = []
  for (let i = lo - 1; i >= 0; i--) {
    const h = holes[i]
    if (h[1] > span[0]) touching.push(h)
    else if (span[0] - h[0] > 12 * 3600_000) break // nothing lasts 12 h; stop looking back
  }
  touching.sort((x, y) => x[0] - y[0])
  for (const [hs, he] of touching) {
    if (hs > cur) out.push([cur, Math.min(hs, span[1])])
    cur = Math.max(cur, he)
    if (cur >= span[1]) break
  }
  if (cur < span[1]) out.push([cur, span[1]])
  return out.filter(([s, e]) => e - s >= 1000)
}

/**
 * The same split usage_rows makes on the server, on raw events: a linked browser's sites only count
 * while no other window was in front on its computer, and the browser's own window time on that
 * computer drops what the extension already counted as sites. Events may come back in pieces.
 */
export function clipEvents<E extends TimedEvent>(events: E[], devices: Map<string, Device>): E[] {
  const links = [...devices.values()].filter((d) => d.parent_id && d.browser && devices.has(d.parent_id))
  if (links.length === 0) return events
  const spanOf = (e: TimedEvent): Span => {
    const s = Date.parse(e.started_at)
    return [s, s + e.duration_s * 1000]
  }
  const sorted = (l: Span[]) => {
    l.sort((x, y) => x[0] - y[0])
    return { holes: l, starts: l.map((h) => h[0]) }
  }
  // Holes for a linked browser's sites: its PC's windows of anything else.
  const pcOther = new Map<string, { holes: Span[]; starts: number[] }>()
  // Holes for a PC's browser window: that browser's site visits.
  const sites = new Map<string, { holes: Span[]; starts: number[] }>()
  for (const l of links) {
    const b = l.browser!.toLowerCase()
    pcOther.set(l.id, sorted(events.filter((w) => w.device_id === l.parent_id && w.source === 'window' && w.app.toLowerCase() !== b).map(spanOf)))
    const key = `${l.parent_id}|${b}`
    const mine = events.filter((x) => x.device_id === l.id && x.source === 'web').map(spanOf)
    sites.set(key, sorted([...(sites.get(key)?.holes ?? []), ...mine]))
  }
  const out: E[] = []
  for (const e of events) {
    let h: { holes: Span[]; starts: number[] } | undefined
    if (e.source === 'web') h = pcOther.get(e.device_id)
    else if (e.source === 'window') h = sites.get(`${e.device_id}|${e.app.toLowerCase()}`)
    if (!h || h.holes.length === 0) {
      out.push(e)
      continue
    }
    for (const [s, t] of cut(spanOf(e), h.holes, h.starts)) out.push({ ...e, started_at: new Date(s).toISOString(), duration_s: Math.round((t - s) / 1000) })
  }
  return out
}
