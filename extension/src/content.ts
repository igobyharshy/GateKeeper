/**
 * Reads what a page is about so block sets can match on it: title, headings, description,
 * what you searched for, and on YouTube the channel and video category (from the page itself,
 * no API key). Sends it to the background whenever it changes.
 */
import { WEB_APP_URL } from '../../shared/sbrest'

declare const chrome: any

// On the Gatekeeper dashboard: when block sets change there, refresh them here right away.
if (location.origin === new URL(WEB_APP_URL).origin || location.hostname === '127.0.0.1' || location.hostname === 'localhost') {
  window.addEventListener('message', (e) => {
    if (e.source === window && e.data?.type === 'gatekeeper:block-sets-changed') chrome.runtime.sendMessage({ t: 'sync' }).catch(() => {})
  })
}

const isYouTube = /(^|\.)youtube\.com$/.test(location.hostname)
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

function ytChannel(): string {
  const names: string[] = []
  const path = location.pathname
  const handle = path.match(/^\/(@[\w.-]+)/)?.[1]
  if (handle) names.push(handle)
  const owner =
    document.querySelector('ytd-watch-metadata ytd-channel-name a') ??
    document.querySelector('#owner ytd-channel-name a') ??
    document.querySelector('ytd-reel-video-renderer[is-active] .ytReelChannelBarViewModelChannelName a, ytd-reel-video-renderer[is-active] ytd-channel-name a')
  if (owner) {
    names.push(text(owner))
    const h = (owner as HTMLAnchorElement).getAttribute('href')?.match(/\/(@[\w.-]+)/)?.[1]
    if (h) names.push(h)
  }
  if (handle || path.startsWith('/channel/') || path.startsWith('/c/')) {
    names.push(text(document.querySelector('yt-dynamic-text-view-model h1, #channel-name #text, ytd-channel-name #text')))
  }
  const author = document.querySelector('span[itemprop="author"] link[itemprop="name"]')?.getAttribute('content')
  if (author && document.querySelector('meta[itemprop="identifier"]')?.getAttribute('content') === videoId()) names.push(author)
  return [...new Set(names.filter(Boolean))].join(' ')
}

async function ytCategory(): Promise<string> {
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
  if (!needYtCategory) return ''
  try {
    const html = await (await fetch(`/watch?v=${encodeURIComponent(id)}`, { credentials: 'omit' })).text()
    const m = html.match(/"category":"([^"]+)"/) ?? html.match(/itemprop="genre" content="([^"]+)"/)
    const cat = m ? JSON.parse(`"${m[1]}"`) : ''
    categoryCache.set(id, cat)
    return cat
  } catch {
    return ''
  }
}

async function send() {
  const info: Record<string, string> = { url: location.href, title: document.title, page: pageText() }
  if (isYouTube) {
    info.ytChannel = ytChannel()
    info.ytCategory = await ytCategory()
  }
  const key = JSON.stringify(info)
  if (key === lastSent) return
  lastSent = key
  try {
    const r = await chrome.runtime.sendMessage({ t: 'page', info })
    if (r && r.needYtCategory && !needYtCategory) {
      needYtCategory = true
      lastSent = ''
      schedule(0)
    }
  } catch {
    // Extension reloaded: this script is orphaned.
  }
}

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
