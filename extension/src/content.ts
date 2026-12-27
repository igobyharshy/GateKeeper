/**
 * Reads what a page is about so block sets can match on it: title, headings, description,
 * what you searched for, and on YouTube the channel and video category (from the page itself,
 * no API key). Sends it to the background whenever it changes.
 */
import { WEB_APP_URL } from '../../shared/sbrest'
import { initYouTube, videoMeta } from './youtube'
import { initReddit, redditPage } from './reddit'
import { initFlowChip } from './flowChip'
import { startCounting } from './feedCount'

declare const chrome: any

// On the Gatekeeper dashboard: when block sets change there, refresh them here right away.
if (location.origin === new URL(WEB_APP_URL).origin || location.hostname === '127.0.0.1' || location.hostname === 'localhost') {
  window.addEventListener('message', (e) => {
    if (e.source === window && e.data?.type === 'gatekeeper:block-sets-changed') chrome.runtime.sendMessage({ t: 'sync' }).catch(() => {})
    // The dashboard asks whether this browser has Gatekeeper (its health card): say so.
    if (e.source === window && e.data?.type === 'gatekeeper:extension-ping') here()
  })
  here()
}

/** "This browser has Gatekeeper", and which computer it is on, so the dashboard can show that computer's Strict Mode first. */
function here() {
  chrome.runtime.sendMessage({ t: 'whoami' }).then(
    (r: { machine?: string | null } | null) => window.postMessage({ type: 'gatekeeper:extension-here', machine: r?.machine ?? null }, location.origin),
    () => window.postMessage({ type: 'gatekeeper:extension-here' }, location.origin))
}

// Firefox for Android: say when this page leaves the screen (another app, screen off, another tab)
// and comes back, since the browser itself doesn't tell the extension. Only the top page reports.
if (/Android/.test(navigator.userAgent) && window === window.top) {
  const vis = () => chrome.runtime.sendMessage({ t: 'vis', hidden: document.visibilityState === 'hidden' }).catch(() => {})
  document.addEventListener('visibilitychange', vis)
  window.addEventListener('pageshow', vis)
  if (document.visibilityState === 'hidden') vis()
}

// The flow timer on sites with a daily allowance (not on the dashboard itself, nor on Android, which has its own).
if (location.origin !== new URL(WEB_APP_URL).origin && !/Android/.test(navigator.userAgent)) initFlowChip()

const isYouTube = /(^|\.)youtube\.com$/.test(location.hostname)
// Hide blocked channels' videos everywhere on YouTube, and put a ✕ beside every channel name.
if (isYouTube && location.hostname !== 'music.youtube.com') initYouTube()
// New Reddit (not old.reddit.com): hide blocked communities and users everywhere, ✕ to block.
const isReddit = /^(www\.|sh\.)?reddit\.com$/.test(location.hostname)
if (isReddit) initReddit()
// Reels and posts seen (Build 53): counted on the sites that have them, for the float timer, limits and the dashboard.
if (/(^|\.)(youtube|reddit|instagram|x|twitter|threads|facebook)\.com$|(^|\.)threads\.net$/.test(location.hostname) && location.hostname !== 'music.youtube.com') startCounting()
// Block adult content: while it's on, the page's own signals go with the page info (see shared/adult.ts).
let adultOn = false
chrome.storage.local.get('distractions').then((r: any) => {
  adultOn = r?.distractions?.adult?.on === true
  if (adultOn) schedule(0)
}).catch(() => {})
chrome.storage.onChanged.addListener((c: any, area: string) => {
  if (area !== 'local' || !c.distractions) return
  const was = adultOn
  adultOn = c.distractions.newValue?.adult?.on === true
  if (adultOn && !was) {
    lastSent = ''
    schedule(0)
  }
})

/** The page calls itself adult: the RTA label or a rating of adult / mature. */
function adultLabel(): boolean {
  for (const m of document.querySelectorAll('meta[name="rating" i], meta[name="RATING"], meta[http-equiv="pics-label" i]')) {
    if (/RTA-5042-1996-1400-1577-RTA|^\s*(adult|mature|restricted)\s*$/i.test(m.getAttribute('content') ?? '')) return true
  }
  return false
}

