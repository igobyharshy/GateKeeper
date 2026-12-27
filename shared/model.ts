import type { Rule } from './rules'

export type DeviceKind = 'android' | 'windows' | 'chrome' | 'firefox' | 'edge' | 'web' | 'other'
export type CategoryKind = 'productive' | 'neutral' | 'distracting'

export interface Device {
  id: string
  kind: DeviceKind
  name: string
  platform?: string | null
  app_version?: string | null
  last_seen_at?: string | null
  created_at?: string
  /** A browser extension's computer (set automatically from matching window times, or by hand). */
  parent_id?: string | null
  /** The browser's window process on that computer, e.g. vivaldi.exe, and its name. */
  browser?: string | null
  browser_name?: string | null
  link_manual?: boolean
  /** What a phone reports about itself: its apps, Strict Mode, blocks per profile. */
  meta?: PhoneMeta | null
}

/** A phone's Strict Mode as it reports it. [free]: on, but outside its hours (Build 44+). */
export interface PhoneStrict {
  on: boolean
  locked: boolean
  method?: string
  unlockedUntil?: number | null
  quickUntil?: number | null
  schedule?: StrictSchedule
  free?: boolean
}

/** What a phone tells the dashboard about itself (devices.meta). */
export interface PhoneMeta {
  apps?: { pkg: string; label: string }[]
  strict?: PhoneStrict
  /** Blocks per profile id in the last 7 days. */
  blocks?: Record<string, number>
  profilesAt?: number
  /** Build 31+: tell partners when this phone goes quiet. */
  watch?: boolean
}

export interface Category {
  id: string
  parent_id: string | null
  name: string
  /** 0 = pure brain rot … 5 = neutral … 10 = great use of time; null = same as the parent. */
  rating: number | null
  color?: string | null
  rules: Rule[]
  position: number
  /** Old fixed groups; replaced by rating. */
  kind?: CategoryKind | null
}

/** One row of usage_rollup / usage_hours. */
export interface UsageRow {
  day?: string
  hour?: string
  device_id: string
  /** 'background': an app you chose, counted while open but not in front (Windows app, Build 24). */
  source: 'app' | 'window' | 'web' | 'background'
  app: string
  app_name: string | null
  domain: string | null
  title: string | null
  url?: string | null
  /** YouTube only: every name the channel goes by, one per line (name, @handle, UC… id). */
  yt_channel?: string | null
  yt_category?: string | null
  /** Category already worked out (a partner's events come categorized by their owner's rules). */
  cat?: string
  seconds: number
  /** ms start and end of the piece this row came from (events only), so the dashboard can show where on the timeline it was. */
  s?: number
  e?: number
  first_at?: string
  last_at?: string
}

export interface Goals {
  /** Screen time per day; time in categories rated 6+ doesn't count toward it. */
  screenMinutes: number
  /** Budget for time in low-rated categories (below 5), weighted by how low. */
  distractingMinutes: number
  productiveMinutes?: number
}

export type ThemeMode = 'light' | 'dark' | 'system'

export interface Appearance {
  theme: ThemeMode
  accent: string
  /** How the app looks on a computer: the standard look, or Playful (flat colour tiles, big numbers, soft shapes). Phones ignore it. */
  style?: AppStyle
}
export type AppStyle = 'default' | 'playful'

/** Who may edit block sets and protection, and how unlocking works. */
export type ProtectionMethod = 'none' | 'cooldown' | 'pin' | 'typing' | 'timer' | 'window'

export interface Protection {
  method: ProtectionMethod
  cooldownMinutes?: number
  pinHash?: string
  typingWords?: number
  /** Timer: locked until this time (ms). */
  lockedUntil?: number
  /** Window: editable only between these minutes of the day, locks again after. */
  windowFrom?: number
  windowTo?: number
  /** Phones: the 10-second pause before loosening a profile that's on. On unless false. */
  pause?: boolean
}

export interface Settings {
  user_id: string
  display_name: string | null
  timezone: string
  day_start_minute: number
  goals: Goals
  protection: Protection
  /** Strict Mode for computers and browsers (enforced by the database). */
  strict?: StrictSettings
  appearance: Appearance
  uncategorized_rating: number
  /** Hide distractions on YouTube/Instagram (shared/declutter.ts); Strict Mode only lets switches turn on. */
  distractions?: import('./declutter').Distractions
  /** What the Windows app counts besides the window in front (Build 24). */
  tracking?: TrackingSettings
  /** How each notice reaches you (Build 37): 'off', 'app' (in Gatekeeper) or 'phone' (also on your phone). */
  notify?: { partnerBlocked?: NotifyMode; partnerAsks?: NotifyMode }
  /** Quick blocks: one app or site blocked for a while on every device (shared/quickBlocks.ts). */
  quick_blocks?: import('./quickBlocks').QuickBlock[]
}

export type NotifyMode = 'off' | 'app' | 'phone'

