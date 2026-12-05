/**
 * Where the time inside YouTube, Reddit and Twitter went: the feeds and pages (Home, Search…),
 * then each channel / community / account with the videos and posts under it.
 *
 * Built from usage rows (one per page title, with the page address and, on YouTube, the channel).
 * Titles decide first on Reddit and Twitter (a row's address is only one of the addresses seen
 * under that title); YouTube's addresses are reliable, so they decide there.
 */
import { parseChannel } from './stats'

export type SocialSite = 'youtube' | 'reddit' | 'twitter'

export const SOCIAL_LABEL: Record<SocialSite, { groups: string; group: string; items: string; item: string }> = {
  youtube: { groups: 'Channels', group: 'channel', items: 'videos', item: 'video' },
  reddit: { groups: 'Communities and people', group: 'community', items: 'posts', item: 'post' },
  twitter: { groups: 'Accounts', group: 'account', items: 'posts', item: 'post' },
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

function addChild(parent: BNode, key: string, label: string, seconds: number, extra: Partial<BNode> = {}) {
  let c = parent.children.find((x) => x.key === key)
  if (!c) parent.children.push((c = { key, label, seconds: 0, children: [], ...extra }))
  c.seconds += seconds
}

// YouTube ----------------------------------------------------------------------------------------

const ytTitle = (t: string) => t.replace(/^\(\d+\+?\)\s*/, '').replace(/\s+-\s+YouTube$/, '').trim()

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
      const label = ytTitle(r.title) || (short ? 'A Short' : 'A video')
      const extra = { sub: short ? 'Short' : undefined, href: `https://www.youtube.com/${short ? `shorts/${vid}` : `watch?v=${vid}`}` }
      if (c || g) {
        const n = channelNode(c?.name ?? g!.name, c?.handle ?? g!.handle, c?.id ?? '')
        n.seconds += r.seconds
        addChild(n, vid, label, r.seconds, extra)
      } else {
        unknown ??= { key: '?', label: 'Channel not recorded', seconds: 0, children: [] }
        unknown.seconds += r.seconds
        addChild(unknown, vid, label, r.seconds, extra)
      }
      continue
    }
    const handle = path.match(/^\/(@[^/]+)/)?.[1] ?? ''
    const id = path.match(/^\/channel\/(UC[\w-]{20,})/)?.[1] ?? ''
    if (handle || id || /^\/(c|user)\//.test(path)) {
      const c = parseChannel(r.ch)
      const n = channelNode(c?.name || ytTitle(r.title), handle ? decodeURIComponent(handle) : c?.handle ?? '', id || c?.id || '')
      n.seconds += r.seconds
      addChild(n, 'page', 'Channel page', r.seconds)
      continue
    }
    if (path === '/') { pages.add('home', 'Home', r.seconds, { href: 'https://www.youtube.com/' }); continue }
    const feed = YT_FEEDS[path] ?? (path.startsWith('/feed/') ? path.slice(6).replace(/^\w/, (x) => x.toUpperCase()) : null)
    if (feed === 'Search') {
      const q = u?.searchParams.get('search_query') ?? ytTitle(r.title)
      const n = pages.add('search', 'Search', r.seconds)
      if (q) addChild(n, q.toLowerCase(), q, r.seconds)
      continue
    }
    pages.add(feed ?? path, feed ?? (ytTitle(r.title) || path), r.seconds)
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
      const postId = pm && (!tm || tm[2].toLowerCase() === pm[1].toLowerCase()) ? pm[2] : (tm?.[1] ?? title).toLowerCase()
      addChild(n, postId, tm?.[1] ?? title, r.seconds, pm ? { href: `https://www.reddit.com${u!.pathname}` } : {})
      continue
    }
    const user = path.match(/^\/(?:user|u)\/([\w-]+)/i)?.[1]
    if (user) {
      const n = groups.add(`u/${user.toLowerCase()}`, `u/${user}`, r.seconds, { href: `https://www.reddit.com/user/${user}/` })
      addChild(n, 'page', 'Profile', r.seconds)
      continue
    }
    const page = RD_PAGES.find(([re]) => re.test(path))
    if (page && !(page[1] === 'home' && /^r\//i.test(title))) {
      const n = pages.add(page[1], page[2], r.seconds, page[1] === 'home' ? { href: 'https://www.reddit.com/' } : {})
      if (page[1] === 'search') {
        const q = u?.searchParams.get('q')
        if (q) addChild(n, q.toLowerCase(), q, r.seconds)
      }
      continue
    }
    const sub = path.match(/^\/r\/([\w]+)/i)?.[1] ?? title.match(/^r\/([\w]+)$/i)?.[1]
    if (sub) {
      const n = community(sub)
      n.seconds += r.seconds
      addChild(n, 'page', 'Community page', r.seconds)
      continue
    }
    pages.add(path, title || path, r.seconds)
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
      pages.add(pageByTitle[1], pageByTitle[2], r.seconds, pageByTitle[1] === 'home' ? { href: 'https://x.com/home' } : {})
      continue
    }
    const post = title.match(/^(.+?) on (?:X|Twitter): ["“]([\s\S]*)["”]$/)
    const pm = path.match(/^\/([\w]{1,15})\/status\/(\d+)/)
    if (post || pm) {
      const handle = pm && !RESERVED.test(pm[1]) ? pm[1] : null
      const text = (post?.[2] ?? title).replace(/\s*https:\/\/t\.co\/\w+/g, '').trim() || 'A post with a picture or video'
      const n = handle ? account(handle, post?.[1]) : groups.add(`name:${(post?.[1] ?? '?').toLowerCase()}`, post?.[1] ?? 'Someone', 0)
      n.seconds += r.seconds
      addChild(n, pm?.[2] ?? text.toLowerCase(), text, r.seconds, pm ? { href: `https://x.com/${pm[1]}/status/${pm[2]}` } : {})
      continue
    }
    const prof = title.match(/^(.+?) \(@([\w]{1,15})\)$/)
    const handle = prof?.[2] ?? (path.match(/^\/([\w]{1,15})(\/(with_replies|media|likes|highlights|articles))?$/)?.[1] ?? '')
    if (handle && !RESERVED.test(handle)) {
      const n = account(handle, prof?.[1])
      n.seconds += r.seconds
      addChild(n, 'page', 'Profile', r.seconds)
      continue
    }
    const byPath = TW_PATHS.find(([re]) => re.test(path))
    const p = byPath ? TW_PAGES.find((x) => x[1] === byPath[1])! : null
    pages.add(p?.[1] ?? path, p?.[2] ?? (title || path), r.seconds)
  }
  // A name seen anywhere fills accounts first met only by their @handle.
  for (const n of groups.map.values()) {
    const name = names.get(n.key)
    if (name && n.label.startsWith('@')) n.label = name
  }
  return finish('twitter', pages, groups, null)
}

function finish(site: SocialSite, pages: Bag, groups: Bag, unknown: BNode | null): Breakdown {
  const p = pages.list()
  const g = groups.list()
  unknown?.children.sort((a, b) => b.seconds - a.seconds)
  const total = [...p, ...g].reduce((a, n) => a + n.seconds, 0) + (unknown?.seconds ?? 0)
  return { site, pages: p, groups: g, unknown, total }
}

export function siteBreakdown(site: SocialSite, rows: PageTime[], guess: (videoId: string) => ChannelGuess | undefined = () => undefined): Breakdown {
  if (site === 'youtube') return youtube(rows, guess)
  if (site === 'reddit') return reddit(rows)
  return twitter(rows)
}
