/**
 * Reddit, like the YouTube channel hiding: posts and comments from communities and users your
 * profiles block disappear from every feed, search and post page, and every post and comment shows
 * a ✕ beside its community or user that blocks it in one click.
 *
 * Posts and comments are found by Reddit's own elements and attributes (<shreddit-post
 * subreddit-prefixed-name author permalink>, <shreddit-comment author>), not by class names.
 * Whether one hides is the blocking engine's answer for the page it opens (same profiles,
 * schedule, allowance and exceptions), asked of the background like YouTube's cards.
 */
declare const chrome: any

/** One thing on the page that belongs to a community and/or user. */
interface Unit {
  el: Element
  /** What hides: the feed's <article> round a post, or the element itself. */
  box: Element
  sub: string // "r/x" or "u/x" (a profile’s own posts), or ""
  user: string // "u/x" or ""
  url: string
  title: string
}

const ORIGIN = 'https://www.reddit.com'
const text = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim()
const shown = (el: Element) => el.getClientRects().length > 0
const lc = (s: string) => s.toLowerCase()

function pathOf(href: string | null): string {
  try {
    return new URL(href ?? '', location.origin).pathname
  } catch {
    return ''
  }
}
const subFromPath = (p: string) => p.match(/^\/r\/([\w-]+)\/?$/i)?.[1] ?? p.match(/^\/r\/([\w-]+)\//i)?.[1] ?? ''
const userFromPath = (p: string) => p.match(/^\/(?:u|user)\/([\w-]+)/i)?.[1] ?? ''
const isDeleted = (u: string) => !u || u === '[deleted]' || u === '[removed]'

function postUnit(post: Element): Unit | null {
  const sub = post.getAttribute('subreddit-prefixed-name') || (post.getAttribute('subreddit-name') ? `r/${post.getAttribute('subreddit-name')}` : '')
  const author = post.getAttribute('author') ?? ''
  if (!sub && isDeleted(author)) return null
  const permalink = post.getAttribute('permalink') ?? ''
  const art = post.parentElement?.tagName === 'ARTICLE' ? post.parentElement : null
  return {
    el: post,
    box: art ?? post,
    sub,
    user: isDeleted(author) ? '' : `u/${author}`,
    url: permalink ? ORIGIN + permalink : location.href,
    title: post.getAttribute('post-title') ?? '',
  }
}

function commentUnit(c: Element): Unit | null {
  const author = c.getAttribute('author') ?? ''
  if (isDeleted(author)) return null
  const permalink = c.getAttribute('permalink') ?? ''
  return { el: c, box: c, sub: '', user: `u/${author}`, url: permalink ? ORIGIN + permalink : location.href, title: '' }
}

/**
 * Search results, "Recent posts" and side-menu entries: the smallest box with one community or
 * post link. No ✕ there, but they hide like posts.
 */
function linkUnits(): Unit[] {
  const out: Unit[] = []
  const seen = new Set<Element>()
  const scopes = [
    ...document.querySelectorAll('search-telemetry-tracker, [data-testid="search-post-unit"], [data-testid="search-sdui-post"], [data-testid="search-community"]'),
    ...document.querySelectorAll('recent-posts li, recent-posts faceplate-tracker, #left-sidebar li, reddit-recent-pages li'),
  ]
  for (const el of scopes) {
    if (seen.has(el) || el.closest('shreddit-post, shreddit-comment')) continue
    // Innermost only: a box that holds other boxes is a list, not a result.
    if (el.querySelector('search-telemetry-tracker, [data-testid^="search-"] [data-testid^="search-"]')) continue
    const posts = new Set<string>()
    const subs = new Set<string>()
    const users = new Set<string>()
    for (const a of el.querySelectorAll('a[href]')) {
      const p = pathOf(a.getAttribute('href'))
      const s = subFromPath(p)
      if (s && /\/comments\//.test(p)) posts.add(p)
      if (s && !/^(popular|all)$/i.test(s)) subs.add(s)
      const u = userFromPath(p)
      if (u) users.add(u)
    }
    if (posts.size > 1 || subs.size !== 1 && !(subs.size === 0 && users.size === 1)) continue
    seen.add(el)
    const [s] = subs
    const [u] = users
    const [post] = posts
    out.push({ el, box: el, sub: s ? `r/${s}` : '', user: u ? `u/${u}` : '', url: ORIGIN + (post ?? (s ? `/r/${s}/` : `/user/${u}/`)), title: post ? text(el).slice(0, 200) : '' })
  }
  return out
}

// ---- Verdicts from the background --------------------------------------------------------------

const verdicts = new Map<string, boolean>()
const optimistic = new Set<string>() // "r/x" / "u/x" blocked from a ✕ that is still saving
const keyOf = (u: Unit) => `${u.sub}|${u.user}|${u.url}|${u.title}`
const names = (u: Unit) => [u.sub, u.user].filter(Boolean)

async function ask(units: Unit[]): Promise<void> {
  const todo = [...new Map(units.filter((u) => !verdicts.has(keyOf(u))).map((u) => [keyOf(u), u])).values()].slice(0, 300)
  if (!todo.length) return
  try {
    const r = await chrome.runtime.sendMessage({ t: 'rdHide', items: todo.map((u) => ({ reddit: names(u).join('\n'), url: u.url, title: u.title })) })
    if (!r?.hide) return
    todo.forEach((u, i) => verdicts.set(keyOf(u), !!r.hide[i]))
  } catch {
    // The extension was reloaded: this script is orphaned.
  }
}

// ---- The ✕ and the toast -----------------------------------------------------------------------

function xIcon(): SVGSVGElement {
  const NS = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(NS, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  const path = document.createElementNS(NS, 'path')
  path.setAttribute('d', 'M6.4 19 5 17.6l5.6-5.6L5 6.4 6.4 5l5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6z')
  svg.appendChild(path)
  return svg
}

/** Where the extension's button is: the toolbar on a computer, the ⋮ menu in Firefox for Android. */
const WHERE = /Android/.test(navigator.userAgent) ? 'Firefox menu › Extensions' : 'its toolbar button'

function style() {
  if (document.getElementById('gk-rd-style')) return
  const s = document.createElement('style')
  s.id = 'gk-rd-style'
  s.textContent = `
    .gk-hidden, article.gk-hidden + hr { display: none !important; }
    .gk-x { all: unset; box-sizing: border-box; display: inline-grid; place-items: center; flex: none; width: 20px; height: 20px; margin: 0 4px 0 0; border-radius: 50%; cursor: pointer; vertical-align: middle; color: var(--color-neutral-content-weak, #576f76); opacity: .8; }
    .gk-x:hover { opacity: 1; background: var(--color-neutral-background-hover, rgba(0,0,0,.08)); color: var(--color-danger-content-default, #d93900); }
    .gk-x:focus-visible { outline: 2px solid var(--color-global-focus, #0a5dc2); opacity: 1; }
    .gk-x svg { width: 14px; height: 14px; fill: currentColor; }
    #gk-toast { position: fixed; left: 24px; bottom: 24px; z-index: 2147483647; display: flex; align-items: center; gap: 16px; max-width: min(560px, calc(100vw - 48px)); padding: 12px 12px 12px 16px; border-radius: 8px; background: #1a282d; color: #fff; font: 400 14px/20px var(--font-sans, -apple-system, "Segoe UI", Roboto, Arial, sans-serif); box-shadow: 0 4px 16px rgba(0,0,0,.3); }
    #gk-toast span { flex: 1; min-width: 0; }
    #gk-toast button { all: unset; cursor: pointer; padding: 6px 12px; border-radius: 999px; color: #fff; font-weight: 600; background: rgba(255,255,255,.12); }
    #gk-toast button:hover { background: rgba(255,255,255,.2); }
    /* Phone: a bigger ✕ whose touch area reaches 44 px without pushing the row; the toast clears Reddit's bottom bar. */
    @media (pointer: coarse) {
      .gk-x { position: relative; width: 24px; height: 24px; margin: 0 6px 0 0; opacity: .85; }
      .gk-x svg { width: 16px; height: 16px; }
      .gk-x::before { content: ''; position: absolute; inset: -10px; }
      .gk-x:hover { background: none; color: inherit; }
      #gk-toast { left: 8px; right: 8px; bottom: calc(64px + env(safe-area-inset-bottom, 0px)); max-width: none; }
      #gk-toast button { min-height: 44px; display: inline-flex; align-items: center; padding: 0 14px; }
    }
  `
  ;(document.head ?? document.documentElement).appendChild(s)
}

let toastTimer: number | undefined
function toast(msg: string, action?: { label: string; run: () => void }) {
  let t = document.getElementById('gk-toast')
  if (!t) {
    t = document.createElement('div')
    t.id = 'gk-toast'
    t.setAttribute('role', 'status')
    document.body.appendChild(t)
  }
  t.replaceChildren()
  const span = document.createElement('span')
  span.textContent = msg
  t.appendChild(span)
  if (action) {
    const b = document.createElement('button')
    b.textContent = action.label
    b.onclick = () => {
      t!.remove()
      action.run()
    }
    t.appendChild(b)
  }
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => t?.remove(), 6000) as unknown as number
}

async function block(name: string) {
  const key = lc(name)
  optimistic.add(key)
  schedule(0)
  const rule = { field: 'reddit', op: 'equals', value: name }
  const r = await chrome.runtime.sendMessage({ t: 'blockChannel', rule }).catch(() => null)
  optimistic.delete(key)
  verdicts.clear()
  schedule(0)
  if (r?.ok) {
    toast(`Blocked ${name} in ${r.name}`, r.added ? {
      label: 'Undo',
      run: async () => {
        const u = await chrome.runtime.sendMessage({ t: 'addRule', setId: r.id, list: 'block', rule: r.rule, remove: true }).catch(() => null)
        verdicts.clear()
        schedule(0)
        toast(u?.ok ? `${name} is back` : "Couldn’t undo. Remove it on the Gatekeeper dashboard.")
      },
    } : undefined)
  } else {
    const why = !r ? 'Gatekeeper is not responding. Reload the page and try again.'
      : r.error === 'signin' ? null
      : r.error === 'strict' ? 'Strict Mode is locked.'
      : /fetch|network|offline/i.test(String(r.error)) ? 'no connection. Try again in a moment.'
      : String(r.error)
    toast(why === null ? `Sign in to Gatekeeper (${WHERE}) to block communities and users.` : `Couldn’t block ${name}: ${why}`)
  }
}

function makeX(name: string): HTMLButtonElement {
  const b = document.createElement('button')
  b.type = 'button'
  b.className = 'gk-x'
  b.dataset.gkBlock = name
  b.appendChild(xIcon())
  const label = `Block ${name} (Gatekeeper)`
  b.title = label
  b.setAttribute('aria-label', label)
  return b
}

/** The element to put a ✕ in front of: the link's wrapper that sits in a row (not the hover card inside it). */
function rowItem(a: Element, stop: Element): Element {
  let el = a
  while (el.parentElement && el.parentElement !== stop && /^(FACEPLATE-TRACKER|FACEPLATE-HOVERCARD)$/.test(el.parentElement.tagName)) el = el.parentElement
  return el
}

function putX(scope: Element, link: Element | null | undefined, name: string) {
  if (!link || !shown(link) || !name) return
  const at = rowItem(link, scope)
  const prev = at.previousElementSibling
  if (prev?.classList.contains('gk-x')) {
    if ((prev as HTMLElement).dataset.gkBlock !== name) (prev as HTMLElement).dataset.gkBlock = name
    return
  }
  at.parentElement?.insertBefore(makeX(name), at)
}

/** On a post: a ✕ before the community (feeds, post page), and before the author where it's shown. */
function placePostX(u: Unit) {
  const bar = u.el.querySelector(':scope > [slot="credit-bar"]') ?? u.el.querySelector('[slot="credit-bar"]')
  if (!bar) return
  const subName = u.sub.slice(2)
  if (u.sub.startsWith('r/')) {
    const link = [...bar.querySelectorAll('a[href]')].find((a) => lc(subFromPath(pathOf(a.getAttribute('href')))) === lc(subName) && /^r\//i.test(text(a)))
    putX(bar, link, u.sub)
  }
  if (u.user) {
    const link = bar.querySelector('[slot="authorName"] a[href*="/user/"]') ?? [...bar.querySelectorAll('a[href*="/user/"]')].find((a) => lc(userFromPath(pathOf(a.getAttribute('href')))) === lc(u.user.slice(2)))
    putX(bar, link, u.user)
  }
}

function placeCommentX(u: Unit) {
  const link = [...u.el.querySelectorAll('[slot="commentMeta"] a[href*="/user/"]')].find((a) => a.closest('shreddit-comment') === u.el)
  if (link) putX(link.closest('[slot="commentMeta"]') ?? u.el, link, u.user)
}

// ---- Scanning ----------------------------------------------------------------------------------

let timer: number | undefined
let running = false
function schedule(ms = 250) {
  clearTimeout(timer)
  timer = setTimeout(scan, ms) as unknown as number
}

async function scan() {
  if (running) return schedule(200)
  running = true
  try {
    if (!document.body) return
    style()
    const units: Unit[] = []
    for (const p of document.querySelectorAll('shreddit-post')) {
      try {
        const u = postUnit(p)
        if (!u) continue
        units.push(u)
        placePostX(u)
      } catch {}
    }
    for (const c of document.querySelectorAll('shreddit-comment')) {
      try {
        const u = commentUnit(c)
        if (!u) continue
        units.push(u)
        placeCommentX(u)
      } catch {}
    }
    try {
      units.push(...linkUnits())
    } catch {}
    await ask(units)
    for (const u of units) {
      // The post you're reading is the page itself: blocking it is the engine's job, not hiding.
      if (u.el.getAttribute('view-context') === 'CommentsPage') continue
      const hide = names(u).some((n) => optimistic.has(lc(n))) || verdicts.get(keyOf(u)) === true
      u.box.classList.toggle('gk-hidden', hide)
    }
  } finally {
    running = false
  }
}

/** Posts open on pointer events, not only on click: catch every event on a ✕ before Reddit does. */
function catchX() {
  const swallow = (e: Event) => {
    const b = (e.target as Element | null)?.closest?.('.gk-x') as HTMLElement | null
    if (!b) return
    e.stopImmediatePropagation()
    if (e.cancelable) e.preventDefault()
    if (e.type === 'click' && b.dataset.gkBlock) block(b.dataset.gkBlock)
  }
  for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'auxclick', 'dblclick', 'touchstart', 'touchend', 'contextmenu'])
    window.addEventListener(ev, swallow, { capture: true, passive: false })
  window.addEventListener('keydown', (e) => {
    const b = (e.target as Element | null)?.closest?.('.gk-x') as HTMLElement | null
    if ((e.key === 'Enter' || e.key === ' ') && b) {
      e.stopImmediatePropagation()
      e.preventDefault()
      if (b.dataset.gkBlock) block(b.dataset.gkBlock)
    }
  }, true)
}

/** The community and author of the post page you're on, for the engine and the popup. */
export function redditPage(): { sub: string; user: string } {
  const post = document.querySelector('shreddit-post[view-context="CommentsPage"]')
  const author = post?.getAttribute('author') ?? ''
  return { sub: post?.getAttribute('subreddit-prefixed-name') ?? '', user: isDeleted(author) ? '' : `u/${author}` }
}

export function initReddit() {
  catchX()
  schedule(0)
  new MutationObserver(() => schedule()).observe(document.documentElement, { childList: true, subtree: true })
  chrome.storage.onChanged.addListener((changes: Record<string, unknown>, area: string) => {
    if (area === 'local' && (changes.sets || changes.usage)) {
      verdicts.clear()
      schedule(100)
    }
  })
}