/** A block screen or block page someone hit (Build 37, table block_events). */
export interface BlockEvent {
  at: string
  kind: string
  what: string | null
  app_name: string | null
  device_id?: string | null
}

/**
 * Apps you chose to count even when they aren't in front: a call in Discord, a video on the
 * second monitor. "visible": while one of its windows is open and not minimized; "running": while
 * it has any window, minimized or hidden in the tray too.
 */
export type BackgroundWhen = 'visible' | 'running'
export interface BackgroundApp {
  /** exe in lower case, as the Windows app records it ("discord.exe") */
  app: string
  name: string
  when: BackgroundWhen
}
export interface TrackingSettings {
  background?: BackgroundApp[]
  /** Phones: count pages in private / incognito tabs too (off unless allowed). Build 31. */
  privateTabs?: boolean
  /** Phones: count calls, also with the screen off (on unless turned off). Build 31. */
  calls?: boolean
  /** Phones: count what plays in the background (music, videos) (on unless turned off). Build 31. */
  media?: boolean
  /** Phones: what's in front inside Instagram, YouTube, Reddit, X and Pinterest (on unless turned off). Build 36. */
  inApps?: boolean
  /** Browsers: the float timer's settings, the same in every browser (Build 53, shared/floatTimer.ts FloatPrefs). */
  floatTimer?: Partial<import('./floatTimer').FloatPrefs>
}

/** Browser block set (Dawdle Block style, plus meta-level AND rules). */
export interface BlockSetConfig {
  /** Monday..Sunday */
  days: boolean[]
  /** Active between these minutes of the day; equal means all day. */
  from: number
  to: number
  /** Minutes allowed per day on matching sites before blocking. 0 = block right away. */
  allowanceMinutes: number
  /** When the allowance resets, minutes after midnight. */
  resetMinute: number
  /** Count time only while the tab is in front and you're active. */
  activeOnly: boolean
  block: Rule[]
  allow: Rule[]
  /** Limits and phone parts (Build 26). Opens, Reels, posts, scrolls and allow-only also apply in browsers (opens in Windows apps too, see shared/limits.ts); the rest is phone-only. */
  phone?: PhoneExtras
  /** Put away (shared/profiles.ts): the profile is off and listed under Archived; [wasOn] is restored. */
  archived?: { at: number; wasOn: boolean }
  /** Only on these devices (device ids; a computer covers its browsers). Missing or empty = every device. */
  devices?: string[]
}

/**
 * Phone-only parts of a profile. Everything else in a profile applies on phones too: sites and
 * URLs in any browser, keywords on screen, YouTube channels and Reddit communities in their apps,
 * and phone apps (app rules whose value is a package name, see isPhoneApp).
 */
export interface PhoneExtras {
  /** App sections to close: catalog ids like 'ig_reels', 'yt_shorts' (shared/sections.ts). */
  sections?: string[]
  /** Every website, in every phone browser. */
  allSites?: boolean
  /** Also block the profile's phone apps after this many opens a day (0 or missing = no limit). */
  opens?: number
  /**
   * Block after this many Reels and Shorts reach the screen today (0 or missing = no limit). Counted on
   * the phone (Instagram Reels, YouTube Shorts, Reddit's and X's video feeds) and in browsers (Shorts and
   * Reels pages, Build 53), each device on its own. "30" allows 30.
   */
  reels?: number
  /** Block after this many feed posts reach the screen today: Instagram's feed, Reddit, X; on phones and in browsers. */
  posts?: number
  /**
   * Reels and posts together (Build 54; named "scrolls" since Build 50): one limit for both, across the
   * profile's apps and sites. Each Reel, Short and post that reaches the screen counts once. "50" allows
   * 50. While it's set, [reels] and [posts] are kept but don't apply (shared/limits.ts countLimit).
   */
  scrolls?: number
  /** The floating counter (12/30) while scrolling where a limit applies; missing = on. */
  counter?: boolean
  /** Only while connected to one of these Wi-Fi networks. */
  wifi?: string[]
  /** Block every phone app except the profile's phone apps. */
  allowOnly?: boolean
  /** Where the profile's keywords (and channel and community names) are looked for on phones. */
  keywordApps?: KeywordApps
  /** A home feed section: open messages or your profile instead of the block screen. */
  feedInstead?: Record<string, 'messages' | 'profile'>
}

/**
 * Where keywords count on a phone (Build 34; Build 8 had it as "Block these keywords in").
 * Browsers and social apps are on unless turned off, each one can be left out; "your apps" are
 * any other apps (Settings blocks by page title, like NopoX's title-based blocker).
 */
export interface KeywordApps {
  browsers?: boolean
  offBrowsers?: string[]
  social?: boolean
  offSocial?: string[]
  /** Other phone apps, as "package|name". */
  apps?: string[]
}

