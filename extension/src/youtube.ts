/**
 * YouTube, like Channel Blocker: videos from channels your profiles block disappear from the home
 * page, search, the sidebar next to a video, and channel/playlist grids; and every video shows a ✕
 * beside its channel name that blocks the channel in one click.
 *
 * Cards are found by their element names and the channel by its /@handle or /channel/UC… link, not
 * by long CSS paths, so YouTube redesigns break less. Whether a card hides is the blocking engine's
 * own answer for that video (channel, title, address and, when a profile needs it, the category),
 * so it hides exactly when opening it would be blocked: same profiles, schedule, allowance and
 * exceptions.
 */
declare const chrome: any

const CARD = [
  'ytd-rich-item-renderer', 'ytd-video-renderer', 'ytd-compact-video-renderer', 'ytd-grid-video-renderer',
  'ytd-playlist-renderer', 'ytd-compact-playlist-renderer', 'ytd-playlist-video-renderer', 'ytd-channel-renderer',
  'ytd-movie-renderer', 'ytd-reel-item-renderer', 'yt-lockup-view-model',
  // Shorts tiles show no channel; it's looked up from the video (see fetchMeta).
  'ytm-shorts-lockup-view-model', 'ytm-shorts-lockup-view-model-v2',
  // Mobile YouTube (m.youtube.com, Firefox on a phone): feed, search, the list under a video, playlists.
  'ytm-video-with-context-renderer', 'ytm-compact-video-renderer', 'ytm-video-card-renderer', 'ytm-playlist-video-renderer',
  'ytm-compact-playlist-renderer', 'ytm-compact-channel-renderer', 'ytm-reel-item-renderer',
].join(',')
/** A grid cell around a card: it hides with the card so no empty slot is left. */
const CELL = 'ytd-rich-item-renderer, ytm-rich-item-renderer'
/**
 * Where a card shows its channel's name, most specific first. YouTube renames these classes from
 * time to time (2025: yt-content-metadata-view-model__…, 2026: ytContentMetadataViewModel…), and
 * the sidebar cards next to a video have no channel link at all, only this name, so both are listed.
 */
const NAMES = [
  'ytd-channel-name #text',
  '#channel-title #text',
  '.ytContentMetadataViewModelMetadataRow:first-child .ytContentMetadataViewModelMetadataText',
  '.yt-content-metadata-view-model__metadata-row:first-child .yt-content-metadata-view-model__metadata-text',
  '.yt-content-metadata-view-model-wiz__metadata-row:first-child .yt-core-attributed-string',
  '#channel-name #text',
  'ytd-channel-name',
  // Mobile YouTube: the first byline item is the channel ("Name • 1.2M views • 3 days ago").
  '.YtmBadgeAndBylineRendererItemByline',
  '.ytm-badge-and-byline-item-byline',
  '.YtmCompactMediaItemByline',
  '.compact-media-item-byline',
]
/** YouTube keeps hidden copies of some bylines (search results have two); use the one on screen. */
const shown = (el: Element) => el.getClientRects().length > 0

function nameEl(card: Element): Element | null {
  let hiddenMatch: Element | null = null
  for (const sel of NAMES) {
    for (const el of card.querySelectorAll(sel)) {
      if (!text(el)) continue
      if (shown(el)) return el
      hiddenMatch ??= el
    }
  }
  // Nothing on screen (the card itself is hidden): still read the name, but no ✕ goes there.
  return hiddenMatch
}

interface Channel { name: string; handle: string; id: string }
/** All channels on a card (collabs have several); the first is the one the ✕ blocks. */
interface CardInfo { ch: Channel; all: Channel[]; video: string; title: string; nameEl: Element | null }

const text = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim()
const chKey = (c: Channel) => (c.handle || c.id || c.name).toLowerCase()
/** Every name, @handle and UC… id of every channel on the card, one per line, for the rules. */
const allValue = (cs: Channel[]) => [...new Set(cs.flatMap((c) => [c.name, c.handle, c.id]).filter(Boolean))].join('\n')

function pathOf(a: HTMLAnchorElement): string {
  try {
    return new URL(a.getAttribute('href') ?? '', location.origin).pathname
  } catch {
    return ''
  }
}