/** Reddit: the post you're reading is marked NSFW. */
function redditNsfw(): boolean {
  const post = document.querySelector('shreddit-post[view-context="CommentsPage"]')
  return !!post && (post.hasAttribute('nsfw') || !!post.querySelector('shreddit-content-tags[nsfw], shreddit-blurred-container[reason="nsfw"]'))
}

/** What a reader sees: the start of the visible text. */
function visibleText(): string {
  return (document.body?.innerText ?? '').slice(0, 20000)
}

let needYtCategory = false
let lastSent = ''
const categoryCache = new Map<string, string>()

const text = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim()
const meta = (sel: string) => document.querySelector<HTMLMetaElement>(sel)?.content?.trim() ?? ''

function searchTerms(): string[] {
  const out: string[] = []
  try {
    const p = new URL(location.href).searchParams
    for (const k of ['q', 'query', 'search', 'search_query', 'k', 'p', 'term']) {
      const v = p.get(k)
      if (v) out.push(v)
    }
  } catch {}
  document.querySelectorAll<HTMLInputElement>('input[type=search], input[name=q], input[name=search_query], [role=searchbox], [role=combobox] input').forEach((i) => {
    if (i.value) out.push(i.value)
  })
  return out
}

function pageText(): string {
  const parts = [
    document.title,
    meta('meta[property="og:title"]'),
    meta('meta[name="description"]') || meta('meta[property="og:description"]'),
    meta('meta[name="keywords"]'),
    ...Array.from(document.querySelectorAll('h1')).slice(0, 3).map(text),
    ...Array.from(document.querySelectorAll('h2')).slice(0, 4).map(text),
    ...searchTerms(),
  ]
  return [...new Set(parts.filter(Boolean))].join(' · ').slice(0, 3000)
}

function videoId(): string | null {
  try {
    const u = new URL(location.href)
    if (u.pathname === '/watch') return u.searchParams.get('v')
    const m = u.pathname.match(/^\/shorts\/([\w-]+)/)
    return m ? m[1] : null
  } catch {
    return null
  }
}

/** The channel of the video or channel page in front: its name, @handle and UC… id where the page shows them. */
function ytChannelParts(): { name: string; handle: string; id: string } {
  const path = location.pathname
  let name = ''
  let handle = path.match(/^\/(@[\w.-]+)/)?.[1] ?? ''
  let id = path.match(/^\/channel\/(UC[\w-]{20,})/)?.[1] ?? ''
  // Mobile YouTube (m.youtube.com, on phones): the owner row under the video is ytm-slim-owner-renderer.
  const mobileOwner = document.querySelector('ytm-slim-owner-renderer a[href^="/@"], ytm-slim-owner-renderer a[href^="/channel/"]')
  const owner =
    document.querySelector('ytd-watch-metadata ytd-channel-name a') ??
    document.querySelector('#owner ytd-channel-name a') ??
    document.querySelector('ytd-reel-video-renderer[is-active] .ytReelChannelBarViewModelChannelName a, ytd-reel-video-renderer[is-active] ytd-channel-name a') ??
    mobileOwner
  const onChannelPage = !!handle || !!id || path.startsWith('/c/') || path.startsWith('/user/')
  if (onChannelPage) {
    name = text(document.querySelector('yt-dynamic-text-view-model h1, #channel-name #text, ytd-channel-name #text, ytm-c4-tabbed-header-renderer h1, .c4-tabbed-header-title'))
  } else if (owner) {
    name = owner === mobileOwner
      ? text(owner.querySelector('.slim-owner-channel-name, [class*="ChannelName"], h3')) || text(owner)
      : text(owner)
    const href = (owner as HTMLAnchorElement).getAttribute('href') ?? ''
    handle = href.match(/\/(@[\w.-]+)/)?.[1] ?? ''
    id = href.match(/\/channel\/(UC[\w-]{20,})/)?.[1] ?? ''
  }
  // The first page load also carries the channel in microdata; later navigations don't reload it.
  if (!onChannelPage && document.querySelector('meta[itemprop="identifier"]')?.getAttribute('content') === videoId()) {
    if (!name) name = document.querySelector('span[itemprop="author"] link[itemprop="name"]')?.getAttribute('content') ?? ''
    if (!id) id = meta('meta[itemprop="channelId"]')
  }
  if (onChannelPage && !id) {
    id = document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href.match(/\/channel\/(UC[\w-]{20,})/)?.[1] ?? ''
  }
  return { name, handle, id }
}

