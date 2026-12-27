/**
 * Reels and posts seen in a browser (Build 53, the phone's rule): an item counts once a day when it
 * has stayed on screen for 1.5 seconds (at least half of it, or most of the screen for a tall one),
 * so speed-scrolling past it doesn't count.
 *
 * - Feeds (Reddit, X, Instagram, Threads, Facebook): each post in the page, watched with an IntersectionObserver.
 * - Shorts, Reels and opened posts: from the page's address (shared/limits.ts scrollItemOf), once the
 *   address has stayed the same for 1.5 s.
 *
 * Each one goes to the background with its kind, whose it was (r/name, @handle, the account) and the
 * post's title when the page shows it. The background keeps the day's counts for the float timer and
 * the limits, and sends them to the dashboard. Nothing else about the post is read.
 */
import { scrollItemOf, seenKindOf } from '../../shared/limits'

declare const chrome: any

export const SEEN_MS = 1500

interface Feed { items: string; read: (el: Element) => { item: string; whose?: string; title?: string } | null }

const clean = (s: string | null | undefined, n = 300) => (s ?? '').replace(/\s+/g, ' ').trim().slice(0, n)

function feedFor(host: string): Feed | null {
  const h = host.replace(/^(www|m|mobile|old|new|sh)\./, '')
  const fromLink = (el: Element, re: RegExp) => {
    for (const a of el.querySelectorAll('a[href]')) {
      const m = (a.getAttribute('href') ?? '').match(re)
      if (m) return m
    }
    return null
  }
  if (h === 'x.com' || h === 'twitter.com') return {
    items: 'article',
    read: (el) => {
      const m = fromLink(el, /^\/(\w{1,15})\/status\/(\d+)/)
      if (!m) return null
      return { item: `x:${m[2]}`, whose: `@${m[1]}`, title: clean(el.querySelector('[data-testid="tweetText"]')?.textContent, 200) || undefined }
    },
  }
  if (h === 'reddit.com') return {
    items: 'shreddit-post, div.thing[data-fullname^="t3_"]',
    read: (el) => {
      const own = el.getAttribute('id') || el.getAttribute('data-fullname') || ''
      const m = own.match(/t3_([a-z0-9]+)/i) ?? fromLink(el, /\/comments\/([a-z0-9]+)/i)
      if (!m) return null
      const sub = el.getAttribute('subreddit-prefixed-name') || (el.getAttribute('data-subreddit') ? `r/${el.getAttribute('data-subreddit')}` : '')
      const title = el.getAttribute('post-title') || el.querySelector('a.title, [slot="title"]')?.textContent
      return { item: `rd:${m[1]}`, whose: sub || undefined, title: clean(title) || undefined }
    },
  }
  if (h === 'instagram.com') return {
    items: 'article',
    read: (el) => {
      const m = fromLink(el, /^\/(?:[\w.]+\/)?(?:p|reels?)\/([\w-]+)/)
      if (!m) return null
      const who = el.querySelector('header a[href^="/"]')?.getAttribute('href')?.match(/^\/([\w.]{1,30})\/?$/)?.[1]
      return { item: `ig:${m[1]}`, whose: who || undefined }
    },
  }
  // Threads: each post's time links to it ("/@name/post/CODE"); the first such link is the post's own, not a quoted one.
  if (h === 'threads.com' || h === 'threads.net') return {
    items: 'div[data-pressable-container="true"]',
    read: (el) => {
      const m = fromLink(el, /^\/@([\w.]{1,30})\/post\/([\w-]+)/)
      if (!m) return null
      return { item: `th:${m[2]}`, whose: `@${m[1]}` }
    },
  }
  // Facebook: feed posts carry their place in the feed (aria-posinset). Their links are often hidden
  // until hovered, so a post is known by its link when it has one, else by its author and words.
  if (h === 'facebook.com') return {
    items: 'div[aria-posinset]',
    read: (el) => {
      const who = clean(el.querySelector('h2 a, h3 a, h4 a, strong a')?.textContent, 100)
      const text = clean(el.querySelector('[data-ad-preview="message"], [data-ad-comet-preview="message"]')?.textContent, 200)
      const m = fromLink(el, /\/(?:posts|videos)\/([\w-]+)|[?&]story_fbid=([\w-]+)/)
      const id = m?.[1] ?? m?.[2] ?? (who || text ? `${who}|${text.slice(0, 60)}` : null)
      if (!id) return null
      return { item: `fb:${id}`.slice(0, 80), whose: who || undefined, title: text || undefined }
    },
  }
  return null
}

/** Counted: the background keeps it, and the float timer on this page shows the new count. */
const send = (msg: object) => chrome.runtime.sendMessage({ t: 'scrolled', url: location.href, ...msg }).then(() => window.dispatchEvent(new Event('gatekeeper-seen'))).catch(() => {})

let started = false

/** Starts counting this page (once): its feed, and the Shorts, Reels or posts its address opens. */
export function startCounting() {
  if (started || window !== window.top) return
  started = true
  watchAddress()
  const feed = feedFor(location.hostname)
  if (!feed || !('IntersectionObserver' in window)) return
  const timers = new Map<Element, number>()
  const done = new Set<string>()
  // A post taller than the screen can't be half on it: most of the screen covered counts too.
  const enough = (e: IntersectionObserverEntry) => e.isIntersecting && (e.intersectionRatio >= 0.5 || e.intersectionRect.height >= 0.6 * innerHeight)
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (enough(e)) {
        if (timers.has(e.target)) continue
        timers.set(e.target, window.setTimeout(() => {
          timers.delete(e.target)
          if (document.visibilityState === 'hidden') return
          const r = feed.read(e.target)
          if (!r || done.has(r.item)) return
          done.add(r.item)
          void send({ ...r, kind: 'post' })
        }, SEEN_MS))
      } else {
        clearTimeout(timers.get(e.target))
        timers.delete(e.target)
      }
    }
  }, { threshold: [0, 0.25, 0.5, 0.75] })
  const watched = new WeakSet<Element>()
  const scan = () => {
    for (const el of document.querySelectorAll(feed.items)) {
      if (watched.has(el)) continue
      watched.add(el)
      io.observe(el)
    }
  }
  scan()
  let pending = false
  new MutationObserver(() => {
    if (pending) return
    pending = true
    setTimeout(() => { pending = false; scan() }, 500)
  }).observe(document.body ?? document.documentElement, { childList: true, subtree: true })
  // Leaving the tab stops every wait: a post counts only while you can see it.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'hidden') return
    for (const t of timers.values()) clearTimeout(t)
    timers.clear()
  })
}

/** Shorts, Reels and opened posts: the address names the item; it counts once it has stayed 1.5 s. */
function watchAddress() {
  let url = ''
  let wait: number | undefined
  const check = () => {
    if (location.href === url) return
    url = location.href
    clearTimeout(wait)
    const item = scrollItemOf(url)
    if (!item) return
    wait = window.setTimeout(() => {
      if (location.href !== url || document.visibilityState === 'hidden') return
      void send({ item, kind: seenKindOf(item, url) })
    }, SEEN_MS)
  }
  check()
  setInterval(check, 300)
  window.addEventListener('popstate', check)
}

/** Whether a Reel or Short is on screen now, from the address. */
export function reelHere(url = location.href): boolean {
  const item = scrollItemOf(url)
  return !!item && seenKindOf(item, url) === 'reel'
}