function videoOf(card: Element): string {
  for (const a of card.querySelectorAll<HTMLAnchorElement>('a[href*="watch?v="], a[href*="/shorts/"]')) {
    try {
      const u = new URL(a.getAttribute('href') ?? '', location.origin)
      const v = u.searchParams.get('v') ?? u.pathname.match(/^\/shorts\/([\w-]{6,})/)?.[1]
      if (v) return v
    } catch {}
  }
  return ''
}

const NOT_A_NAME = /^(\d[\d.,]*\s*[KMB]?\s*(views?|watching|subscribers?)|.*\bago|•|verified|official artist channel)$/i

/** Collab bylines read "A and B", "A, B and C" or "A and 2 more": each name on its own. */
function splitNames(t: string): string[] {
  const parts = t.split(/\s*(?:,|\band\b|&)\s*/i).map((x) => x.trim()).filter((x) => x && !/^\d+\s+more$/i.test(x))
  return parts.length > 1 ? [t, ...parts] : [t]
}

/** The channels a card belongs to: @handles / UC… ids from its links, and names as shown. */
function infoOf(card: Element): CardInfo | null {
  const byKey = new Map<string, Channel>()
  let found: Element | null = null
  for (const a of card.querySelectorAll<HTMLAnchorElement>('a[href]')) {
    const p = pathOf(a)
    const h = p.match(/^\/(@[^/?#]+)/)?.[1]
    const c = p.match(/^\/channel\/(UC[\w-]{20,})/)?.[1]
    if (!h && !c) continue
    const handle = h ? decodeURIComponent(h) : ''
    const key = (handle || c || '').toLowerCase()
    const ch = byKey.get(key) ?? { name: '', handle, id: c ?? '' }
    // A link's text is a name only when it is just the name (a channel result's link wraps the whole card).
    const t = text(a)
    if (t && t.length <= 80 && !t.startsWith('@') && !t.includes('•') && !NOT_A_NAME.test(t) && !a.querySelector('img, #description, #metadata')) {
      if (!ch.name) ch.name = t
      if (!found && shown(a)) found = a
    }
    byKey.set(key, ch)
  }
  const all = [...byKey.values()]
  // The byline: the name when no link has one, and every name of a collab ("A and B").
  const el = nameEl(card)
  const t = text(el)
  if (el && t && t.length <= 120 && !NOT_A_NAME.test(t)) {
    const names = splitNames(t)
    if (all.length && !all[0].name) all[0].name = names[names.length > 1 ? 1 : 0]
    for (const n of names) if (!all.some((c) => c.name.toLowerCase() === n.toLowerCase())) all.push({ name: n, handle: '', id: '' })
    if (shown(el)) found = el
  }
  const video = videoOf(card)
  // Nothing on the card says whose it is (Shorts tiles): use what the video's page said.
  const m = video ? meta.get(video) : undefined
  if (!all.length && m?.author) all.push({ name: m.author, handle: '', id: m.channelId })
  else if (m?.channelId && all.length === 1 && !all[0].id) all[0].id = m.channelId
  const named = all.filter((c) => c.name || c.handle || c.id)
  if (!named.length) {
    if (video) needMeta.add(video)
    return null
  }
  const title = text(card.querySelector('#video-title, a.ytLockupMetadataViewModelTitle, .yt-lockup-metadata-view-model__title, h3 a, a#video-title-link'))
  return { ch: named[0], all: named, video, title: title || text(card.querySelector('h3')), nameEl: found }
}

// ---- Verdicts from the background --------------------------------------------------------------

const verdicts = new Map<string, boolean>() // subject key -> hide
let needCategory = false
const optimistic = new Set<string>() // channel keys blocked from a ✕ that is still saving

const subjectKey = (i: CardInfo) => `${allValue(i.all)}|${i.title}|${i.video}|${meta.get(i.video)?.category ?? ''}`

async function ask(items: CardInfo[]) {
  const todo = items.filter((i) => !verdicts.has(subjectKey(i)))
  if (!todo.length) return false
  const uniq = [...new Map(todo.map((i) => [subjectKey(i), i])).values()].slice(0, 200)
  try {
    const r = await chrome.runtime.sendMessage({
      t: 'ytHide',
      items: uniq.map((i) => ({ ytChannel: allValue(i.all), title: i.title, video: i.video, ytCategory: meta.get(i.video)?.category ?? '' })),
    })
    if (!r?.hide) return false
    const was = needCategory || needChannels
    needCategory = !!r.needCategory
    needChannels = !!r.needChannels
    // First answer says categories or channels must be looked up: start now, not on the next change.
    if (!was && (needCategory || needChannels)) schedule(0)
    uniq.forEach((i, k) => verdicts.set(subjectKey(i), !!r.hide[k]))
    return true
  } catch {
    return false // extension reloaded
  }
}

// ---- Video details from its page: category, and the channel of a Shorts tile -----------------

export interface Meta { category: string; channelId: string; author: string }
const meta = new Map<string, Meta>() // video id -> details
const needMeta = new Set<string>() // videos whose card shows no channel
let needChannels = false
const metaQueue: string[] = []
const catTried = new Set<string>() // read with the category wanted (it may truly have none)
let metaBusy = 0
let metaFetches = 0
const JSON_STR = '"((?:[^"\\\\]|\\\\.)*)"'

const unescapeHtml = (v: string) => v.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"')

/** The client's name and version, from the page's own config (WEB on a PC, MWEB on m.youtube.com). */
function clientInfo(): { name: string; version: string } {
  for (const sc of document.scripts) {
    const m = sc.textContent?.match(/"INNERTUBE_CLIENT_VERSION":"([^"]+)"/)
    if (m) return { name: sc.textContent!.match(/"INNERTUBE_CLIENT_NAME":"([A-Z_]+)"/)?.[1] ?? 'WEB', version: m[1] }
  }
  return { name: location.hostname === 'm.youtube.com' ? 'MWEB' : 'WEB', version: '2.20261203.00.00' }
}
let client: { name: string; version: string } | null = null

/**
 * A video's category and channel from YouTube's player request (what its own player asks for):
 * ~7 KB instead of the 2.4 MB watch page. Sent like the page's own requests (with cookies);
 * cookie-less requests are refused in some browsers.
 */
async function fromPlayer(id: string): Promise<Meta | null> {
  client ??= clientInfo()
  const res = await fetch('/youtubei/v1/player?prettyPrint=false', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ context: { client: { clientName: client.name, clientVersion: client.version, hl: 'en' } }, videoId: id }),
  })
  if (!res.ok) return null
  const j = await res.json()
  const vd = j?.videoDetails
  const mf = j?.microformat?.playerMicroformatRenderer
  if (!vd && !mf) return null
  return { category: String(mf?.category ?? ''), channelId: String(vd?.channelId ?? mf?.externalChannelId ?? ''), author: String(vd?.author ?? mf?.ownerChannelName ?? '') }
}

