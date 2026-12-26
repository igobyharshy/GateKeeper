/**
 * Where the time inside YouTube, Reddit and Twitter went: the feeds and pages (Home, Search…),
 * then each channel / community / account with the videos and posts under it.
 *
 * Built from usage rows (one per page title, with the page address and, on YouTube, the channel).
 * Titles decide first on Reddit and Twitter (a row's address is only one of the addresses seen
 * under that title); YouTube's addresses are reliable, so they decide there.
 */
import { parseChannel } from './stats'

/**
 * instagram and pinterest only from their phone apps (Build 36); browser = a phone's browser by
 * site and page, app = any other phone app by screen (Build 37).
 */
export type SocialSite = 'youtube' | 'reddit' | 'twitter' | 'instagram' | 'pinterest' | 'music' | 'browser' | 'app'

export const SOCIAL_LABEL: Record<SocialSite, { groups: string; group: string; items: string; item: string }> = {
  youtube: { groups: 'Channels', group: 'channel', items: 'videos', item: 'video' },
  reddit: { groups: 'Communities and people', group: 'community', items: 'posts', item: 'post' },
  twitter: { groups: 'Accounts', group: 'account', items: 'posts', item: 'post' },
  instagram: { groups: 'Accounts', group: 'account', items: 'reels and posts', item: 'reel or post' },
  pinterest: { groups: 'People', group: 'person', items: 'pins', item: 'pin' },
  music: { groups: 'Artists', group: 'artist', items: 'songs', item: 'song' },
  browser: { groups: 'Sites', group: 'site', items: 'pages', item: 'page' },
  app: { groups: 'Screens', group: 'screen', items: 'screens', item: 'screen' },
}

/**
 * A phone app whose insides the phone notes (Build 36): its rows carry `url` "app:<part>", `title`
 * (the reel's caption, the video's or post's title) and `yt_channel` (whose it is).
 */
export function appSiteOf(pkg: string | null | undefined, browser = false): SocialSite | null {
  if (browser) return 'browser'
  switch (pkg) {
    case 'org.schabi.newpipe': case 'org.polymorphicshade.tubular': case 'org.schabi.newpipe.debug': return 'youtube'
    case 'com.instagram.android': case 'com.instagram.lite': return 'instagram'
    case 'com.google.android.youtube': case 'app.revanced.android.youtube': case 'app.rvx.android.youtube': case 'com.vanced.android.youtube': return 'youtube'
    case 'com.reddit.frontpage': return 'reddit'
    case 'com.twitter.android': return 'twitter'
    case 'com.pinterest': return 'pinterest'
    // YouTube Music (Build 53): each song is its own row, its artist as whose.
    case 'com.google.android.apps.youtube.music': return 'music'
    default: return pkg ? 'app' : null
  }
}

/** The parts of an app, as the phone names them. */
export const APP_PART: Record<string, string> = {
  reels: 'Reels', shorts: 'Shorts', home: 'Home', explore: 'Explore and search', search: 'Search', post: 'Posts',
  video: 'Videos', stories: 'Stories', profile: 'Profiles', community: 'Communities', communities: 'Communities',
  messages: 'Messages', notifications: 'Notifications', subscriptions: 'Subscriptions', library: 'You',
  answers: 'Answers', playing: 'Songs', grok: 'Grok', pin: 'Pins', channel: 'Channels', other: 'Elsewhere in the app',
}

/** The site behind a domain, if it gets a breakdown. */
export function socialSite(domain: string | null | undefined): SocialSite | null {
  const d = (domain ?? '').toLowerCase().replace(/^www\./, '')
  if (d === 'youtube.com' || d === 'm.youtube.com' || d === 'music.youtube.com') return 'youtube'
  if (d === 'reddit.com' || d === 'old.reddit.com' || d === 'sh.reddit.com' || d === 'new.reddit.com') return 'reddit'
  if (d === 'x.com' || d === 'twitter.com' || d === 'mobile.x.com' || d === 'mobile.twitter.com') return 'twitter'
  return null
}

/** One page title's time, as recorded. */
export interface PageTime {
  title: string
  url: string
  /** YouTube channel as recorded ("Name\n@handle\nUC…"), or ''. */
  ch: string
  seconds: number
  /** When it happened ([start, end] in ms), if known. */
  t?: [number, number]
  /** A phone browser's page: its site ('' when the page couldn't be read). Build 37. */
  site?: string
}