/** An app rule for Android (a package name like com.instagram.android), not a Windows exe. */
export const isPhoneApp = (value: string) => /^[a-z][\w]*(\.[\w]+)+$/i.test(value) && !/\.exe$/i.test(value)

export interface BlockSet {
  id: string
  name: string
  enabled: boolean
  position: number
  config: BlockSetConfig
  updated_at?: string
  created_at?: string
}

export const DEFAULT_BLOCK_CONFIG: BlockSetConfig = {
  days: [true, true, true, true, true, true, true],
  from: 0,
  to: 0,
  allowanceMinutes: 0,
  resetMinute: 0,
  activeOnly: true,
  block: [],
  allow: [],
}

export function normalizeBlockConfig(c: Partial<BlockSetConfig> | null | undefined): BlockSetConfig {
  return { ...DEFAULT_BLOCK_CONFIG, ...(c ?? {}), days: c?.days?.length === 7 ? c.days : DEFAULT_BLOCK_CONFIG.days }
}

// Strict Mode for computers and browsers ------------------------------------------------------

/** partner (Build 35): a partner allows each unlock (strict_ask / strict_answer). */
export type StrictMethod = 'cooldown' | 'pin' | 'typing' | 'timer' | 'partner'

export interface StrictSchedule {
  on: boolean
  /** Monday..Sunday */
  days: boolean[]
  /** Minutes of the day; equal = all day; from > to runs overnight. */
  from: number
  to: number
}

export interface StrictSettings {
  enabled: boolean
  method?: StrictMethod
  cooldownMinutes?: number
  typingWords?: number
  /** Timer: locked until this time (ms), can't end early. */
  lockedUntil?: number
  /** How long an unlock lasts before it locks again by itself. */
  unlockMinutes?: number
  unlockedUntil?: number
  hasPin?: boolean
  /** Only locked during these hours. Off = always locked while on. */
  schedule?: StrictSchedule
  /** Partner unlock: who gets the ask (ids from strict_partners). Empty or missing = every partner. */
  partners?: string[]
  pending?: { action: 'unlock' | 'off'; at: number; readyAt: number }
  /** Quick Strict: locked until this time (ms) on top of everything else, even while off. */
  quickUntil?: number
}

export const DEFAULT_STRICT: StrictSettings = { enabled: false, method: 'cooldown', cooldownMinutes: 15, typingWords: 30, unlockMinutes: 15 }

function inSchedule(sch: StrictSchedule | undefined, now: Date): boolean {
  if (!sch?.on) return true
  const dow = (now.getDay() + 6) % 7 // Monday = 0
  const m = now.getHours() * 60 + now.getMinutes()
  const { from, to } = sch
  if (!sch.days[dow]) return from > to && m < to && !!sch.days[(dow + 6) % 7]
  if (from === to) return true
  return from < to ? m >= from && m < to : m >= from || m < to
}

/** When a schedule next starts locking, after [now]; null when it never does. */
export function nextScheduleStart(sch: StrictSchedule | undefined, now: Date): Date | null {
  if (!sch?.on || !sch.days.some(Boolean)) return null
  for (let k = 0; k < 8; k++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + k, Math.floor(sch.from / 60), sch.from % 60)
    if (sch.days[(d.getDay() + 6) % 7] && d.getTime() > now.getTime()) return d
  }
  return null
}

function whenLabel(d: Date, now: Date): string {
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  const days = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86_400_000)
  if (days === 0) return time
  if (days === 1) return `tomorrow ${time}`
  return `${d.toLocaleDateString([], { weekday: 'long' })} ${time}`
}

/** Same rule as public.strict_locked_for() on the server. */
export function strictLocked(st: StrictSettings | null | undefined, now = new Date()): boolean {
  if ((st?.quickUntil ?? 0) > now.getTime()) return true
  if (!st?.enabled) return false
  if (st.method === 'timer') return (st.lockedUntil ?? 0) > now.getTime()
  if ((st.unlockedUntil ?? 0) > now.getTime()) return false
  return inSchedule(st.schedule, now)
}

/** One line on the state: "Locked", "Unlocked for 12 more min", "Locks at 9:00 AM"… */
export function strictLine(st: StrictSettings | null | undefined, now = new Date()): string {
  const t = now.getTime()
  if ((st?.quickUntil ?? 0) > t) return `Locked until ${new Date(st!.quickUntil!).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
  if (!st?.enabled) return 'Off'
  if (st.method === 'timer') return (st.lockedUntil ?? 0) > t ? `Locked until ${new Date(st.lockedUntil!).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}` : 'Timer ended'
  if ((st.unlockedUntil ?? 0) > t) return `Unlocked · locks again in ${Math.ceil((st.unlockedUntil! - t) / 60_000)} min`
  if (!inSchedule(st.schedule, now)) {
    const next = nextScheduleStart(st.schedule, now)
    return next ? `On · locks ${whenLabel(next, now)}` : 'On, but outside its hours'
  }
  return 'Locked'
}