/** Fallback: read the watch page, stopping once the needed parts are found. */
async function fromPage(id: string, wantCategory: boolean): Promise<Meta | null> {
  const out: Meta = { category: '', channelId: '', author: '' }
  const res = await fetch(`/watch?v=${encodeURIComponent(id)}`)
  const reader = res.body?.getReader()
  if (!reader) return null
  const dec = new TextDecoder()
  let buf = ''
  while (buf.length < 3_000_000) {
    const { value, done } = await reader.read()
    if (done) break
    buf += dec.decode(value, { stream: true })
    const vd = buf.indexOf('"videoDetails":{')
    if (vd >= 0 && !out.channelId) {
      const part = buf.slice(vd, vd + 20000)
      const ch = part.match(/"channelId":"(UC[\w-]{22})"/)
      const au = part.match(new RegExp(`"author":${JSON_STR}`))
      if (ch && au) {
        out.channelId = ch[1]
        out.author = JSON.parse(`"${au[1]}"`)
      }
    }
    if (wantCategory && !out.category) {
      const c = buf.match(new RegExp(`"category":${JSON_STR}`))
      const g = c ? null : buf.match(/itemprop="genre" content="([^"]+)"/)
      if (c) out.category = JSON.parse(`"${c[1]}"`)
      else if (g) out.category = unescapeHtml(g[1])
    }
    if (out.channelId && (out.category || !wantCategory)) break
  }
  reader.cancel().catch(() => {})
  return out.channelId || out.category ? out : null
}

