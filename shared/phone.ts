// The Android app's profiles, as they're stored on the phone and synced to `phone_profiles`.
// Same JSON as the Kotlin classes in app/.../model/Models.kt (kotlinx.serialization, "type" discriminator).

export type PhoneMode = 'BLOCK' | 'ALLOW_ONLY'

export interface KeywordTargets {
  browsersOn: boolean
  disabledBrowsers: string[]
  socialOn: boolean
  disabledSocial: string[]
  customApps: string[]
  disabledCustomApps: string[]
}

export type Redirect = 'BLOCK_SCREEN' | 'OPEN_MESSAGES' | 'OPEN_PROFILE'
export interface SectionRule { sectionId: string; redirect: Redirect }

export type PhoneItem =
  | { type: 'keywords'; words: string[]; targets: KeywordTargets }
  | { type: 'apps'; packages: string[] }
  | { type: 'websites'; entries: string[] }
  | { type: 'sections'; sections: SectionRule[] }

export interface TimeRange { startMinute: number; endMinute: number }

/** Days are 1 = Monday … 7 = Sunday. */
export type PhoneCondition =
  | { type: 'time'; ranges: TimeRange[]; days: number[] }
  | { type: 'usage_limit'; minutes: number; perHour: boolean; days: number[]; warnMinutesBefore: number | null }
  | { type: 'launch_count'; opens: number; perHour: boolean; days: number[] }
  | { type: 'wifi'; ssids: string[] }

export interface PhoneProfile {
  id: string
  name: string
  mode: PhoneMode
  icon: string
  items: PhoneItem[]
  conditions: PhoneCondition[]
  /** null = on. A time (ms) = paused until then. Very large = paused until resumed. */
  pausedUntil: number | null
  createdAt: number
  updatedAt: number
}

export interface PhoneProfileRow {
  device_id: string
  id: string
  data: PhoneProfile
  position: number
  updated_ms: number
  updated_by: 'phone' | 'web'
  deleted: boolean
}

/** What a phone tells the dashboard about itself (devices.meta). */
export interface PhoneMeta {
  apps?: { pkg: string; label: string }[]
  strict?: { on: boolean; locked: boolean; method?: string; unlockedUntil?: number | null }
  /** Blocks per profile id in the last 7 days. */
  blocks?: Record<string, number>
  profilesAt?: number
}

export const ALL_DAYS = [1, 2, 3, 4, 5, 6, 7]
/** "Paused until resumed". The phone stores Long.MAX_VALUE but syncs this (a double can't hold that exactly). */
export const PAUSED_FOREVER = 4_000_000_000_000_000

export const DEFAULT_TARGETS: KeywordTargets = {
  browsersOn: true, disabledBrowsers: [], socialOn: true, disabledSocial: [], customApps: [], disabledCustomApps: [],
}

export function newPhoneProfile(name = ''): PhoneProfile {
  const now = Date.now()
  return { id: crypto.randomUUID(), name, mode: 'BLOCK', icon: 'folder', items: [], conditions: [], pausedUntil: null, createdAt: now, updatedAt: now }
}

/** Fills in fields older phones may leave out, so the editor never sees undefined. */
export function normalizePhoneProfile(p: Partial<PhoneProfile> & { id: string }): PhoneProfile {
  const base: PhoneProfile = { id: p.id, name: '', mode: 'BLOCK', icon: 'folder', items: [], conditions: [], pausedUntil: null, createdAt: 0, updatedAt: 0 }
  return {
    ...base,
    ...p,
    items: (p.items ?? []).map((i) => (i.type === 'keywords' ? { ...i, targets: { ...DEFAULT_TARGETS, ...(i.targets ?? {}) } } : i)),
    conditions: p.conditions ?? [],
  }
}

// Catalog (same as app/.../catalog/Catalog.kt) ------------------------------------------------

export const PHONE_BROWSERS = [
  ['com.android.chrome', 'Chrome'], ['org.mozilla.firefox', 'Firefox'], ['com.microsoft.emmx', 'Edge'],
  ['com.sec.android.app.sbrowser', 'Samsung Internet'], ['com.brave.browser', 'Brave'], ['com.opera.browser', 'Opera'],
  ['com.duckduckgo.mobile.android', 'DuckDuckGo'], ['com.vivaldi.browser', 'Vivaldi'],
] as const

export const PHONE_SOCIAL = [
  ['com.instagram.android', 'Instagram'], ['com.google.android.youtube', 'YouTube'], ['com.twitter.android', 'X'],
  ['com.reddit.frontpage', 'Reddit'], ['com.facebook.katana', 'Facebook'], ['com.zhiliaoapp.musically', 'TikTok'],
  ['com.snapchat.android', 'Snapchat'], ['com.instagram.barcelona', 'Threads'], ['com.pinterest', 'Pinterest'],
  ['com.linkedin.android', 'LinkedIn'], ['org.telegram.messenger', 'Telegram'],
] as const

