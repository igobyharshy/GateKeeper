// The dashboard's period, for what opens inside it (the app sheet: its "today", its last 7 and 30
// days, and opening a day).
import { createContext } from 'react'

export type DashSpan = 'day' | 'week' | 'month' | 'custom'
export interface DashPeriodInfo { span: DashSpan; start: string; last: string; today: string; device: string; goDay: (key: string) => void }
export const DashPeriod = createContext<DashPeriodInfo | null>(null)