/** Player request first, the watch page if that fails; one retry. */
async function metaOf(id: string): Promise<Meta | null> {
  for (let i = 0; i < 2; i++) {
    try {
      const m = (await fromPlayer(id).catch(() => null)) ?? (await fromPage(id, true))
      if (m) return m
    } catch {}
    await new Promise((r) => setTimeout(r, 600))
  }
  return null
}

// Videos come round again and again in recommendations: remember what we learned (up to 5000).
const STORE_KEY = 'ytMeta'
let loaded: Promise<void> | null = null
let saveTimer: number | undefined
function loadMeta(): Promise<void> {
  loaded ??= chrome.storage.local.get(STORE_KEY).then((r: any) => {
    for (const [id, m] of Object.entries((r?.[STORE_KEY] ?? {}) as Record<string, Meta>)) if (!meta.has(id)) meta.set(id, m)
  }).catch(() => {})
  return loaded!
}
function saveMeta() {
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    const entries = [...meta.entries()].slice(-5000)
    chrome.storage.local.set({ [STORE_KEY]: Object.fromEntries(entries) }).catch(() => {})
  }, 2000) as unknown as number
}

/** For the video you're watching (content.ts): its category, from memory or YouTube. */
export async function videoMeta(id: string): Promise<Meta | null> {
  await loadMeta()
  const have = meta.get(id)
  if (have?.category) return have
  const m = await metaOf(id)
  if (m) {
    meta.set(id, m)
    saveMeta()
  }
  return m
}

function queueMeta(ids: string[]) {
  void loadMeta()
  for (const id of ids) {
    const have = meta.get(id)
    if (id && (!have || (needCategory && !have.category && !catTried.has(id))) && !metaQueue.includes(id)) metaQueue.push(id)
  }
  pump()
}

function pump() {
  // Six at a time, at most 300 per page load (each is a ~7 KB request).
  while (metaBusy < 6 && metaQueue.length && metaFetches < 300) {
    const id = metaQueue.shift()!
    metaBusy++
    metaFetches++
    metaOf(id).then((m) => {
      // A failed read is left out, so the next page load tries again.
      if (m) {
        meta.set(id, m)
        saveMeta()
      }
      if (m && needCategory) catTried.add(id)
      metaBusy--
      schedule(30)
      pump()
    })
  }
}

// ---- The ✕ button and the page toast ----------------------------------------------------------

// YouTube enforces Trusted Types: no innerHTML anywhere here, only DOM calls.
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
  if (document.getElementById('gk-yt-style')) return
  const s = document.createElement('style')
  s.id = 'gk-yt-style'
  s.textContent = `
    .gk-hidden { display: none !important; }
    .gk-x { all: unset; box-sizing: border-box; display: inline-grid; place-items: center; flex: none; width: 18px; height: 18px; margin: 0 4px 0 0; border-radius: 50%; cursor: pointer; vertical-align: middle; color: var(--yt-spec-text-secondary, #606060); opacity: .75; }
    .gk-x:hover { opacity: 1; background: var(--yt-spec-badge-chip-background, rgba(0,0,0,.08)); color: #cc0000; }
    .gk-x:focus-visible { outline: 2px solid #3ea6ff; opacity: 1; }
    .gk-x svg { width: 14px; height: 14px; fill: currentColor; }
    .gk-x.big { width: 32px; height: 32px; margin: 0 4px 0 4px; align-self: center; }
    .gk-x.big svg { width: 20px; height: 20px; }
    #gk-toast { position: fixed; left: 24px; bottom: 24px; z-index: 2147483647; display: flex; align-items: center; gap: 16px; max-width: min(560px, calc(100vw - 48px)); padding: 12px 12px 12px 16px; border-radius: 8px; background: #303030; color: #fff; font: 400 14px/20px Roboto, Arial, sans-serif; box-shadow: 0 4px 16px rgba(0,0,0,.3); }
    #gk-toast span { flex: 1; min-width: 0; }
    #gk-toast button { all: unset; cursor: pointer; padding: 6px 10px; border-radius: 16px; color: #3ea6ff; font-weight: 500; }
    #gk-toast button:hover { background: rgba(62,166,255,.15); }
    /* Phone: a bigger ✕ whose touch area reaches 44 px without pushing the byline; the toast sits above YouTube's bottom bar. */
    @media (pointer: coarse) {
      .gk-x { position: relative; width: 24px; height: 24px; margin: 0 6px 0 0; opacity: .85; }
      .gk-x svg { width: 16px; height: 16px; }
      .gk-x::before { content: ''; position: absolute; inset: -10px; }
      .gk-x.big { width: 44px; height: 44px; }
      .gk-x.big::before { inset: 0; }
      .gk-x:hover { background: none; color: inherit; }
      #gk-toast { left: 8px; right: 8px; bottom: calc(64px + env(safe-area-inset-bottom, 0px)); max-width: none; }
      #gk-toast button { min-height: 44px; display: inline-flex; align-items: center; padding: 0 14px; }
    }
  `
  document.head.appendChild(s)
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