/** Every name the channel goes by, one per line, so "is @handle" and "is Name" both match. */
function ytChannel(c = ytChannelParts()): string {
  return [...new Set([c.name, c.handle, c.id].filter(Boolean))].join('\n')
}

/**
 * The channel, and when the page doesn't show it (mobile YouTube lays the page out differently and
 * fills it in late), the video's own details from YouTube: the same answer on a phone as on a PC.
 */
async function ytChannelFull(): Promise<{ name: string; handle: string; id: string }> {
  const c = ytChannelParts()
  const id = videoId()
  if (c.name || c.handle || c.id || !id || location.hostname !== 'm.youtube.com') return c
  const m = await videoMeta(id).catch(() => null)
  return { name: m?.author ?? '', handle: '', id: m?.channelId ?? '' }
}

async function ytCategory(force = false): Promise<string> {
  const id = videoId()
  if (!id) return ''
  if (categoryCache.has(id)) return categoryCache.get(id)!
  // The first page load carries it in microdata; later navigations happen without a reload.
  if (document.querySelector('meta[itemprop="identifier"]')?.getAttribute('content') === id) {
    const g = meta('meta[itemprop="genre"]')
    if (g) {
      categoryCache.set(id, g)
      return g
    }
  }
  if (!needYtCategory && !force) return ''
  // YouTube's player request (shared with the recommendation hiding, and remembered).
  const cat = (await videoMeta(id).catch(() => null))?.category ?? ''
  if (cat) categoryCache.set(id, cat)
  return cat
}

async function send() {
  const info: Record<string, string> = { url: location.href, title: document.title, page: pageText() }
  if (isYouTube) {
    info.ytChannel = ytChannel(await ytChannelFull())
    info.ytCategory = await ytCategory()
  }
  if (isReddit) {
    const r = redditPage()
    const v = [r.sub, r.user].filter(Boolean).join('\n')
    if (v) info.reddit = v
  }
  const sent: Record<string, unknown> = info
  if (adultOn) {
    sent.adultText = visibleText()
    if (adultLabel()) sent.adultLabel = true
    if (isReddit && redditNsfw()) sent.nsfw = true
  }
  const key = JSON.stringify(sent)
  if (key === lastSent) return
  lastSent = key
  try {
    const r = await chrome.runtime.sendMessage({ t: 'page', info: sent })
    if (r && r.needYtCategory && !needYtCategory) {
      needYtCategory = true
      lastSent = ''
      schedule(0)
    }
  } catch {
    // Extension reloaded: this script is orphaned.
  }
}

// The popup asks what's in front, to offer "Block this channel / category / site / page".
chrome.runtime.onMessage.addListener((msg: any, _sender: any, reply: (r: any) => void) => {
  if (msg?.t !== 'details') return false
  ;(async () => {
    const out: Record<string, unknown> = { url: location.href, title: document.title }
    if (isYouTube) {
      const c = await ytChannelFull()
      out.yt = { ...c, category: await ytCategory(true), video: !!videoId() }
    }
    if (isReddit) out.rd = redditPage()
    reply(out)
  })()
  return true
})

let timer: number | undefined
function schedule(ms = 400) {
  clearTimeout(timer)
  timer = setTimeout(send, ms) as unknown as number
}

schedule(0)
// Late-loading parts (YouTube's channel name, SPA headings).
setTimeout(() => schedule(0), 1500)
setTimeout(() => schedule(0), 4000)

let href = location.href
setInterval(() => {
  if (location.href !== href) {
    href = location.href
    schedule(300)
    setTimeout(() => schedule(0), 2000)
  }
}, 1000)

const titleEl = document.querySelector('title')
if (titleEl) new MutationObserver(() => schedule()).observe(titleEl, { childList: true, characterData: true, subtree: true })
document.addEventListener('yt-navigate-finish', () => {
  schedule(200)
  setTimeout(() => schedule(0), 2000)
})
document.addEventListener('change', () => schedule(), true)
