/**
 * Gatekeeper extension background: tracks time on sites, enforces block sets, and syncs with
 * Supabase. Works offline: everything is kept in storage.local and sent when back online.
 * Runs as a service worker in Chrome and an event page in Firefox; neither keeps memory, so all
 * state lives in storage and every handler runs through one queue.
 *
 * Firefox for Android runs this same file. It has no windows, so the tab in front is simply the
 * active tab, and since nothing says when Firefox itself leaves the screen (another app, screen
 * off), the page reports that instead (content.ts sends 'vis').
 */
import * as sb from '../../shared/sbrest'
import type { BlockSet, StrictSettings } from '../../shared/model'
import type { Distractions } from '../../shared/declutter'
import { describeRule, domainOf, ruleMatches, sameRule, type Rule, type Subject } from '../../shared/rules'
import { evaluate, pruneUsage, setMatches, setStatus, usageKey } from './engine'
import { adultOn, adultPart, adultVerdict, safeSearchUrl } from '../../shared/adult'
import { DEFAULT_BLOCK_CONFIG, normalizeBlockConfig } from '../../shared/model'
import { computerLocked, nextHeld, type Held, type StrictComputerRow } from '../../shared/strictHold'
import { forDevice } from '../../shared/profiles'
import { addQuick, quickMatch, removeQuick, untilTomorrow, type QuickBlock } from '../../shared/quickBlocks'
import { allowOnlyBlocked, countWords, pruneCounts, registerOpen, registerScroll, scrollItemOf, scrollsBlocked, scrollsCounted, scrollsLeft, stillIn, type CountHit } from '../../shared/limits'

declare const chrome: any

const BROWSER = detectBrowser()
/** Firefox for Android: no `windows` API, one screen, tabs only. */
const PHONE = !chrome.windows
const VERSION: string = chrome.runtime.getManifest().version_name ?? chrome.runtime.getManifest().version
const BLOCK_PAGE = chrome.runtime.getURL('block.html')
const TICK_MIN = 0.5
const IDLE_S = 60
/** How long a playing tab may go quiet and still count while you don't touch anything. */
const QUIET_GAP_MS = 90_000
// Block sets refresh every minute; the dashboard and the popup also ask for an immediate refresh.
const SETS_EVERY_MS = 60_000

interface Seg {
  tabId: number
  url: string
  domain: string
  title: string
  start: number
  /** Last time this segment was known to be live, for sleep detection. */
  beat: number
}

interface Ev {
  id: string
  domain: string
  title: string
  url: string
  start: number
  end: number
  /** YouTube: the channel ("Name\n@handle\nUC…") and video category, for per-channel reports. */
  ch?: string
  cat?: string
}

interface PageInfo {
  url: string
  title?: string
  page?: string
  ytChannel?: string
  ytCategory?: string
  /** Reddit post pages: the post's community and author ("r/x\nu/y"). */
  reddit?: string
  /** Block adult content (only sent while it's on; the text is checked, never stored). */
  adultText?: string
  adultLabel?: boolean
  nsfw?: boolean
}

interface State {
  session?: sb.Session | null
  deviceId?: string
  /** The computer this browser is on (devices.parent_id): a profile for that computer covers it. */
  parentId?: string | null
  registered?: boolean
  sets?: BlockSet[]
  setsAt?: number
  usage?: Record<string, number>
  queue?: Record<string, Ev>
  last?: Ev | null
  seg?: Seg | null
  idle?: boolean
  /** The last time a tab was heard playing (Build 28): a quiet moment between videos isn't you leaving. */
  audibleAt?: { tabId: number; at: number }
  /** Screen locked: nothing counts, not even a playing video. */
  locked?: boolean
  focusedWindow?: number
  lastTick?: number
  today?: { day: string; sites: Record<string, number> }
  pages?: Record<string, PageInfo>
  syncedAt?: number
  syncError?: string | null
  appearance?: { theme?: string; accent?: string } | null
  /** The old account-wide Strict Mode: it still counts wherever it is on. */
  strict?: StrictSettings | null
  /** Each computer's own Strict Mode (strict_computers). This browser follows its computer's, or its own when it isn't on one. */
  strictPcs?: StrictComputerRow[]
  /** Locked: what this browser blocks with, taking only stricter changes from the account (shared/strictHold.ts). Null while it isn't. */
  held?: Held | null
  /** Hide distractions on YouTube/Instagram (from the dashboard); declutter.ts reads it. */
  distractions?: Distractions
  /** Quick Strict on the block page: the last length picked, in minutes. */
  quickMinutes?: number
  /** Opens a day and Scrolls a day, per profile and period ("id#opens@start"), see shared/limits. */
  counts?: Record<string, number>
  /** When each profile with an opens limit was last in front (ms), so a quick look away isn't a new open. */
  lastIn?: Record<string, number>
  /** Posts, Reels and Shorts already counted today (each counts once a day). */
  seen?: { day: string; ids: string[] }
  /** Quick blocks from any device (settings.quick_blocks). */
  quick?: QuickBlock[]
  /** The account's day start (minutes after midnight), for "Until tomorrow". */
  dayStart?: number
  /** Sites the flow timer is never shown on ("Hide on this site"). */
  flowHidden?: string[]
  /** Phone: tabs whose page said it's off screen (Firefox in the background, screen off, another tab). */
  hiddenTabs?: Record<string, true>
  /** The last website tab that was in front, for the popup when it opens as a tab of its own. */
  frontWeb?: number
}

// ---- helpers ---------------------------------------------------------------------------------