function ruleFor(c: Channel) {
  const value = c.handle || c.id || c.name
  return { field: 'ytChannel', op: 'equals', value, ...(c.name && c.name !== value ? { label: c.name } : {}) }
}

async function block(c: Channel) {
  const key = chKey(c)
  optimistic.add(key)
  schedule(0)
  const r = await chrome.runtime.sendMessage({ t: 'blockChannel', rule: ruleFor(c) }).catch(() => null)
  optimistic.delete(key)
  verdicts.clear()
  schedule(0)
  const who = c.name || c.handle || 'This channel'
  if (r?.ok) {
    toast(`Blocked ${who} in ${r.name}`, r.added ? {
      label: 'Undo',
      run: async () => {
        const u = await chrome.runtime.sendMessage({ t: 'addRule', setId: r.id, list: 'block', rule: r.rule, remove: true }).catch(() => null)
        verdicts.clear()
        schedule(0)
        toast(u?.ok ? `${who} is back` : "Couldn't undo. Remove it on the Gatekeeper dashboard.")
      },
    } : undefined)
  } else {
    const why = !r ? 'Gatekeeper is not responding. Reload the page and try again.'
      : r.error === 'signin' ? null
      : r.error === 'strict' ? 'Strict Mode is locked.'
      : /fetch|network|offline/i.test(String(r.error)) ? 'no connection. Try again in a moment.'
      : String(r.error)
    toast(why === null ? `Sign in to Gatekeeper (${WHERE}) to block channels.` : `Couldn't block ${who}: ${why}`)
  }
}

function makeX(info: CardInfo, big = false): HTMLButtonElement {
  const b = document.createElement('button')
  b.type = 'button'
  b.className = big ? 'gk-x big' : 'gk-x'
  b.appendChild(xIcon())
  const label = `Block ${info.ch.name || info.ch.handle || 'this channel'} (Gatekeeper)`
  b.title = label
  b.setAttribute('aria-label', label)
  return b
}

function placeX(card: Element, info: CardInfo) {
  const existing = card.querySelector<HTMLButtonElement>(':scope .gk-x')
  const label = `Block ${info.ch.name || info.ch.handle || 'this channel'} (Gatekeeper)`
  if (existing) {
    existing.title = label
    existing.setAttribute('aria-label', label)
    return
  }
  // Put it right before the channel name; the name's own box keeps the row's layout.
  const at = info.nameEl?.closest('ytd-channel-name') ?? info.nameEl
  if (!at || !at.parentElement || !shown(at) || card.matches('ytd-channel-renderer')) return
  at.parentElement.insertBefore(makeX(info), at)
}

const OWNER = 'ytd-watch-metadata ytd-video-owner-renderer, ytd-video-owner-renderer, ytm-slim-owner-renderer'

