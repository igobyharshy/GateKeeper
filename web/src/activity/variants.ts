// Slots the dashboard's dev pages fill to try another hero card or app detail in the real page
// (/dev/hero/…, /dev/app/…; preview builds only). Empty in the app, so it draws its own.
import { createContext, type ComponentType, type ReactNode } from 'react'
import type { BlockSet } from '../../../shared/model'
import type { Rule } from '../../../shared/rules'
import type { Item } from '../../../shared/stats'
import type { ActDay } from '../data'
import type { Worth } from './worth'

export type DashSpan = 'day' | 'week' | 'month' | 'custom'

export interface HeroProps {
  d: ActDay
  /** Days tracked in the period (1 for a day). */
  per: number
  /** Weeks and months: the big number is the total, not the time a day. */
  all: boolean
  onTotals?: (total: boolean) => void
  prevTotal?: number
  periodWord: string
  totalWord: string
  soFar: boolean
  span: DashSpan
  device: string
  onDevice: (id: string) => void
  worth: Worth | null
  onWorth: (w: Worth | null) => void
  level?: ReactNode
}
export const HeroSlot = createContext<ComponentType<HeroProps> | null>(null)

export interface AppDetailProps { it: Item; onClose: () => void }
export const AppDetailSlot = createContext<ComponentType<AppDetailProps> | null>(null)

/** The dashboard's period, for what opens inside it. */
export interface DashPeriodInfo { span: DashSpan; start: string; last: string; today: string; device: string; goDay: (key: string) => void }
export const DashPeriod = createContext<DashPeriodInfo | null>(null)

/** What an app detail can do beyond the lens: its profiles' limits, and rating a category. */
export interface AppActions {
  blockSets: BlockSet[]
  rate: (categoryId: string, rating: number) => void
  openProfile: (id: string | null) => void
  /** Puts what these rules match into a category (null: Not sorted), or into a new one. */
  move?: (label: string, rules: Rule[], to: string | null | { name: string; rating: number }) => void
}
export const AppActionsSlot = createContext<AppActions | null>(null)