export interface BNode {
  key: string
  label: string
  /** Second line: @handle, "Short", a search… */
  sub?: string
  seconds: number
  children: BNode[]
  /** Where it opens. */
  href?: string
  /** When it happened, to show it on the timeline. */
  spans?: [number, number][]
}

export interface Breakdown {
  site: SocialSite
  /** Home, Search, Subscriptions, Popular… */
  pages: BNode[]
  /** Channels / communities / accounts, each with its videos or posts. */
  groups: BNode[]
  /** Time on videos whose channel wasn't recorded (YouTube, older extension builds). */
  unknown: BNode | null
  total: number
}

/** A YouTube video's channel, looked up afterwards (for time recorded without one). */
export interface ChannelGuess { name: string; handle: string }

export function youTubeVideoId(url: string): string | null {
  try {
    const u = new URL(url)
    if (u.pathname === '/watch') return u.searchParams.get('v')
    return u.pathname.match(/^\/(?:shorts|live|embed)\/([\w-]{6,})/)?.[1] ?? null
  } catch {
    return null
  }
}

const parse = (url: string): URL | null => {
  try { return new URL(url) } catch { return null }
}

/** Collects time per key, keeps the first label, and children inside. */
class Bag {
  map = new Map<string, BNode>()
  add(key: string, label: string, seconds: number, extra: Partial<BNode> = {}): BNode {
    let n = this.map.get(key)
    if (!n) this.map.set(key, (n = { key, label, seconds: 0, children: [], ...extra }))
    n.seconds += seconds
    if (extra.sub && !n.sub) n.sub = extra.sub
    if (extra.href && !n.href) n.href = extra.href
    return n
  }
  list(): BNode[] {
    const out = [...this.map.values()]
    for (const n of out) n.children.sort((a, b) => b.seconds - a.seconds)
    return out.sort((a, b) => b.seconds - a.seconds)
  }
}

/** Time per label seen for each child, so a video or post is named by what it showed longest. */
const labelTime = new WeakMap<BNode, Map<string, number>>()

function addChild(parent: BNode, key: string, label: string, seconds: number, extra: Partial<BNode> = {}): BNode {
  let c = parent.children.find((x) => x.key === key)
  if (!c) parent.children.push((c = { key, label, seconds: 0, children: [], ...extra }))
  c.seconds += seconds
  // A page's first second can still show the previous page's title (the address changes first).
  let m = labelTime.get(c)
  if (!m) labelTime.set(c, (m = new Map()))
  m.set(label, (m.get(label) ?? 0) + seconds)
  if (label !== c.label && m.get(label)! > (m.get(c.label) ?? 0)) c.label = label
  return c
}

/** Remembers when a row happened on the node (and returns it), so hovering it can show the moment. */
function note<N extends BNode>(n: N, r: { t?: [number, number] }): N {
  if (r.t) (n.spans ??= []).push(r.t)
  return n
}

// YouTube ----------------------------------------------------------------------------------------

const ytTitle = (t: string) => t.replace(/^\(\d+\+?\)\s*/, '').replace(/\s+-\s+YouTube$/, '').trim()

/**
 * Each YouTube video's own title: the one it showed for the most seconds. YouTube changes the
 * address a moment before the title, so a video's first second can carry the previous video's
 * title (or just "YouTube" while it loads); that must never name the video.
 */
export function videoTitles(rows: { title?: string | null; url?: string | null; seconds: number }[]): Map<string, string> {
  const secs = new Map<string, Map<string, number>>()
  for (const r of rows) {
    const id = r.url ? youTubeVideoId(r.url) : null
    const t = (r.title ?? '').trim()
    if (!id || !ytTitle(t) || /^youtube$/i.test(ytTitle(t))) continue
    let m = secs.get(id)
    if (!m) secs.set(id, (m = new Map()))
    m.set(t, (m.get(t) ?? 0) + (Number(r.seconds) || 0))
  }
  const out = new Map<string, string>()
  for (const [id, m] of secs) out.set(id, [...m.entries()].sort((a, b) => b[1] - a[1])[0][0])
  return out
}