/** The channel under the video you're watching (on a phone, mobile YouTube's owner row). */
function ownerInfo(): CardInfo | null {
  const owner = document.querySelector(OWNER)
  if (!owner) return null
  const a = owner.querySelector<HTMLAnchorElement>('ytd-channel-name a, a[href^="/@"], a[href^="/channel/"]')
  if (!a) return null
  const p = pathOf(a)
  const name = text(owner.querySelector('ytd-channel-name #text, .slim-owner-channel-name, [class*="ChannelName"]'))
  return {
    ch: { name: name || text(a), handle: p.match(/^\/(@[^/?#]+)/)?.[1] ?? '', id: p.match(/^\/channel\/(UC[\w-]{20,})/)?.[1] ?? '' },
    get all() { return [this.ch] },
    video: '',
    title: '',
    nameEl: owner.querySelector('ytd-channel-name'),
  }
}

function placeOwnerX() {
  if (location.pathname !== '/watch') return
  const info = ownerInfo()
  const owner = document.querySelector(OWNER)
  if (!info || !owner) return
  const b = owner.querySelector<HTMLButtonElement>('.gk-x.big')
  if (b) {
    b.title = `Block ${info.ch.name || info.ch.handle} (Gatekeeper)`
    return
  }
  // Right after the name and subscriber count, before Join / Subscribe (on a phone, after the name link).
  const after = owner.querySelector('#upload-info') ?? (owner.matches('ytm-slim-owner-renderer') ? owner.querySelector('a[href^="/@"], a[href^="/channel/"]') : null)
  if (after) after.after(makeX(info, true))
  else owner.appendChild(makeX(info, true))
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
    await loadMeta()
    style()
    const cards = [...document.querySelectorAll(CARD)].filter((c) => !c.parentElement?.closest(CARD))
    const infos: { card: Element; info: CardInfo }[] = []
    for (const card of cards) {
      // One odd card (a new YouTube layout) must never stop the rest from being checked.
      try {
        const info = infoOf(card)
        if (!info) continue
        infos.push({ card, info })
        placeX(card, info)
      } catch {}
    }
    try {
      placeOwnerX()
    } catch {}
    if (needCategory) queueMeta(infos.map((x) => x.info.video))
    if (needChannels && needMeta.size) {
      queueMeta([...needMeta])
      needMeta.clear()
    }
    await ask(infos.map((x) => x.info))
    for (const { card, info } of infos) {
      const hide = info.all.some((c) => optimistic.has(chKey(c))) || verdicts.get(subjectKey(info)) === true
      // The outer wrapper (a grid cell) hides too, so no empty slot is left.
      const box = card.closest(CELL) ?? card
      box.classList.toggle('gk-hidden', hide)
    }
  } finally {
    running = false
  }
}

/**
 * Clicks on a ✕ are caught on the window before YouTube sees them: a card opens its video on
 * pointer and mouse events, not only on click, and some of its handlers run in the capture phase.
 */
function catchX() {
  const swallow = (e: Event) => {
    const b = (e.target as Element | null)?.closest?.('.gk-x')
    if (!b) return
    e.stopImmediatePropagation()
    if (e.cancelable) e.preventDefault()
    if (e.type !== 'click') return
    const card = b.closest(CARD) ?? b.closest('ytd-video-owner-renderer, ytm-slim-owner-renderer')
    const now = card ? (card.matches('ytd-video-owner-renderer, ytm-slim-owner-renderer') ? ownerInfo() : infoOf(card)) : null
    if (now) block(now.ch)
  }
  for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'auxclick', 'dblclick', 'touchstart', 'touchend', 'contextmenu'])
    window.addEventListener(ev, swallow, { capture: true, passive: false })
  // Keyboard: Enter / Space on a focused ✕.
  window.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && (e.target as Element | null)?.closest?.('.gk-x')) {
      e.stopImmediatePropagation()
      e.preventDefault()
      ;(e.target as HTMLElement).click()
    }
  }, true)
}

export function initYouTube() {
  catchX()
  schedule(0)
  new MutationObserver(() => schedule()).observe(document.documentElement, { childList: true, subtree: true })
  document.addEventListener('yt-navigate-finish', () => {
    metaFetches = 0
    schedule(100)
  })
  // Profiles synced, or allowance used up: decide again.
  chrome.storage.onChanged.addListener((changes: Record<string, unknown>, area: string) => {
    if (area === 'local' && (changes.sets || changes.usage)) {
      verdicts.clear()
      schedule(100)
    }
  })
}

