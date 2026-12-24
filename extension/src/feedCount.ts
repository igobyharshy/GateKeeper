/**
 * Scrolls a day in browser feeds: each post that reaches the screen (more than half of it, for a
 * moment) counts once. Runs only on X, Reddit and Instagram, and only while the background says a
 * scroll limit applies to the page. Shorts, Reels and opened posts count from their address instead
 * (background.ts), so this only looks at feeds. Nothing about the post is kept but its id.
 */
declare const chrome: any

const SEEN_MS = 800

interface Feed { items: string; id: (el: Element) => string | null }

function feedFor(host: string): Feed | null {
  const h = host.replace(/^(www|m|mobile|old|new)\./, '')
  const fromLink = (el: Element, re: RegExp, prefix: string) => {
    for (const a of el.querySelectorAll('a[href]')) {
      const m = (a.getAttribute('href') ?? '').match(re)
      if (m) return prefix + m[1]
    }
    return null
  }
  if (h === 'x.com' || h === 'twitter.com') return { items: 'article', id: (el) => fromLink(el, /\/status\/(\d+)/, 'x:') }
  if (h === 'reddit.com') return {
    items: 'shreddit-post, div[data-fullname^="t3_"]',
    id: (el) => {
      const own = el.getAttribute('id') || el.getAttribute('data-fullname') || ''
      const m = own.match(/t3_([a-z0-9]+)/i)
      return m ? `rd:${m[1]}` : fromLink(el, /\/comments\/([a-z0-9]+)/i, 'rd:')
    },
  }
  if (h === 'instagram.com') return { items: 'article', id: (el) => fromLink(el, /\/(?:p|reels?)\/([\w-]+)/, 'ig:') }
  return null
}

let started = false

/** Starts counting this page's feed (once). */
export function startFeedCount() {
  if (started) return
  const feed = feedFor(location.hostname)
  if (!feed || !('IntersectionObserver' in window)) return
  started = true
  const timers = new Map<Element, number>()
  const done = new Set<string>()
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (e.isIntersecting && e.intersectionRatio >= 0.5) {
        if (timers.has(e.target)) continue
        timers.set(e.target, window.setTimeout(() => {
          timers.delete(e.target)
          const item = feed.id(e.target)
          if (!item || done.has(item) || document.visibilityState === 'hidden') return
          done.add(item)
          chrome.runtime.sendMessage({ t: 'scrolled', url: location.href, item }).catch(() => {})
        }, SEEN_MS))
      } else {
        clearTimeout(timers.get(e.target))
        timers.delete(e.target)
      }
    }
  }, { threshold: [0, 0.5] })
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
}