const YT_FEEDS: Record<string, string> = {
  '/feed/subscriptions': 'Subscriptions', '/feed/history': 'History', '/feed/you': 'You', '/feed/library': 'You',
  '/feed/playlists': 'Playlists', '/feed/trending': 'Trending', '/feed/explore': 'Explore', '/feed/storefront': 'Explore',
  '/feed/channels': 'Your channels', '/playlist': 'Playlists', '/results': 'Search',
}

function youtube(rows: PageTime[], guess: (videoId: string) => ChannelGuess | undefined): Breakdown {
  const pages = new Bag()
  const groups = new Bag()
  let unknown: BNode | null = null
  // A channel seen once with its @handle and once by name only is one channel.
  const byName = new Map<string, string>()
  const titles = videoTitles(rows)
  for (const r of rows) {
    const c = parseChannel(r.ch)
    if (c?.handle && c.name) byName.set(c.name.toLowerCase(), c.handle.toLowerCase())
  }
  const channelNode = (name: string, handle: string, id: string) => {
    const key = (handle || id || byName.get(name.toLowerCase()) || name).toLowerCase()
    const href = handle ? `https://www.youtube.com/${handle}` : id ? `https://www.youtube.com/channel/${id}` : undefined
    const n = groups.add(key, name || handle || id, 0, { sub: handle && handle !== name ? handle : undefined, href })
    if ((!n.label || n.label.startsWith('@')) && name) n.label = name
    return n
  }
  for (const r of rows) {
    const u = parse(r.url)
    const path = (u?.pathname ?? '/').replace(/\/+$/, '') || '/'
    const vid = youTubeVideoId(r.url)
    if (vid) {
      const short = path.startsWith('/shorts/')
      const c = parseChannel(r.ch)
      const g = c ? null : guess(vid)
      const label = ytTitle(titles.get(vid) ?? '') || (short ? 'A Short' : 'A video')
      const extra = { sub: short ? 'Short' : undefined, href: `https://www.youtube.com/${short ? `shorts/${vid}` : `watch?v=${vid}`}` }
      if (c || g) {
        const n = channelNode(c?.name ?? g!.name, c?.handle ?? g!.handle, c?.id ?? '')
        n.seconds += r.seconds
        note(n, r)
        note(addChild(n, vid, label, r.seconds, extra), r)
      } else {
        unknown ??= { key: '?', label: 'Channel not recorded', seconds: 0, children: [] }
        unknown.seconds += r.seconds
        note(unknown, r)
        note(addChild(unknown, vid, label, r.seconds, extra), r)
      }
      continue
    }
    const handle = path.match(/^\/(@[^/]+)/)?.[1] ?? ''
    const id = path.match(/^\/channel\/(UC[\w-]{20,})/)?.[1] ?? ''
    if (handle || id || /^\/(c|user)\//.test(path)) {
      const c = parseChannel(r.ch)
      const n = channelNode(c?.name || ytTitle(r.title), handle ? decodeURIComponent(handle) : c?.handle ?? '', id || c?.id || '')
      n.seconds += r.seconds
      note(n, r)
      note(addChild(n, 'page', 'Channel page', r.seconds), r)
      continue
    }
    if (path === '/') { note(pages.add('home', 'Home', r.seconds, { href: 'https://www.youtube.com/' }), r); continue }
    const feed = YT_FEEDS[path] ?? (path.startsWith('/feed/') ? path.slice(6).replace(/^\w/, (x) => x.toUpperCase()) : null)
    if (feed === 'Search') {
      const q = u?.searchParams.get('search_query') ?? ytTitle(r.title)
      const n = note(pages.add('search', 'Search', r.seconds), r)
      if (q) note(addChild(n, q.toLowerCase(), q, r.seconds), r)
      continue
    }
    note(pages.add(feed ?? path, feed ?? (ytTitle(r.title) || path), r.seconds), r)
  }
  return finish('youtube', pages, groups, unknown)
}

// Reddit -----------------------------------------------------------------------------------------

