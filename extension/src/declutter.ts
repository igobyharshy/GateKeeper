/**
 * Hide distractions on YouTube, Instagram and Reddit (Unhook and IGPlus, inside Gatekeeper). Runs at
 * document_start: puts the switches that are on into <html data-gk-yt="feed shorts …"> so
 * declutter.css hides those parts before they paint, and does what CSS can't: redirects (Home →
 * Subscriptions, Explore → Home…), turning autoplay off, the "(3)" in the tab title, and marking
 * Instagram's parts, whose class names are generated, by their links and labels.
 *
 * The switches come from the dashboard (settings.distractions), synced by the background into
 * storage.local.distractions; the extension has no way to change them itself.
 */
import { activeKeys, type Distractions, type SiteId } from '../../shared/declutter'
import { RD_SHADOW_HOSTS, shadowCss } from './declutter-rules'

declare const chrome: any

const host = location.hostname
const site: SiteId | null = /(^|\.)youtube\.com$/.test(host) && host !== 'music.youtube.com' ? 'youtube'
  : /(^|\.)instagram\.com$/.test(host) ? 'instagram'
  // New Reddit only: old.reddit.com is a different site.
  : /^(www\.|sh\.)?reddit\.com$/.test(host) ? 'reddit'
  : /^(mobile\.)?(x|twitter)\.com$/.test(host) ? 'twitter' : null
const ATTR = site === 'youtube' ? 'data-gk-yt' : site === 'reddit' ? 'data-gk-rd' : site === 'twitter' ? 'data-gk-tw' : 'data-gk-ig'
const root = document.documentElement
let on = new Set<string>()

function apply(d: Distractions | undefined) {
  if (!site) return
  const keys = activeKeys(d, site)
  // Block adult content › Hide NSFW on Reddit works whatever Hide distractions says.
  if (site === 'reddit' && d?.adult?.on === true && d.adult.redditNsfw !== false) keys.push('nsfw')
  on = new Set(keys)
  if (keys.length) root.setAttribute(ATTR, keys.join(' '))
  else root.removeAttribute(ATTR)
  run()
}

if (site) {
  chrome.storage.local.get('distractions').then((r: any) => apply(r.distractions)).catch(() => {})
  chrome.storage.onChanged.addListener((ch: any, area: string) => {
    if (area === 'local' && ch.distractions) apply(ch.distractions.newValue)
  })
}

const isTop = window === window.top

function go(path: string) {
  if (location.pathname + location.search === path) return
  location.replace(path)
}

// ---- YouTube ---------------------------------------------------------------------------------

function ytRedirect() {
  const p = location.pathname
  if (on.has('explore') && /^\/(feed\/(trending|explore)|gaming$)/.test(p)) return go('/')
  if (on.has('subscriptions') && /^\/feed\/(subscriptions|channels)/.test(p)) return go('/')
  if (on.has('feed') && on.has('homeToSubs') && !on.has('subscriptions') && p === '/') return go('/feed/subscriptions')
}

/** Autoplay off: flip YouTube's own switch (it remembers it), desktop and mobile. */
function ytAutoplay() {
  if (!on.has('autoplay')) return
  for (const b of document.querySelectorAll<HTMLElement>('.ytp-autonav-toggle-button[aria-checked="true"]')) {
    ;(b.closest('button') ?? b).click()
  }
  for (const b of document.querySelectorAll<HTMLElement>('.ytm-autonav-toggle-button-container[aria-pressed="true"]')) b.click()
}

/** "(3) Video - YouTube" → "Video - YouTube" while notifications are hidden. */
function ytTitle() {
  if (!on.has('notifications')) return
  const t = document.title.replace(/^\(\d+\+?\)\s+/, '')
  if (t !== document.title) document.title = t
}

/** A quiet note where the home feed was, so the empty page doesn't look broken. */
function ytFeedNote() {
  if (!on.has('feed') || location.pathname !== '/') return
  const browse = document.querySelector('ytd-browse[page-subtype="home"]') ?? document.querySelector('div[tab-identifier="FEwhat_to_watch"]')
  if (!browse || browse.querySelector(':scope > .gk-note, .gk-note')) return
  const note = document.createElement('div')
  note.className = 'gk-note gk-yt'
  const b = document.createElement('b')
  b.textContent = 'Home feed hidden'
  const s = document.createElement('span')
  s.textContent = 'Search for what you came for. Gatekeeper is hiding recommendations here.'
  note.append(b, s)
  const anchor = browse.querySelector('ytd-two-column-browse-results-renderer, #primary') ?? browse
  anchor.prepend(note)
}

