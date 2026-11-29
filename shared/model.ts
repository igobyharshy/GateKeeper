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
  source: 'app' | 'window' | 'web'
  app: string
  app_name: string | null
  domain: string | null
  title: string | null
  url?: string | null
  seconds: number
  first_at?: string
  last_at?: string
}

export interface UsageEvent {
  id: string
  device_id: string
  source: 'app' | 'window' | 'web'
  app: string
  app_name?: string | null
  title?: string | null
  domain?: string | null
  url?: string | null
  started_at: string
  duration_s: number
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
}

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
}

export interface Settings {
  user_id: string
  display_name: string | null
  timezone: string
  day_start_minute: number
  goals: Goals
  protection: Protection
  appearance: Appearance
  uncategorized_rating: number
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
}

export interface BlockSet {
  id: string
  name: string
  enabled: boolean
  position: number
  config: BlockSetConfig
  updated_at?: string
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