/** The computer whose Strict Mode this browser follows: the one it is on, or itself. */
const machineOf = (st: State) => st.parentId ?? st.deviceId ?? null
/** Locked here: while it is, this extension can't be signed out and its blocks only get stricter. */
const isLocked = (st: State) => computerLocked(st.strictPcs, machineOf(st), st.strict)
/** A running Quick Strict's end on this computer (or the old one for every computer). */
function quickUntilOf(st: State, now = Date.now()): number | null {
  const own = (st.strictPcs ?? []).find((r) => r.device_id === machineOf(st))?.strict
  const u = Math.max(st.strict?.quickUntil ?? 0, own?.quickUntil ?? 0)
  return u > now ? u : null
}

/**
 * Which browser this is. Chromium browsers share one extension build, so ask the browser's brand
 * list: Chrome, Edge, Brave and Opera name themselves; others (Vivaldi, Arc…) show up as Chromium.
 * The `app` value matches the PC window it belongs to, so reports don't count browser time twice.
 */
function detectBrowser(): { kind: 'chrome' | 'firefox' | 'edge'; app: string; name: string } {
  if (chrome.runtime.getURL('').startsWith('moz-extension:')) return { kind: 'firefox', app: 'firefox', name: 'Firefox' }
  const nav = navigator as any
  const brands: string[] = (nav.userAgentData?.brands ?? []).map((b: any) => String(b.brand))
  const has = (s: string) => brands.some((b) => b.includes(s))
  if (has('Microsoft Edge') || /Edg\//.test(navigator.userAgent)) return { kind: 'edge', app: 'msedge', name: 'Edge' }
  if (has('Brave') || nav.brave) return { kind: 'chrome', app: 'brave', name: 'Brave' }
  if (has('Opera') || /OPR\//.test(navigator.userAgent)) return { kind: 'chrome', app: 'opera', name: 'Opera' }
  if (has('Google Chrome') || !brands.length) return { kind: 'chrome', app: 'chrome', name: 'Chrome' }
  return { kind: 'chrome', app: 'chromium', name: 'Chromium browser' }
}

function osName(): string {
  const ua = navigator.userAgent
  if (/Windows/.test(ua)) return 'Windows'
  if (/Android/.test(ua)) return 'Android'
  if (/CrOS/.test(ua)) return 'ChromeOS'
  if (/Linux/.test(ua)) return 'Linux'
  return 'computer'
}

function localDay(t = Date.now()): string {
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const trackable = (url?: string) => !!url && /^https?:\/\//.test(url)

async function load(): Promise<State> {
  return chrome.storage.local.get(null)
}

async function save(s: Partial<State>): Promise<void> {
  await chrome.storage.local.set(s)
}

/** Runs tasks one at a time so storage read-modify-write never races. */
let chain: Promise<unknown> = Promise.resolve()
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const next = chain.then(fn, fn)
  chain = next.catch(() => {})
  return next
}

function subjectFor(url: string, title: string | undefined, info: PageInfo | undefined): Subject {
  const same = info && info.url === url
  return {
    url,
    domain: domainOf(url),
    title: (same && info.title) || title || '',
    page: same ? info.page : undefined,
    ytChannel: same ? info.ytChannel : undefined,
    ytCategory: same ? info.ytCategory : undefined,
    reddit: same ? info.reddit : undefined,
  }
}

// ---- time tracking ---------------------------------------------------------------------------

/** Adds `seconds` on `seg` to the event log, the per-site totals and block-set allowances. */
function credit(st: State, seg: Seg, from: number, to: number, countSets: boolean) {
  const secs = Math.round((to - from) / 1000)
  if (secs <= 0) return
  const queue = (st.queue ??= {})
  const subject = subjectFor(seg.url, seg.title, st.pages?.[seg.tabId])
  const ch = subject.ytChannel || undefined
  const cat = subject.ytCategory || undefined
  let last = st.last
  if (last && last.domain === seg.domain && last.title === seg.title && from - last.end < 5000 && (!last.ch || !ch || last.ch === ch)) {
    last.end = to
  } else {
    last = { id: sb.uuid(), domain: seg.domain, title: seg.title, url: seg.url, start: from, end: to }
  }
  // The page reports its channel a moment after loading: fill it in when it arrives.
  if (ch && (!last.ch || ch.length > last.ch.length)) last.ch = ch
  if (cat) last.cat = cat
  st.last = last
  queue[last.id] = { ...last }

  const day = localDay(from)
  if (!st.today || st.today.day !== day) st.today = { day, sites: {} }
  st.today.sites[seg.domain] = (st.today.sites[seg.domain] ?? 0) + secs

  if (countSets) {
    const s = subject
    const now = new Date(to)
    const usage = (st.usage ??= {})
    for (const set of st.sets ?? []) {
      if (!setMatches(set, s)) continue
      const c = normalizeBlockConfig(set.config)
      const k = usageKey(set.id, c.resetMinute, now)
      usage[k] = (usage[k] ?? 0) + secs
    }
  }
}

/** Closes the current segment (crediting its time) and opens one for the focused active tab. */
async function retrack(st: State, now = Date.now()) {
  const seg = st.seg
  if (seg) {
    // If the computer slept, stop counting at the last heartbeat.
    const end = now - seg.beat > TICK_MIN * 60_000 * 3 ? seg.beat : now
    credit(st, seg, seg.start, end, true)
    st.seg = null
  }
  if (st.locked) return
  const tab = await frontTab()
  if (!tab || tab.incognito || !trackable(tab.url)) return
  // Phone: Firefox isn't on screen (another app, screen off), so nothing in it counts as in front.
  if (PHONE && st.hiddenTabs?.[tab.id]) return
  // No input for a while: still counts if the tab in front is playing (a video you're watching),
  // or played moments ago (the gap between two videos, a silent ad).
  if (tab.audible) {
    st.audibleAt = { tabId: tab.id, at: now }
    await save({ audibleAt: st.audibleAt })
  }
  const heard = st.audibleAt?.tabId === tab.id && now - st.audibleAt.at < QUIET_GAP_MS
  if (st.idle && !tab.audible && !heard) return
  st.seg = { tabId: tab.id, url: tab.url, domain: domainOf(tab.url), title: tab.title ?? '', start: now, beat: now }
  // Opens a day: coming to one of a profile's sites after more than a minute away is an open.
  if (st.sets?.length) {
    const hit = registerOpen(st.sets, subjectFor(tab.url, tab.title, st.pages?.[tab.id]), (st.counts ??= {}), (st.lastIn ??= {}), new Date(now))
    await save({ counts: st.counts, lastIn: st.lastIn })
    if (hit) {
      st.seg = null
      await blockForCount(st, tab.id, tab.url, hit)
      return
    }
  }
  if (st.frontWeb !== tab.id) {
    st.frontWeb = tab.id
    await save({ frontWeb: tab.id })
  }
}

/**
 * The tab you're looking at: the focused window's active tab on a computer; on a phone (no
 * windows) the active tab, the most recently used if Firefox reports more than one.
 */
async function frontTab(): Promise<any | null> {
  try {
    if (PHONE) {
      const tabs: any[] = await chrome.tabs.query({ active: true })
      return tabs.sort((a, b) => (b.lastAccessed ?? 0) - (a.lastAccessed ?? 0))[0] ?? null
    }
    const win = await chrome.windows.getLastFocused({ populate: false })
    if (!win || !win.focused || win.type === 'devtools') return null
    const [tab] = await chrome.tabs.query({ active: true, windowId: win.id })
    return tab ?? null
  } catch {
    return null
  }
}

async function track(now = Date.now()) {
  const st = await load()
  await retrack(st, now)
  await save({ seg: st.seg, last: st.last, queue: st.queue, today: st.today, usage: st.usage })
  if (st.seg) await enforceTab(st, st.seg.tabId, st.seg.url, st.seg.title)
}

/** Background tabs still count for block sets that don't require activity. */
async function creditPassive(st: State, from: number, to: number) {
  const passive = (st.sets ?? []).filter((s) => s.enabled && !normalizeBlockConfig(s.config).activeOnly)
  if (passive.length === 0 || to <= from) return
  const tabs = await chrome.tabs.query({}).catch(() => [])
  const now = new Date(to)
  const secs = Math.round((to - from) / 1000)
  const counted = new Set<string>()
  for (const tab of tabs) {
    if (!(tab.active || tab.audible) || tab.incognito || !trackable(tab.url)) continue
    if (!st.idle && st.seg?.tabId === tab.id) continue // already counted as active time
    const s = subjectFor(tab.url, tab.title, st.pages?.[tab.id])
    for (const set of passive) {
      if (counted.has(set.id) || !setMatches(set, s)) continue
      counted.add(set.id)
      const k = usageKey(set.id, normalizeBlockConfig(set.config).resetMinute, now)
      st.usage![k] = (st.usage![k] ?? 0) + secs
    }
  }
}

// ---- blocking --------------------------------------------------------------------------------

/**
 * Block adult content: the address, title and, from the page itself, its adult label, Reddit's
 * NSFW mark and its words. True when the tab was sent to the block page.
 */
async function enforceAdult(st: State, tabId: number, url: string, title?: string, page?: PageInfo): Promise<boolean> {
  if (!adultOn(st.distractions) || !/^https?:/.test(url)) return false
  const p = page && page.url === url ? page : undefined
  const v = adultVerdict({ url, title: title ?? p?.title, text: p?.adultText, labeled: !!p?.adultLabel, nsfw: !!p?.nsfw && adultPart(st.distractions, 'redditNsfw') })
  if (!v.block) return false
  const target = `${BLOCK_PAGE}?a=${v.why}&t=${encodeURIComponent(v.term ?? '')}&u=${encodeURIComponent(url)}`
  await chrome.tabs.update(tabId, { url: target }).catch(() => {})
  return true
}

/** SafeSearch on Google, Bing, DuckDuckGo…: the same search again with it forced on. */
async function enforceSafeSearch(st: State, tabId: number, url: string): Promise<boolean> {
  if (!adultPart(st.distractions, 'safeSearch')) return false
  const safe = safeSearchUrl(url)
  if (!safe) return false
  await chrome.tabs.update(tabId, { url: safe }).catch(() => {})
  return true
}

async function enforceTab(st: State, tabId: number, url: string, title?: string) {
  if (await enforceSafeSearch(st, tabId, url)) return
  if (await enforceAdult(st, tabId, url, title, st.pages?.[tabId])) return
  if (!trackable(url)) return
  // Blocked for now (a quick block from any device), never the dashboard itself.
  const q = url.startsWith(sb.WEB_APP_URL) ? null : quickMatch(st.quick, { url, domain: domainOf(url) })
  if (q) {
    await chrome.tabs.update(tabId, { url: `${BLOCK_PAGE}?u=${encodeURIComponent(url)}&k=quick&w=${q.until}&q=${encodeURIComponent(q.id)}` }).catch(() => {})
    void reportBlock(st, url, 'Blocked for now', q.name)
    return
  }
  if (!st.sets?.length) return
  const subject = subjectFor(url, title, st.pages?.[tabId])
  const verdicts = evaluate(st.sets, subject, st.usage ?? {}, new Date())
  const hit = verdicts.find((v) => v.blocked)
  if (!hit) {
    // Scrolls a day used up, or a profile that only allows its own sites (never Gatekeeper itself).
    const now = new Date()
    const count = scrollsBlocked(st.sets, subject, st.counts ?? {}, now) ?? (url.startsWith(sb.WEB_APP_URL) ? null : allowOnlyBlocked(st.sets, subject, now))
    if (count) await blockForCount(st, tabId, url, count)
    return
  }
  // Which rule caught it, for the block page's "why".
  const rule = normalizeBlockConfig(hit.set.config).block.find((r) => ruleMatches(r, subject))
  const target = `${BLOCK_PAGE}?s=${encodeURIComponent(hit.set.id)}&u=${encodeURIComponent(url)}${rule ? `&r=${encodeURIComponent(describeRule(rule))}` : ''}`
  await chrome.tabs.update(tabId, { url: target }).catch(() => {})
  void reportBlock(st, url, hit.set.name, rule ? describeRule(rule) : null)
}

/** The block page for a count limit: the profile, which limit, and when it opens again. */
async function blockForCount(st: State, tabId: number, url: string, hit: CountHit) {
  const why = countWords(hit)
  const target = `${BLOCK_PAGE}?s=${encodeURIComponent(hit.set.id)}&u=${encodeURIComponent(url)}&r=${encodeURIComponent(why)}&k=${hit.kind}&w=${hit.until ?? ''}`
  await chrome.tabs.update(tabId, { url: target }).catch(() => {})
  void reportBlock(st, url, hit.set.name, why)
}

/** One post, Reel or Short reached the screen: counted once a day, then the tab is checked again. */
async function countScroll(st: State, tabId: number, url: string, item: string) {
  const day = localDay()
  const seen = st.seen?.day === day ? st.seen : { day, ids: [] }
  if (seen.ids.includes(item)) return
  const page = st.pages?.[tabId]
  if (!registerScroll(st.sets ?? [], subjectFor(url, page?.title, page), (st.counts ??= {}), new Date())) return
  seen.ids = [...seen.ids, item].slice(-5000)
  st.seen = seen
  await save({ counts: st.counts, seen })
  await enforceTab(st, tabId, url, page?.title)
}

/** Each block page shown goes to your account: Blocked on the dashboard, your partners' notices (Build 37). */
async function reportBlock(st: State, url: string, profile: string, why: string | null) {
  const s = await session(st).catch(() => null)
  if (!s || !st.deviceId) return
  let host = ''
  try { host = new URL(url).hostname.replace(/^www\./, '') } catch { /* not an address */ }
  await sb.upsert(s.access_token, 'block_events', [{
    id: sb.uuid(), user_id: s.user.id, device_id: st.deviceId, client_id: null, at: new Date().toISOString(),
    kind: 'site', what: why ?? host, app: host, app_name: host, profile,
  }]).catch(() => {})
}

async function enforceAll(st: State) {
  const tabs = await chrome.tabs.query({}).catch(() => [])
  for (const t of tabs) if (trackable(t.url)) await enforceTab(st, t.id, t.url, t.title)
}

// ---- sync ------------------------------------------------------------------------------------

async function session(st: State): Promise<sb.Session | null> {
  if (!st.session) return null
  try {
    const s = await sb.fresh(st.session)
    if (s !== st.session) {
      st.session = s
      await save({ session: s })
    }
    return s
  } catch (e) {
    if (e instanceof sb.SbError && e.status >= 400 && e.status < 500) {
      st.session = null
      await save({ session: null })
    }
    return null
  }
}

async function register(st: State, s: sb.Session) {
  const id = st.deviceId!
  if (!st.registered) {
    const existing = await sb.select(s.access_token, 'devices', `select=id&id=eq.${id}`)
    if (existing.length === 0) {
      await sb.upsert(s.access_token, 'devices', [
        { id, user_id: s.user.id, kind: BROWSER.kind, name: `${BROWSER.name} on ${osName()}`, platform: osName(), app_version: VERSION, last_seen_at: new Date().toISOString() },
      ])
    }
    st.registered = true
    await save({ registered: true })
  } else {
    // A newer install of this browser on this computer took over (merge_browser_devices): use its id,
    // so one browser stays one device on the dashboard.
    const [row] = await sb.select<{ meta: { merged_into?: string } | null; parent_id: string | null }>(s.access_token, 'devices', `select=meta,parent_id&id=eq.${id}`)
    if ((row?.parent_id ?? null) !== (st.parentId ?? null)) { st.parentId = row?.parent_id ?? null; await save({ parentId: st.parentId }) }
    const to = row?.meta?.merged_into
    if (to && to !== id) {
      st.deviceId = to
      await save({ deviceId: to })
      return register(st, s)
    }
  }
  await sb.patch(s.access_token, 'devices', `id=eq.${st.deviceId}`, { last_seen_at: new Date().toISOString(), app_version: VERSION })
}

async function sync(force = false) {
  const st = await load()
  const s = await session(st)
  if (!s) return
  try {
    await register(st, s)
    if (force || !st.setsAt || Date.now() - st.setsAt > SETS_EVERY_MS) {
      // A profile meant for other devices only counts as off in this browser.
      const fresh = forDevice(await sb.select<BlockSet>(s.access_token, 'block_sets', 'select=id,name,enabled,position,config,updated_at&order=position'), [st.deviceId, st.parentId])
      const [prefs] = await sb.select<{ appearance: unknown; strict: StrictSettings | null; distractions: Distractions | null; quick_blocks: QuickBlock[] | null; day_start_minute: number | null }>(s.access_token, 'settings', 'select=appearance,strict,distractions,quick_blocks,day_start_minute').catch(() => [])
      // This computer's own Strict Mode; the last copy when it can't be read.
      const pcs = await sb.select<StrictComputerRow>(s.access_token, 'strict_computers', 'select=device_id,strict').catch(() => st.strictPcs ?? [])
      if (prefs) st.strict = prefs.strict ?? null
      st.strictPcs = pcs
      // Locked: every block it had stays and only stricter changes come in, so another device can't loosen it.
      const before: Held = { sets: st.sets ?? [], quick: st.quick ?? [], distractions: st.distractions ?? {} }
      const held = nextHeld(isLocked(st), st.held, before, { sets: fresh, quick: prefs ? prefs.quick_blocks ?? [] : st.quick ?? [], distractions: prefs ? prefs.distractions ?? {} : st.distractions ?? {} })
      const sets = held?.sets ?? fresh
      st.sets = sets
      const st2: Partial<State> = { sets, setsAt: Date.now(), strictPcs: pcs, held }
      if (prefs) {
        st2.quick = st.quick = held?.quick ?? prefs.quick_blocks ?? []
        st2.dayStart = prefs.day_start_minute ?? 0
      }
      if (prefs?.appearance) st2.appearance = prefs.appearance as State['appearance']
      if (prefs) st2.strict = prefs.strict ?? null
      // Only rewrite when it changed, so YouTube/Instagram tabs don't redo their work every minute.
      const distractions = held?.distractions ?? prefs?.distractions ?? {}
      if (prefs && JSON.stringify(distractions) !== JSON.stringify(st.distractions ?? {})) st2.distractions = distractions
      await save(st2)
      await enforceAll(st)
    }
    const evs = Object.values(st.queue ?? {})
    for (let i = 0; i < evs.length; i += 200) {
      const batch = evs.slice(i, i + 200)
      const rows = batch.map((e) => ({
        id: e.id,
        user_id: s.user.id,
        device_id: st.deviceId,
        source: 'web',
        app: BROWSER.app,
        app_name: BROWSER.name,
        domain: e.domain,
        title: e.title.slice(0, 300),
        url: e.url.split('#')[0].slice(0, 600),
        yt_channel: e.ch ? e.ch.slice(0, 300) : null,
        yt_category: e.cat ? e.cat.slice(0, 100) : null,
        started_at: new Date(e.start).toISOString(),
        duration_s: Math.min(86400, Math.max(0, Math.round((e.end - e.start) / 1000))),
      }))
      try {
        await sb.upsert(s.access_token, 'usage_events', rows)
      } catch (e) {
        // The device was removed on the web: register again next time.
        if (e instanceof sb.SbError && e.status === 409) await save({ registered: false })
        throw e
      }
      // Remove what was sent, unless it grew meanwhile.
      const cur = await load()
      const q = cur.queue ?? {}
      for (const e of batch) if (q[e.id] && q[e.id].end === e.end) delete q[e.id]
      await save({ queue: q })
    }
    await save({ syncedAt: Date.now(), syncError: null })
  } catch (e: any) {
    await save({ syncError: String(e?.message ?? e) })
  }
}

// ---- tick ------------------------------------------------------------------------------------

async function tick() {
  const st = await load()
  const now = Date.now()
  const prev = st.lastTick ?? now
  // Checkpoint the current segment so a crash or sleep loses at most one tick.
  if (st.seg) {
    if (now - st.seg.beat > TICK_MIN * 60_000 * 3 || st.idle) {
      await retrack(st, now) // slept: close at the last beat and start over; idle: keep only while playing
    } else {
      credit(st, st.seg, st.seg.start, now, true)
      st.seg.start = now
      st.seg.beat = now
      stillIn(st.sets ?? [], subjectFor(st.seg.url, st.seg.title, st.pages?.[st.seg.tabId]), (st.lastIn ??= {}), new Date(now))
    }
  } else if (!st.locked) {
    await retrack(st, now)
  }
  if (now - prev < 3 * 60_000) await creditPassive(st, prev, now)
  st.usage = pruneUsage(st.usage ?? {}, now)
  st.counts = pruneCounts(st.counts ?? {}, now)
  await save({ seg: st.seg, last: st.last, queue: st.queue, today: st.today, usage: st.usage, counts: st.counts, lastIn: st.lastIn, lastTick: now })
  await enforceAll(st)
}

// ---- setup and events ------------------------------------------------------------------------

async function init() {
  const st = await load()
  const patch: Partial<State> = {}
  if (!st.deviceId) patch.deviceId = sb.uuid()
  if (!st.queue) patch.queue = {}
  if (!st.usage) patch.usage = {}
  if (Object.keys(patch).length) await save(patch)
  chrome.idle?.setDetectionInterval(IDLE_S)
  const alarm = await chrome.alarms.get('tick')
  if (!alarm) chrome.alarms.create('tick', { periodInMinutes: TICK_MIN })
}

chrome.runtime.onInstalled.addListener(() => serial(init))
chrome.runtime.onStartup.addListener(() => serial(init))

chrome.alarms.onAlarm.addListener((a: any) => {
  if (a.name !== 'tick') return
  serial(tick).then(() => serial(() => sync(false)))
})

chrome.tabs.onActivated.addListener(() => serial(() => track()))
chrome.windows?.onFocusChanged.addListener(() => serial(() => track()))
chrome.tabs.onUpdated.addListener((tabId: number, change: any, tab: any) => {
  if (!change.url && !change.title && change.status !== 'complete') return
  serial(async () => {
    const st = await load()
    if (st.seg?.tabId === tabId && (tab.url !== st.seg.url || (tab.title ?? '') !== st.seg.title)) {
      await retrack(st)
      await save({ seg: st.seg, last: st.last, queue: st.queue, today: st.today, usage: st.usage })
    }
    if (change.url || change.title) await enforceTab(st, tabId, tab.url, tab.title)
  })
})
chrome.tabs.onRemoved.addListener((tabId: number) =>
  serial(async () => {
    const st = await load()
    if (st.pages?.[tabId]) {
      delete st.pages[tabId]
      await save({ pages: st.pages })
    }
    if (st.hiddenTabs?.[tabId]) {
      delete st.hiddenTabs[tabId]
      await save({ hiddenTabs: st.hiddenTabs })
    }
    if (st.seg?.tabId === tabId) await track()
  }),
)
chrome.idle?.onStateChanged.addListener((state: string) =>
  serial(async () => {
    const st = await load()
    st.idle = state !== 'active'
    st.locked = state === 'locked'
    await retrack(st)
    await save({ idle: st.idle, locked: st.locked, seg: st.seg, last: st.last, queue: st.queue, today: st.today, usage: st.usage })
  }),
)

// Block before the page even loads when the URL alone decides it.
chrome.webNavigation.onBeforeNavigate.addListener((d: any) => {
  if (d.frameId !== 0) return
  serial(async () => enforceTab(await load(), d.tabId, d.url))
})

/**
 * Adds one rule to a browser profile from the popup ("Block this channel"), or makes a new profile
 * with it. Reads the profile fresh first so an edit made on the dashboard isn't overwritten.
 */
async function addRule(msg: { setId?: string; newName?: string; list: 'block' | 'allow'; rule: Rule; remove?: boolean }) {
  const st = await load()
  const s = await session(st)
  if (!s) return { error: 'Sign in first.' }
  try {
    let id = msg.setId
    if (!id) {
      id = crypto.randomUUID()
      const position = Math.max(-1, ...(st.sets ?? []).map((x) => x.position ?? 0)) + 1
      await sb.upsert(s.access_token, 'block_sets', [
        { id, user_id: s.user.id, name: msg.newName || 'Blocked from the browser', enabled: true, position, config: { ...DEFAULT_BLOCK_CONFIG, [msg.list]: [msg.rule] } },
      ])
    } else {
      const [set] = await sb.select<BlockSet>(s.access_token, 'block_sets', `select=id,config&id=eq.${encodeURIComponent(id)}`)
      if (!set) return { error: 'That profile was deleted. Pick another one.' }
      const c = normalizeBlockConfig(set.config)
      const list = c[msg.list] ?? []
      const has = list.some((r) => sameRule(r, msg.rule))
      if (msg.remove ? !has : has) return { ok: true, id, added: false }
      const next = msg.remove ? list.filter((r) => !sameRule(r, msg.rule)) : [...list, msg.rule]
      await sb.patch(s.access_token, 'block_sets', `id=eq.${encodeURIComponent(id)}`, { config: { ...set.config, [msg.list]: next } })
    }
    await sync(true)
    return { ok: true, id, added: true }
  } catch (e: any) {
    const m = String(e?.message ?? e)
    if (/strict mode/i.test(m)) return { error: 'strict' }
    return { error: m }
  }
}

/**
 * The ✕ beside a YouTube channel or a Reddit community/user: adds it to the profile that already
 * blocks the most of that kind (your channel list, your Reddit list), else the one last opened in
 * the popup, else the first, else a new one.
 */
async function blockChannel(rule: Rule) {
  const st = await load()
  if (!st.session) return { error: 'signin' }
  const sets = st.sets ?? []
  const kind = (s: BlockSet) => normalizeBlockConfig(s.config).block.filter((r) => r.field === rule.field).length
  const saved = (await chrome.storage.local.get('popupTarget')).popupTarget
  const byCount = sets.filter((s) => s.enabled && kind(s) > 0).sort((a, b) => kind(b) - kind(a))[0]
  const target = byCount ?? sets.find((s) => s.id === saved) ?? sets[0]
  const newName = rule.field === 'reddit' ? 'Reddit' : 'YouTube channels'
  const r: any = await addRule(target ? { setId: target.id, list: 'block', rule } : { newName, list: 'block', rule })
  if (r?.error) return r
  return { ...r, rule, name: target?.name ?? newName }
}

/** Hides a card only for rules about that video (channel, title, category, its address), not "all of youtube.com". */
function cardRelevant(set: BlockSet, s: Subject): boolean {
  const c = normalizeBlockConfig(set.config)
  return c.block.some((r) => ruleMatches(r, s) && !(r.field === 'domain' && !(r.and ?? []).length))
}

function needsYtCategory(sets: BlockSet[] | undefined): boolean {
  const uses = (r: any): boolean => r.field === 'ytCategory' || r.field === 'any' || (r.and ?? []).some(uses)
  return (sets ?? []).some((s) => s.enabled && [...(s.config?.block ?? []), ...(s.config?.allow ?? [])].some(uses))
}

chrome.runtime.onMessage.addListener((msg: any, sender: any, reply: (r: any) => void) => {
  const run = async () => {
    switch (msg?.t) {
      case 'page': {
        const tabId = sender.tab?.id
        if (tabId == null) return { needYtCategory: false }
        // Adult content is checked in private windows too, and its page text is never kept.
        const { adultText: _text, ...kept } = msg.info as PageInfo
        if (sender.tab.incognito) {
          await enforceAdult(await load(), tabId, msg.info.url, msg.info.title, msg.info)
          return { needYtCategory: false }
        }
        const st = await load()
        if (await enforceAdult(st, tabId, msg.info.url, msg.info.title, msg.info)) return { needYtCategory: false }
        st.pages = { ...(st.pages ?? {}), [tabId]: { ...kept } }
        await save({ pages: st.pages })
        const seg = st.seg
        if (seg && seg.tabId === tabId && msg.info.title && msg.info.title !== seg.title && msg.info.url === seg.url) {
          await retrack(st)
          await save({ seg: st.seg, last: st.last, queue: st.queue, today: st.today, usage: st.usage })
        }
        const item = scrollItemOf(msg.info.url)
        if (item) await countScroll(st, tabId, msg.info.url, item)
        await enforceTab(st, tabId, msg.info.url, msg.info.title)
        const page = st.pages?.[tabId]
        return { needYtCategory: needsYtCategory(st.sets), countFeed: scrollsCounted(st.sets ?? [], subjectFor(msg.info.url, page?.title, page), new Date()) }
      }
      case 'vis': {
        // Phone: the page went off screen or came back (Firefox to the background, screen off, tab switch).
        const tabId = sender.tab?.id
        if (tabId == null) return null
        const st = await load()
        const hidden = { ...(st.hiddenTabs ?? {}) }
        if (msg.hidden) hidden[tabId] = true
        else delete hidden[tabId]
        st.hiddenTabs = hidden
        await retrack(st)
        await save({ hiddenTabs: hidden, seg: st.seg, last: st.last, queue: st.queue, today: st.today, usage: st.usage })
        return null
      }
      case 'flow': {
        // The flow timer on a page: what's left of the closest daily allowance that applies to it now
        // (none: no chip). Hidden on sites you chose; never on the dashboard.
        const tabId = sender.tab?.id
        if (tabId == null || sender.tab.incognito) return null
        const st = await load()
        const url: string = msg.url
        let site = ''
        try { site = new URL(url).hostname.replace(/^www\./, '') } catch { return null }
        if ((st.flowHidden ?? []).includes(site) || url.startsWith(sb.WEB_APP_URL)) return null
        const page = st.pages?.[tabId]
        const subj = subjectFor(url, page?.title, page)
        const v = evaluate(st.sets ?? [], subj, st.usage ?? {}, new Date()).filter((x) => x.allowS > 0 && !x.blocked)
        // Scrolls a day: what's left, next to the time (or alone where only scrolls are limited).
        const sc = scrollsLeft(st.sets ?? [], subj, st.counts ?? {}, new Date())
        if (!v.length && !sc) return null
        const x = v.length ? v.reduce((a, b) => (b.allowS - b.usedS < a.allowS - a.usedS ? b : a)) : null
        const frac = Math.max(x ? x.usedS / x.allowS : 0, sc ? 1 - sc.left / sc.limit : 0)
        const until = quickUntilOf(st)
        return { site, leftS: x ? Math.max(0, x.allowS - x.usedS) : null, scrollsLeft: sc?.left ?? null, frac: Math.min(1, frac), set: (x?.set ?? sc!.set).name,
          quick: { signedIn: !!st.session, locked: isLocked(st), until, minutes: st.quickMinutes ?? 15 } }
      }
      case 'scrolled': {
        // A post in a feed reached the screen (content.ts counts feeds only where a scroll limit applies).
        const tabId = sender.tab?.id
        if (tabId == null || sender.tab.incognito) return null
        await countScroll(await load(), tabId, String(msg.url), String(msg.item))
        return null
      }
      case 'flowHide': {
        const st = await load()
        const list = [...new Set([...(st.flowHidden ?? []), String(msg.site)])]
        await save({ flowHidden: list })
        return { ok: true }
      }
      case 'quickBlock': {
        // Block this site for now, on every device: an hour, or until tomorrow.
        const st = await load()
        const s = await session(st)
        if (!s) return { error: 'Sign in first.' }
        const site = String(msg.site)
        const until = msg.tomorrow ? untilTomorrow(st.dayStart ?? 0) : Date.now() + Math.max(1, Number(msg.minutes) || 60) * 60_000
        try {
          const [cur] = await sb.select<{ quick_blocks: QuickBlock[] | null }>(s.access_token, 'settings', 'select=quick_blocks')
          const quick = addQuick(cur?.quick_blocks, { kind: 'site', id: site, name: site, until })
          await sb.patch(s.access_token, 'settings', `user_id=eq.${s.user.id}`, { quick_blocks: quick })
          st.quick = quick
          await save({ quick })
          await enforceAll(st)
          return { until }
        } catch (e: any) {
          return { error: 'Couldn’t block it. Check your connection and try again.' }
        }
      }
      case 'quickUnblock': {
        // Undo a block-for-now early (from its block page). The database refuses it while Strict Mode is locked.
        const st = await load()
        const s = await session(st)
        if (!s) return { error: 'Sign in first.' }
        if (isLocked(st)) return { error: 'Strict Mode keeps it blocked.' }
        try {
          const [cur] = await sb.select<{ quick_blocks: QuickBlock[] | null }>(s.access_token, 'settings', 'select=quick_blocks')
          const quick = removeQuick(cur?.quick_blocks, 'site', String(msg.site))
          await sb.patch(s.access_token, 'settings', `user_id=eq.${s.user.id}`, { quick_blocks: quick })
          st.quick = quick
          await save({ quick })
          return { ok: true }
        } catch {
          return { error: 'Couldn’t unblock it. Check your connection and try again.' }
        }
      }
      case 'flowShow': {
        const st = await load()
        await save({ flowHidden: (st.flowHidden ?? []).filter((x) => x !== String(msg.site)) })
        return { ok: true }
      }
      case 'frontTab': {
        // The popup on a phone can open as a page of its own: it asks which site you were on.
        const web = (t: any) => !!t && trackable(t.url) && !t.incognito
        let tab = await frontTab()
        if (!web(tab)) {
          const id = (await load()).frontWeb
          tab = id == null ? null : await chrome.tabs.get(id).catch(() => null)
        }
        return web(tab) ? { id: tab.id, url: tab.url, title: tab.title } : null
      }
      case 'status': {
        await track()
        const st = await load()
        const now = new Date()
        const usage = st.usage ?? {}
        return {
          signedIn: !!st.session,
          email: st.session?.user.email,
          flowHidden: st.flowHidden ?? [],
          browser: BROWSER.name,
          version: VERSION,
          today: st.today?.day === localDay() ? st.today.sites : {},
          sets: (st.sets ?? []).map((s) => {
            const c = normalizeBlockConfig(s.config)
            return { id: s.id, name: s.name, enabled: s.enabled, elsewhere: (s as { elsewhere?: boolean }).elsewhere, block: c.block, allow: c.allow, ...setStatus(s, usage, now) }
          }),
          pending: Object.keys(st.queue ?? {}).length,
          syncedAt: st.syncedAt ?? null,
          syncError: st.syncError ?? null,
          appearance: st.appearance ?? null,
          strictLocked: isLocked(st),
          // Quick Strict in the popup: a running one's end, and the last length used.
          quickUntil: quickUntilOf(st),
          quickMinutes: st.quickMinutes ?? 15,
          web: sb.WEB_APP_URL,
        }
      }
      case 'signIn': {
        const s = await sb.signIn(msg.email, msg.password)
        await save({ session: s, registered: false, setsAt: 0 })
        await sync(true)
        return { ok: true }
      }
      case 'signOut': {
        await sync(true)
        if (isLocked(await load())) return { ok: false, error: 'Strict Mode is on' }
        await save({ session: null, sets: [], setsAt: 0, registered: false, distractions: {}, held: null, strictPcs: [] })
        return { ok: true }
      }
      case 'sync':
        await sync(true)
        return { ok: true }
      case 'addRule':
        return addRule(msg)
      case 'blockChannel':
        return blockChannel(msg.rule)
      case 'ytHide': {
        // Each YouTube card as the page it opens: hidden when opening it would be blocked right now.
        const st = await load()
        const now = new Date()
        const usage = st.usage ?? {}
        const sets = st.sets ?? []
        const hide = (msg.items as any[]).map((it) => {
          const url = it.video ? `https://www.youtube.com/watch?v=${it.video}` : 'https://www.youtube.com/'
          const title = it.title ? `${it.title} - YouTube` : ''
          const s: Subject = { url, domain: 'youtube.com', title, page: it.title || undefined, ytChannel: it.ytChannel || undefined, ytCategory: it.ytCategory || undefined }
          return evaluate(sets, s, usage, now).some((v) => v.blocked && cardRelevant(v.set, s))
        })
        const needChannels = sets.some((x) => x.enabled && normalizeBlockConfig(x.config).block.some((r) => r.field === 'ytChannel' || r.field === 'any'))
        return { hide, needCategory: needsYtCategory(sets), needChannels }
      }
      case 'rdHide': {
        // Each Reddit post, comment or result as the page it opens: hidden when that would be blocked now.
        const st = await load()
        const now = new Date()
        const usage = st.usage ?? {}
        const sets = st.sets ?? []
        const hide = (msg.items as any[]).map((it) => {
          const s: Subject = { url: it.url, domain: 'reddit.com', title: it.title ? `${it.title} : ${it.reddit.split('\n')[0] ?? ''}` : '', page: it.title || undefined, reddit: it.reddit || undefined }
          return evaluate(sets, s, usage, now).some((v) => v.blocked && cardRelevant(v.set, s))
        })
        return { hide }
      }
      case 'quickStrict': {
        // Quick Strict from the block page or the popup: lock this computer's Strict Mode for a while.
        const st = await load()
        const s = await session(st)
        const machine = machineOf(st)
        if (!s || !machine) return { error: 'Sign in to Gatekeeper first' }
        const minutes = Math.min(1440, Math.max(1, Math.round(Number(msg.minutes) || 15)))
        const own = await sb.rpc<StrictSettings>(s.access_token, 'pc_strict_quick', { p_device: machine, p_minutes: minutes })
        // Hold what it blocks right now, before the next sync.
        const now: Held = { sets: st.sets ?? [], quick: st.quick ?? [], distractions: st.distractions ?? {} }
        const strictPcs = [...(st.strictPcs ?? []).filter((r) => r.device_id !== machine), { device_id: machine, strict: own }]
        await save({ strictPcs, held: nextHeld(true, st.held, now, now), quickMinutes: minutes })
        return { until: own?.quickUntil ?? Date.now() + minutes * 60_000 }
      }
      case 'whoami':
        // The dashboard (content.ts) asks which computer this browser is on.
        return { machine: machineOf(await load()) }
      case 'quickPick':
        await save({ quickMinutes: Math.min(1440, Math.max(1, Math.round(Number(msg.minutes) || 15))) })
        return { ok: true }
      case 'blockInfo': {
        const st = await load()
        const now = Date.now()
        // Quick Strict is offered while signed in and not already locked; a running one shows its end.
        const quick = {
          signedIn: !!st.session,
          locked: isLocked(st),
          until: quickUntilOf(st, now),
          minutes: st.quickMinutes ?? 15,
        }
        const set = (st.sets ?? []).find((s) => s.id === msg.setId)
        if (!set) return { found: false, quick, appearance: st.appearance ?? null }
        const url: string = msg.url
        const v = evaluate([set], subjectFor(url, undefined, undefined), st.usage ?? {}, new Date())[0]
        const c = normalizeBlockConfig(set.config)
        return {
          found: true,
          name: set.name,
          allowanceMinutes: c.allowanceMinutes,
          usedS: v?.usedS ?? 0,
          // Rules on page text can't be re-checked here, so assume it still applies.
          blocked: v ? v.blocked : true,
          until: v?.until ?? null,
          quick,
          appearance: st.appearance ?? null,
          web: sb.WEB_APP_URL,
        }
      }
    }
    return null
  }
  serial(run).then(
    (r) => reply(r),
    (e) => reply({ error: String(e?.message ?? e) }),
  )
  return true
})

serial(init)