export interface SectionDef { id: string; pkg: string; appName: string; name: string; isHomeFeed?: boolean }
export const SECTIONS: SectionDef[] = [
  { id: 'ig_reels', pkg: 'com.instagram.android', appName: 'Instagram', name: 'Reels' },
  { id: 'ig_explore', pkg: 'com.instagram.android', appName: 'Instagram', name: 'Explore' },
  { id: 'ig_search', pkg: 'com.instagram.android', appName: 'Instagram', name: 'Search' },
  { id: 'ig_stories', pkg: 'com.instagram.android', appName: 'Instagram', name: 'Stories' },
  { id: 'ig_home', pkg: 'com.instagram.android', appName: 'Instagram', name: 'Home feed', isHomeFeed: true },
  { id: 'yt_shorts', pkg: 'com.google.android.youtube', appName: 'YouTube', name: 'Shorts' },
  { id: 'yt_search', pkg: 'com.google.android.youtube', appName: 'YouTube', name: 'Search' },
  { id: 'yt_home', pkg: 'com.google.android.youtube', appName: 'YouTube', name: 'Home feed', isHomeFeed: true },
  { id: 'yt_comments', pkg: 'com.google.android.youtube', appName: 'YouTube', name: 'Comments' },
  { id: 'wa_status', pkg: 'com.whatsapp', appName: 'WhatsApp', name: 'Status' },
  { id: 'sc_spotlight', pkg: 'com.snapchat.android', appName: 'Snapchat', name: 'Spotlight' },
  { id: 'sc_stories', pkg: 'com.snapchat.android', appName: 'Snapchat', name: 'Stories' },
  { id: 'tg_search', pkg: 'org.telegram.messenger', appName: 'Telegram', name: 'Search' },
  { id: 'fb_reels', pkg: 'com.facebook.katana', appName: 'Facebook', name: 'Reels' },
]

// Wording (same as app/.../ui/Describe.kt) ----------------------------------------------------

export const count = (n: number, noun: string) => `${n} ${n === 1 ? noun : `${noun}s`}`
export const names = (v: string[]) => (v.length === 0 ? 'None' : v.length <= 2 ? v.join(', ') : `${v.slice(0, 2).join(', ')} +${v.length - 2}`)

export function clock(minute: number): string {
  const h = Math.floor(minute / 60) % 24
  const m = minute % 60
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

export function duration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`
  if (minutes % 60 === 0) return minutes === 60 ? '1 hour' : `${minutes / 60} hours`
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`
}

const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export function days(d: number[]): string {
  const s = [...new Set(d)].sort()
  const k = s.join(',')
  if (k === '1,2,3,4,5,6,7') return 'Every day'
  if (k === '1,2,3,4,5') return 'Weekdays'
  if (k === '6,7') return 'Weekend'
  return s.map((x) => DAY_NAMES[x - 1]).join(', ')
}

export const ITEM_TITLE: Record<PhoneItem['type'], string> = { keywords: 'Keywords', apps: 'Apps', websites: 'Websites', sections: 'App sections' }
export const CONDITION_TITLE: Record<PhoneCondition['type'], string> = { time: 'Time', usage_limit: 'Usage limit', launch_count: 'Launch count', wifi: 'Wi‑Fi' }

export function appLabel(pkg: string, apps?: { pkg: string; label: string }[]): string {
  const known = apps?.find((a) => a.pkg === pkg)?.label ?? [...PHONE_BROWSERS, ...PHONE_SOCIAL].find(([p]) => p === pkg)?.[1]
  if (known) return known
  const skip = new Set(['com', 'org', 'net', 'android', 'app', 'apps', 'mobile', 'free', 'lite', 'pro', 'main'])
  const part = [...pkg.split('.')].reverse().find((x) => x && !skip.has(x.toLowerCase())) ?? pkg
  return part.charAt(0).toUpperCase() + part.slice(1)
}

export function itemSummary(i: PhoneItem, apps?: { pkg: string; label: string }[]): string {
  switch (i.type) {
    case 'keywords': return count(i.words.length, 'keyword')
    case 'apps': return names(i.packages.map((p) => appLabel(p, apps)))
    case 'websites': return i.entries.includes('*') ? 'All websites' : i.entries.length === 1 ? i.entries[0] : count(i.entries.length, 'website')
    case 'sections': return names(i.sections.map((s) => SECTIONS.find((d) => d.id === s.sectionId)).filter(Boolean).map((d) => `${d!.appName} ${d!.name}`))
  }
}

export function profileContents(p: PhoneProfile, apps?: { pkg: string; label: string }[]): string {
  if (p.items.length === 0) return 'Nothing added yet'
  if (p.items.length === 1) return itemSummary(p.items[0], apps)
  return p.items.map((i) => {
    switch (i.type) {
      case 'keywords': return count(i.words.length, 'keyword')
      case 'apps': return count(i.packages.length, 'app')
      case 'websites': return i.entries.includes('*') ? 'all websites' : count(i.entries.length, 'website')
      case 'sections': return count(i.sections.length, 'section')
    }
  }).join(' · ')
}

const isAllDay = (c: { ranges: TimeRange[] }) => c.ranges.some((r) => r.startMinute === r.endMinute || (r.startMinute === 0 && r.endMinute >= 1439))
const per = (hour: boolean) => (hour ? 'an hour' : 'a day')
const daysSuffix = (d: number[]) => (days(d) === 'Every day' ? '' : ` · ${days(d)}`)
export const ranges = (r: TimeRange[]) => r.map((x) => `${clock(x.startMinute)} – ${clock(x.endMinute)}`).join(', ')

export function conditionSummary(c: PhoneCondition): string {
  switch (c.type) {
    case 'time': return isAllDay(c) ? `All day, ${days(c.days).toLowerCase()}` : `${days(c.days)} · ${ranges(c.ranges)}`
    case 'usage_limit': return `${duration(c.minutes)} ${per(c.perHour)}${daysSuffix(c.days)}`
    case 'launch_count': return `${count(c.opens, 'open')} ${per(c.perHour)}${daysSuffix(c.days)}`
    case 'wifi': return names(c.ssids)
  }
}

export function whenLine(p: PhoneProfile): string {
  if (p.conditions.length === 0) return 'All day'
  return p.conditions.map(conditionSummary).join(' and ')
}

export function pausedLine(p: PhoneProfile, now = Date.now()): string | null {
  if (p.pausedUntil == null || p.pausedUntil <= now) return null
  if (p.pausedUntil > 1e15) return 'Paused'
  return `Paused until ${new Date(p.pausedUntil).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
}