const RD_PAGES: [RegExp, string, string][] = [
  [/^\/(best|hot|new|top|rising)?$/, 'home', 'Home'],
  [/^\/r\/popular(\/|$)/i, 'popular', 'Popular'],
  [/^\/r\/all(\/|$)/i, 'all', 'All'],
  [/^\/news(\/|$)/, 'news', 'News'],
  [/^\/explore(\/|$)/, 'explore', 'Explore'],
  [/^\/answers(\/|$)/, 'answers', 'Answers'],
  [/^\/search(\/|$)/, 'search', 'Search'],
  [/^\/media$/, 'media', 'Pictures and videos opened full size'],
  [/^\/(notifications|message|chat|inbox)(\/|$)/, 'inbox', 'Messages and notifications'],
  [/^\/(settings|prefs|premium|coins)(\/|$)/, 'settings', 'Settings'],
]

function reddit(rows: PageTime[]): Breakdown {
  const pages = new Bag()
  const groups = new Bag()
  const community = (name: string) => {
    const n = groups.add(`r/${name.toLowerCase()}`, `r/${name}`, 0, { href: `https://www.reddit.com/r/${name}/` })
    return n
  }
  for (const r of rows) {
    const u = parse(r.url)
    const path = (u?.pathname ?? '/').replace(/\/+$/, '') || '/'
    const title = r.title.trim()
    // "Post title : r/Community" names the post, even when the address was the feed it opened over.
    const tm = title.match(/^(.*\S)\s+:\s+r\/([\w]+)$/)
    const pm = path.match(/^\/r\/([\w]+)\/comments\/(\w+)/i)
    if (tm || pm) {
      const name = pm?.[1] ?? tm![2]
      const n = community(name)
      n.seconds += r.seconds
      note(n, r)
      const postId = pm && (!tm || tm[2].toLowerCase() === pm[1].toLowerCase()) ? pm[2] : (tm?.[1] ?? title).toLowerCase()
      note(addChild(n, postId, tm?.[1] ?? title, r.seconds, pm ? { href: `https://www.reddit.com${u!.pathname}` } : {}), r)
      continue
    }
    const user = path.match(/^\/(?:user|u)\/([\w-]+)/i)?.[1]
    if (user) {
      const n = note(groups.add(`u/${user.toLowerCase()}`, `u/${user}`, r.seconds, { href: `https://www.reddit.com/user/${user}/` }), r)
      note(addChild(n, 'page', 'Profile', r.seconds), r)
      continue
    }
    const page = RD_PAGES.find(([re]) => re.test(path))
    if (page && !(page[1] === 'home' && /^r\//i.test(title))) {
      const n = note(pages.add(page[1], page[2], r.seconds, page[1] === 'home' ? { href: 'https://www.reddit.com/' } : {}), r)
      if (page[1] === 'search') {
        const q = u?.searchParams.get('q')
        if (q) note(addChild(n, q.toLowerCase(), q, r.seconds), r)
      }
      continue
    }
    const sub = path.match(/^\/r\/([\w]+)/i)?.[1] ?? title.match(/^r\/([\w]+)$/i)?.[1]
    if (sub) {
      const n = community(sub)
      n.seconds += r.seconds
      note(n, r)
      note(addChild(n, 'page', 'Community page', r.seconds), r)
      continue
    }
    note(pages.add(path, title || path, r.seconds), r)
  }
  return finish('reddit', pages, groups, null)
}

// Twitter ----------------------------------------------------------------------------------------

const TW_PAGES: [RegExp, string, string][] = [
  [/^home$/i, 'home', 'Home'],
  [/^(explore|search)$/i, 'explore', 'Explore and search'],
  [/^notifications$/i, 'notifications', 'Notifications'],
  [/^(messages|chat)$/i, 'messages', 'Messages'],
  [/^bookmarks$/i, 'bookmarks', 'Bookmarks'],
  [/^grok$/i, 'grok', 'Grok'],
  [/^lists?$/i, 'lists', 'Lists'],
  [/^communities$/i, 'communities', 'Communities'],
]
const TW_PATHS: [RegExp, string][] = [
  [/^\/home$/, 'home'], [/^\/(explore|search)(\/|$)/, 'explore'], [/^\/notifications(\/|$)/, 'notifications'],
  [/^\/(messages|i\/chat)(\/|$)/, 'messages'], [/^\/i\/bookmarks/, 'bookmarks'], [/^\/i\/grok/, 'grok'],
]
const RESERVED = /^(home|explore|search|notifications|messages|i|settings|compose|login|logout|signup|tos|privacy|hashtag)$/i

function twitter(rows: PageTime[]): Breakdown {
  const pages = new Bag()
  const groups = new Bag()
  const names = new Map<string, string>() // handle -> display name
  const account = (handle: string, name?: string) => {
    if (name) names.set(handle.toLowerCase(), name)
    return groups.add(handle.toLowerCase(), name || `@${handle}`, 0, { sub: `@${handle}`, href: `https://x.com/${handle}` })
  }
  for (const r of rows) {
    const u = parse(r.url)
    const path = (u?.pathname ?? '/').replace(/\/+$/, '') || '/'
    // Titles end in " / X" (or " / Twitter") and may start with "(3) " for unread notifications.
    const title = r.title.replace(/^\(\d+\+?\)\s*/, '').replace(/\s+\/\s+(X|Twitter)$/, '').trim()
    const pageByTitle = TW_PAGES.find(([re]) => re.test(title))
    if (pageByTitle) {
      note(pages.add(pageByTitle[1], pageByTitle[2], r.seconds, pageByTitle[1] === 'home' ? { href: 'https://x.com/home' } : {}), r)
      continue
    }
    const post = title.match(/^(.+?) on (?:X|Twitter): ["“]([\s\S]*)["”]$/)
    const pm = path.match(/^\/([\w]{1,15})\/status\/(\d+)/)
    if (post || pm) {
      const handle = pm && !RESERVED.test(pm[1]) ? pm[1] : null
      const text = (post?.[2] ?? title).replace(/\s*https:\/\/t\.co\/\w+/g, '').trim() || 'A post with a picture or video'
      const n = handle ? account(handle, post?.[1]) : groups.add(`name:${(post?.[1] ?? '?').toLowerCase()}`, post?.[1] ?? 'Someone', 0)
      n.seconds += r.seconds
      note(n, r)
      note(addChild(n, pm?.[2] ?? text.toLowerCase(), text, r.seconds, pm ? { href: `https://x.com/${pm[1]}/status/${pm[2]}` } : {}), r)
      continue
    }
    const prof = title.match(/^(.+?) \(@([\w]{1,15})\)$/)
    const handle = prof?.[2] ?? (path.match(/^\/([\w]{1,15})(\/(with_replies|media|likes|highlights|articles))?$/)?.[1] ?? '')
    if (handle && !RESERVED.test(handle)) {
      const n = account(handle, prof?.[1])
      n.seconds += r.seconds
      note(n, r)
      note(addChild(n, 'page', 'Profile', r.seconds), r)
      continue
    }
    const byPath = TW_PATHS.find(([re]) => re.test(path))
    const p = byPath ? TW_PAGES.find((x) => x[1] === byPath[1])! : null
    note(pages.add(p?.[1] ?? path, p?.[2] ?? (title || path), r.seconds), r)
  }
  // A name seen anywhere fills accounts first met only by their @handle.
  for (const n of groups.map.values()) {
    const name = names.get(n.key)
    if (name && n.label.startsWith('@')) n.label = name
  }
  return finish('twitter', pages, groups, null)
}

// Inside a phone app (Build 36) ---------------------------------------------------------------------

/**
 * A phone app's time by part (Reels, Home, Shorts…; each part lists whose reels or posts were in
 * it), and by account / channel / community with each reel, video or post. Each piece of a session
 * is one reel or post, so a part's count is how many were seen.
 */
function appBreakdown(site: SocialSite, rows: PageTime[]): Breakdown {
  const pages = new Bag()
  const groups = new Bag()
  const seen = new Map<string, Set<string>>()
  const item = SOCIAL_LABEL[site]
  for (const r of rows) {
    const part = r.url.startsWith('app:') ? r.url.slice(4) || 'other' : 'other'
    // Any app's screens (Build 37): one line per screen, by its title.
    if (part === 'screen' || (part === 'other' && r.title.trim() && !r.ch)) {
      const t = r.title.trim()
      note(pages.add(t ? `screen|${t.toLowerCase()}` : 'other', t || APP_PART.other, r.seconds), r)
      continue
    }
    const partLabel = APP_PART[part] ?? part.replace(/^\w/, (x) => x.toUpperCase())
    const sec = note(pages.add(part, partLabel, r.seconds), r)
    const who = whoOf(site, r.ch)
    const title = r.title.trim()
    if (who || title) {
      let s = seen.get(part)
      if (!s) seen.set(part, (s = new Set()))
      s.add(`${who?.key ?? ''}|${title.toLowerCase()}`)
    }
    if (who) {
      note(addChild(sec, who.key, who.label, r.seconds, { sub: who.sub }), r)
      const g = note(groups.add(who.key, who.label, r.seconds, { sub: who.sub, href: who.href }), r)
      note(addChild(g, `${part}|${title.toLowerCase() || '?'}`, title || `${partLabel}, untitled`, r.seconds, { sub: partLabel }), r)
    } else if (title) note(addChild(sec, title.toLowerCase(), title, r.seconds), r)
  }
  for (const [part, s] of seen) {
    const n = pages.map.get(part)
    if (n && s.size > 1) n.sub = `${s.size} ${part === 'reels' ? 'reels' : part === 'shorts' ? 'Shorts' : part === 'stories' ? 'stories' : item.items}`
  }
  return finish(site, pages, groups, null)
}

/**
 * A phone browser (Build 37): its time by site, each with its pages (a YouTube page says its
 * channel), and the time no page could be read, so it adds up to the browser's whole time.
 */
function browserBreakdown(rows: PageTime[]): Breakdown {
  const sites = new Bag()
  for (const r of rows) {
    const site = (r.site ?? '').replace(/^www\./, '')
    const title = r.title.trim()
    if (!site && !title) { note(sites.add('', 'Page not read', r.seconds, { sub: "Gatekeeper couldn't read the page" }), r); continue }
    const g = note(sites.add(site || '?', site || 'Unknown site', r.seconds, site ? { href: `https://${site}` } : {}), r)
    const ch = parseChannel(r.ch)
    let path = ''
    try { path = r.url ? new URL(r.url).pathname : '' } catch { /* not an address */ }
    const label = title.replace(/\s+-\s+YouTube$/, '') || (path && path !== '/' ? decodeURIComponent(path) : site ? 'Home page' : 'A page')
    note(addChild(g, `${label.toLowerCase()}|${ch?.key ?? ''}`, label, r.seconds, ch ? { sub: ch.name } : {}), r)
  }
  return finish('browser', new Bag(), sites, null)
}

function whoOf(site: SocialSite, raw: string): { key: string; label: string; sub?: string; href?: string } | null {
  const v = raw.trim()
  if (!v) return null
  if (site === 'youtube') {
    const c = parseChannel(v)
    if (!c) return null
    return { key: c.key, label: c.name, sub: c.handle && c.handle !== c.name ? c.handle : undefined, href: c.handle ? `https://www.youtube.com/${c.handle}` : undefined }
  }
  if (site === 'reddit') return { key: v.toLowerCase(), label: v, href: `https://www.reddit.com/${v.replace(/^u\//, 'user/')}/` }
  if (site === 'twitter') {
    const h = v.replace(/^@/, '')
    return { key: h.toLowerCase(), label: `@${h}`, href: `https://x.com/${h}` }
  }
  if (site === 'instagram') return { key: v.toLowerCase(), label: v, href: `https://www.instagram.com/${encodeURIComponent(v)}/` }
  return { key: v.toLowerCase(), label: v }
}

function finish(site: SocialSite, pages: Bag, groups: Bag, unknown: BNode | null): Breakdown {
  const p = pages.list()
  const g = groups.list()
  unknown?.children.sort((a, b) => b.seconds - a.seconds)
  const total = [...p, ...g].reduce((a, n) => a + n.seconds, 0) + (unknown?.seconds ?? 0)
  return { site, pages: p, groups: g, unknown, total }
}

export function siteBreakdown(site: SocialSite, rows: PageTime[], guess: (videoId: string) => ChannelGuess | undefined = () => undefined): Breakdown {
  if (site === 'browser') return browserBreakdown(rows)
  if (site === 'app' || rows.some((r) => r.url.startsWith('app:'))) return appBreakdown(site, rows)
  if (site === 'youtube') return youtube(rows, guess)
  if (site === 'reddit') return reddit(rows)
  return twitter(rows)
}