/** Filter chips name Shorts only in their text. */
function ytShortsChips() {
  if (!on.has('shorts')) return
  for (const c of document.querySelectorAll('yt-chip-cloud-chip-renderer:not([data-gk-shorts]), chip-view-model:not([data-gk-shorts])')) {
    if ((c.textContent ?? '').trim() === 'Shorts') c.setAttribute('data-gk-shorts', '')
  }
}

function youtube() {
  if (isTop) ytRedirect()
  ytAutoplay()
  ytTitle()
  ytFeedNote()
  ytShortsChips()
}

// Catch the logo / Home link before YouTube's own navigation, so Home never shows.
document.addEventListener('click', (e) => {
  if (site !== 'youtube' || !(on.has('feed') && on.has('homeToSubs') && !on.has('subscriptions'))) return
  const a = (e.target as Element | null)?.closest?.('a')
  if (!a) return
  const href = a.getAttribute('href')
  if (href === '/' || href === '/index' || href === 'https://www.youtube.com/') {
    e.preventDefault()
    e.stopImmediatePropagation()
    location.assign('/feed/subscriptions')
  }
}, true)

// Past searches: hidden rows mustn't be reachable with the arrow keys either (YouTube would fill the
// box with one). When the highlight lands on a hidden row, press the same key again; with nothing
// but past searches in the list, the arrows do nothing.
let lastTyped: string | null = null
document.addEventListener('input', (e) => {
  const t = e.target
  if (e.isTrusted && t instanceof HTMLInputElement && t.name === 'search_query') lastTyped = t.value
}, true)
const ROW = '.ytSuggestionComponentSuggestion'
const PAST = 'ytSuggestionComponentPersonalizedSuggestion'
document.addEventListener('keydown', (e) => {
  if (site !== 'youtube' || !on.has('searchHistory') || !e.isTrusted || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return
  const input = e.target
  if (!(input instanceof HTMLInputElement) || input.name !== 'search_query') return
  const box = document.getElementById(input.getAttribute('aria-controls') ?? '') ?? document.querySelector('.ytSearchboxComponentSuggestionsContainer')
  if (!box?.querySelector(ROW)) return
  if (!box.querySelector(`${ROW}:not(.${PAST})`)) {
    e.preventDefault()
    e.stopImmediatePropagation()
    return
  }
  // With nothing highlighted the box shows what you typed; put that back if skipping ends there.
  const typed = box.querySelector('.ytSuggestionComponentHighlighted') ? null : input.value
  let tries = box.querySelectorAll(ROW).length + 1
  const skip = () => {
    const hl = box.querySelector('.ytSuggestionComponentHighlighted')
    if (!hl) {
      if (typed !== null && input.value !== typed) input.value = typed
      else if (typed === null && lastTyped !== null && input.value !== lastTyped) input.value = lastTyped
      return
    }
    if (!hl.classList.contains(PAST) || tries-- <= 0) return
    input.dispatchEvent(new KeyboardEvent('keydown', { key: e.key, code: e.code, keyCode: e.keyCode, which: e.keyCode, bubbles: true, cancelable: true, composed: true } as KeyboardEventInit))
    setTimeout(skip)
  }
  setTimeout(skip)
}, true)

// ---- Instagram -------------------------------------------------------------------------------

function igPage(): string {
  const p = location.pathname
  if (p === '/' ) return 'home'
  if (p.startsWith('/reels') || p.startsWith('/reel/')) return 'reels'
  if (p.startsWith('/explore')) return 'explore'
  if (p.startsWith('/direct')) return 'direct'
  if (p.startsWith('/stories/')) return 'stories'
  if (p.startsWith('/p/')) return 'post'
  return 'other'
}

function igRedirect() {
  const p = location.pathname
  const home = on.has('homeToInbox') ? '/direct/inbox/' : on.has('followingOnly') ? '/?variant=following' : '/'
  if (on.has('reels') && (p.startsWith('/reels') || p.startsWith('/reel/'))) return go(home)
  if (on.has('explore') && p.startsWith('/explore') && !p.startsWith('/explore/search') && innerWidth >= 768) return go(home)
  if (on.has('storiesAll') && p.startsWith('/stories/')) return go(home)
  if (p === '/') {
    if (on.has('homeToInbox')) return go('/direct/inbox/')
    const v = new URLSearchParams(location.search).get('variant')
    if (on.has('followingOnly') && v !== 'following') return go('/?variant=following')
  }
}

const mark = (el: Element | null | undefined, attr: string, v = '') => {
  if (el && !el.hasAttribute(attr)) el.setAttribute(attr, v)
}

/** The nav item around a link: the outermost box that holds only that one link. */
function navItem(a: Element): Element {
  let el: Element = a
  while (el.parentElement && el.parentElement.querySelectorAll('a').length === 1 && el.parentElement.tagName !== 'NAV') el = el.parentElement
  return el
}

/** Marks what declutter.css hides on Instagram: by link, label and shape, not by class name. */
function igMark() {
  // Sidebar / tab bar items.
  for (const [href, name] of [['/reels/', 'reels'], ['/explore/', 'explore']] as const) {
    for (const a of document.querySelectorAll(`a[href="${href}"]`)) mark(navItem(a), 'data-gk-nav', name)
  }
  // Badges: the small number on the Messages and Notifications buttons (found by link and icon label).
  const badgeHosts = document.querySelectorAll('a[href^="/direct/inbox"], a[href="/notifications/"], a:has(svg[aria-label="Notifications"]), a:has(svg[aria-label="Messenger"]), a:has(svg[aria-label="Messages"]), a:has(svg[aria-label="Direct"])')
  for (const a of badgeHosts) {
    for (const el of a.querySelectorAll('span, div')) {
      if (el.children.length || !/^\d+\+?$/.test((el.textContent ?? '').trim())) continue
      const r = el.getBoundingClientRect()
      if (r.width > 0 && r.width < 40 && r.height < 30) mark(el.parentElement?.children.length === 1 ? el.parentElement : el, 'data-gk-badge')
    }
  }
  const all = (sel: string) => Array.from(document.querySelectorAll(sel))
  // "Also from Meta" and Threads links.
  for (const el of all('a[href*="threads.com"], a[href*="threads.net"]')) mark(navItem(el), 'data-gk-meta')
  for (const el of all('div[role="button"], a[role="link"], span')) {
    if (el.children.length > 3) continue
    if (/^also from meta$/i.test((el.textContent ?? '').trim())) mark(el.closest('div[role="button"], a') ?? el, 'data-gk-meta')
  }
  // Story tray on Home: the row of profile-picture buttons above the feed.
  if (igPage() === 'home') {
    for (const b of all('main [role="button"][aria-label^="Story by"], main button[aria-label^="Story by"], main [role="menu"]')) {
      const tray = b.closest('[role="menu"], [role="presentation"], ul') ?? b.parentElement
      mark(tray, 'data-gk-stories')
    }
  }
  // Highlights on profiles.
  for (const el of all('main ul:has(a[href^="/stories/highlights/"])')) mark(el, 'data-gk-highlights')
  // Notes above the chat list.
  if (igPage() === 'direct') for (const el of all('[aria-label="Notes"], [aria-label*="note" i][role="list"]')) mark(el, 'data-gk-notes')
  // Likes ("123 likes", "Liked by …") and follower counts.
  for (const el of all('section a[href$="/liked_by/"], a[href$="/liked_by/"]')) mark(el.closest('section') ?? el, 'data-gk-likes')
  for (const el of all('span, a')) {
    if (el.children.length > 2) continue
    const t = (el.textContent ?? '').trim()
    if (/^[\d.,]+\s*[KMkm]?\s+(likes?|views?|plays?)$/.test(t)) mark(el, 'data-gk-likes')
  }
  // Suggested posts and "Suggested for you" on Home.
  if (igPage() === 'home') {
    for (const el of all('main article')) {
      if (/^(suggested for you|suggested posts?|sponsored)$/im.test(el.textContent?.slice(0, 400) ?? '')) mark(el, 'data-gk-suggested')
    }
    for (const a of all('a[href="/explore/people/"]')) mark(a.closest('div[class]:has(a[href^="/"][role="link"] img)') ?? a, 'data-gk-suggested')
  }
  // Comments: "View all 12 comments" and the comment lists.
  for (const a of all('a[href$="/comments/"]')) mark(a, 'data-gk-comments')
}

/** Videos off: hidden isn't enough (they'd still play and download), so stop them. */
function igVideos() {
  if (!on.has('noVideos')) return
  for (const v of document.querySelectorAll('video')) {
    if (v.dataset.gkStopped) continue
    v.dataset.gkStopped = '1'
    v.muted = true
    v.pause()
    v.preload = 'none'
    v.addEventListener('play', () => on.has('noVideos') && v.pause())
  }
}

/** Images off: blank their source so they aren't downloaded; put it back when the switch goes off. */
function igImages() {
  const block = on.has('noImages')
  for (const img of document.querySelectorAll<HTMLImageElement>(block ? 'img:not([data-gk-src])' : 'img[data-gk-src]')) {
    if (block) {
      img.dataset.gkSrc = img.getAttribute('src') ?? ''
      img.dataset.gkSrcset = img.getAttribute('srcset') ?? ''
      img.removeAttribute('srcset')
      img.setAttribute('src', 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==')
    } else {
      img.setAttribute('src', img.dataset.gkSrc ?? '')
      if (img.dataset.gkSrcset) img.setAttribute('srcset', img.dataset.gkSrcset)
      delete img.dataset.gkSrc
      delete img.dataset.gkSrcset
    }
  }
}

function instagram() {
  root.setAttribute('data-gk-ig-page', igPage())
  if (!on.size) return igImages()
  igRedirect()
  if (!document.body) return
  igMark()
  igVideos()
  igImages()
}

// ---- Reddit ----------------------------------------------------------------------------------

/** Which page this is, for rules that apply to one page only (Home's feed). */
function rdPage(): string {
  const p = location.pathname
  const feed = new URLSearchParams(location.search).get('feed')
  if (/^\/(best|hot|new|top|rising)?\/?$/.test(p)) return feed && feed !== 'home' ? feed : 'home'
  if (/^\/r\/popular(\/|$)/i.test(p)) return 'popular'
  if (/^\/r\/all(\/|$)/i.test(p)) return 'all'
  if (/^\/news(\/|$)/.test(p)) return 'news'
  if (/^\/explore(\/|$)/.test(p)) return 'explore'
  if (/^\/answers(\/|$)/.test(p)) return 'answers'
  if (/^\/r\/[^/]+\/comments\//.test(p)) return 'post'
  if (/^\/r\//.test(p)) return 'community'
  if (/^\/(u|user)\//.test(p)) return 'user'
  if (/^\/search/.test(p)) return 'search'
  return 'other'
}

function rdRedirect() {
  const page = rdPage()
  if (on.has(page) && ['popular', 'all', 'news', 'explore', 'answers'].includes(page)) go('/')
}

/** Votes, the top of the side menu and the search box live in shadow roots: put the rules there. */
function rdShadows() {
  const visit = (scope: Document | ShadowRoot, depth: number) => {
    for (const hostTag of RD_SHADOW_HOSTS) {
      for (const el of scope.querySelectorAll(hostTag)) {
        const sr = (el as Element).shadowRoot
        if (!sr) continue
        const css = shadowCss(hostTag, on)
        let st = sr.querySelector<HTMLStyleElement>(':scope > style[data-gk]')
        if (!st && css) {
          st = document.createElement('style')
          st.setAttribute('data-gk', '')
          sr.appendChild(st)
        }
        if (st && st.textContent !== css) st.textContent = css
        if (depth < 3) visit(sr, depth + 1)
      }
    }
  }
  visit(document, 0)
}

/** A quiet note where Home's feed was. */
function rdFeedNote() {
  if (!on.has('feed') || rdPage() !== 'home') return
  const feed = document.querySelector('shreddit-feed')
  const at = feed?.parentElement
  if (!at || at.querySelector(':scope > .gk-note')) return
  const note = document.createElement('div')
  note.className = 'gk-note gk-rd'
  const b = document.createElement('b')
  b.textContent = 'Home feed hidden'
  const sp = document.createElement('span')
  sp.textContent = 'Open a community you joined, or search for what you came for.'
  note.append(b, sp)
  at.insertBefore(note, feed)
}

let rdShadowSig = ''
function reddit() {
  root.setAttribute('data-gk-rd-page', rdPage())
  if (isTop) rdRedirect()
  if (!document.body) return
  // Shadow rules also have to be taken out again when switches go off.
  const sig = [...on].join(' ')
  if (on.size || sig !== rdShadowSig) rdShadows()
  rdShadowSig = sig
  rdFeedNote()
}

// ---- Twitter (x.com) ---------------------------------------------------------------------------

function twPage(): string {
  const p = location.pathname
  if (p === '/home') return 'home'
  if (/^\/explore(\/|$)/.test(p)) return 'explore'
  if (/^\/[^/]+\/status\/\d+/.test(p)) return 'post'
  if (/^\/i\/grok/.test(p)) return 'grok'
  if (/^\/i\/connect_people/.test(p)) return 'connect'
  if (/^\/i\/premium/.test(p)) return 'premium'
  if (/^\/search/.test(p)) return 'search'
  return 'other'
}

function twRedirect() {
  const page = twPage()
  if ((on.has('grok') && page === 'grok') || (on.has('suggestions') && page === 'connect') || (on.has('premium') && page === 'premium')) go('/home')
}

/** Home on Following: pick its tab when For you is picked (X remembers the last one). */
function twFollowing() {
  if (!on.has('following') || twPage() !== 'home') return
  const tabs = document.querySelectorAll<HTMLElement>('[data-testid="primaryColumn"] [data-testid="ScrollSnap-List"] [role="tab"]')
  if (tabs.length >= 2 && tabs[0].getAttribute('aria-selected') === 'true') tabs[1].click()
}

/** Set or clear a mark: X reuses rows as you scroll, so stale marks must go. */
const flag = (el: Element, attr: string, v: boolean) => {
  if (v && !el.hasAttribute(attr)) el.setAttribute(attr, '')
  else if (!v && el.hasAttribute(attr)) el.removeAttribute(attr)
}

const AD = /^(Ad|Promoted|Anzeige|Annonce|Publicidad|Promocionado|Pubblicità|Advertentie|Reklama|Реклама|広告|광고|विज्ञापन)$/
let focalPath = ''
let focalY = Infinity

/** Rows' vertical position: X stacks them with translateY. */
const rowY = (c: HTMLElement) => Number(c.style.transform.match(/translateY\((-?[\d.]+)px\)/)?.[1] ?? NaN)

function twMark() {
  const page = twPage()
  const cells = [...document.querySelectorAll<HTMLElement>('[data-testid="primaryColumn"] [data-testid="cellInnerDiv"]')]

  // Ads: a post with an "Ad" label in its header (not in its text).
  for (const c of cells) {
    const t = c.querySelector('[data-testid="tweet"]')
    const ad = !!t && [...t.querySelectorAll('span')].some((s) => AD.test(s.textContent ?? '') && !s.closest('[data-testid="tweetText"]'))
    flag(c, 'data-gk-tw-ad', on.has('ads') && ad)
  }

  // Replies: every row below the post you opened (its parents above stay).
  if (page === 'post') {
    const focal = cells.find((c) => c.querySelector('article[tabindex="-1"]'))
    if (location.pathname !== focalPath) {
      focalPath = location.pathname
      focalY = Infinity
    }
    if (focal) focalY = rowY(focal)
    for (const c of cells) flag(c, 'data-gk-tw-reply', on.has('replies') && rowY(c) > focalY)
  } else for (const c of cells) flag(c, 'data-gk-tw-reply', false)

  // "Who to follow" in a timeline: the people rows are hidden by CSS; their heading row here.
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i]
    const next = cells[i + 1]
    const heading = !c.querySelector('[data-testid="tweet"], [data-testid="UserCell"]') && !!c.querySelector('h2, [role="heading"]') && !!next?.querySelector('[data-testid="UserCell"]')
    flag(c, 'data-gk-tw-wtf', on.has('suggestions') && (page === 'home' || page === 'post') && heading)
  }
}

/** What the boxes beside the timeline hold: each gets data-gk-tw-box, by what is inside it. */
const BOXES: [string, string][] = [
  ['search', '[data-testid="SearchBox_Search_Input"]'],
  ['news', '[data-testid^="news_sidebar"]'],
  ['trends', '[data-testid="trend"]'],
  ['follow', '[data-testid="UserCell"]'],
  ['premium', 'a[href^="/i/premium"]'],
  ['footer', 'nav a[href*="/tos"]'],
]

function twBoxes() {
  const side = document.querySelector('[data-testid="sidebarColumn"]')
  if (!side) return
  const kindOf = (el: Element) => BOXES.find(([, s]) => el.matches(s) || el.querySelector(s))?.[0]
  const first = side.querySelector(BOXES.slice(1).map(([, s]) => s).join(', '))
  // The list of boxes: the nearest ancestor whose children hold two or more of them.
  let list: Element | null = null
  for (let e = first?.parentElement; e && e !== side; e = e.parentElement) {
    if ([...e.children].filter((c) => kindOf(c)).length >= 2) {
      list = e
      break
    }
  }
  if (!list) return
  const post = twPage() === 'post'
  for (const c of list.children) {
    let k = kindOf(c)
    // On a post, the people box is its author and who it mentions, not suggestions.
    if (k === 'follow' && post) k = 'people'
    if (k && c.getAttribute('data-gk-tw-box') !== k) c.setAttribute('data-gk-tw-box', k)
  }
}

/** A quiet note where the timeline (Home) or the trends (Explore) were. */
function twNote(key: 'feed' | 'explore', title: string, line: string) {
  if (!on.has(key) || twPage() !== (key === 'feed' ? 'home' : 'explore')) return
  const region = document.querySelector('[data-testid="primaryColumn"] section[role="region"]')
  const at = region?.parentElement
  if (!at || at.querySelector(`:scope > .gk-tw-${key}`)) return
  const note = document.createElement('div')
  note.className = `gk-note gk-tw gk-tw-${key}`
  const b = document.createElement('b')
  b.textContent = title
  const s = document.createElement('span')
  s.textContent = line
  note.append(b, s)
  at.insertBefore(note, region)
}

/** X's light theme (its background colour), so the notes match it. */
function twTheme() {
  const bg = getComputedStyle(document.body).backgroundColor
  const m = bg.match(/\d+/g)
  root.classList.toggle('gk-tw-light', !!m && Number(m[0]) + Number(m[1]) + Number(m[2]) > 600)
}

function twitter() {
  root.setAttribute('data-gk-tw-page', twPage())
  if (isTop) twRedirect()
  if (!document.body) return
  twTheme()
  twFollowing()
  twMark()
  twBoxes()
  twNote('feed', 'Home timeline hidden', 'Search for what you came for, or open a profile. Gatekeeper is hiding the timeline here.')
  twNote('explore', 'Explore hidden', 'Search above for what you came for. Gatekeeper is hiding trends and news here.')
  if (on.has('badges')) {
    const t = document.title.replace(/^\(\d+\+?\)\s+/, '')
    if (t !== document.title) document.title = t
  }
}

// ---- running ---------------------------------------------------------------------------------

let queued = false
let lastRun = 0
/** Once per frame on YouTube; at most every 400 ms on Instagram, Reddit and Twitter, which read more of the page. */
function run() {
  if (queued) return
  queued = true
  const wait = site === 'instagram' || site === 'reddit' || site === 'twitter' ? Math.max(0, 400 - (performance.now() - lastRun)) : 0
  setTimeout(() => requestAnimationFrame(() => {
    queued = false
    lastRun = performance.now()
    if (site === 'youtube') youtube()
    else if (site === 'instagram') instagram()
    else if (site === 'reddit') reddit()
    else if (site === 'twitter') twitter()
  }), wait)
}

if (site) {
  // These sites change pages without reloading, and build their pages late.
  new MutationObserver(() => on.size && run()).observe(root, { childList: true, subtree: true })
  let href = location.href
  setInterval(() => {
    if (location.href !== href) {
      href = location.href
      run()
    }
  }, 300)
  document.addEventListener('yt-navigate-finish', run)
  document.addEventListener('yt-page-data-updated', run)
  window.addEventListener('popstate', run)
}
