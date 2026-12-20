// The rating scale: how a category's rating reads in the app. Ratings stay 0–10 in the data; the app
// shows them as seven named steps (Brain rot … Great). The summary card adds time up per step.
import { NEUTRAL, bandOf, type Band, type DayStats } from '../../../shared/stats'

export type Worth = 'good' | 'neutral' | 'wasted'

/** What the 0–10 scale is called in the app (the toggle that colours the timeline by it, the picker). */
export const RATING = 'Rating'
/** The picker's question. */
export const RATING_ASK = 'Rate this time'

export const WORTH: Record<Worth, { label: string; color: string }> = {
  good: { label: 'Well spent', color: 'var(--w-good)' },
  neutral: { label: 'Neutral', color: 'var(--w-neutral)' },
  wasted: { label: 'Wasted', color: 'var(--w-wasted)' },
}

export function worthOf(rating: number): Worth {
  return rating < NEUTRAL ? 'wasted' : rating > NEUTRAL ? 'good' : 'neutral'
}

/** The seven steps a rating can take, with the value each one saves. */
export const STEPS: { value: number; band: ReturnType<typeof bandOf> }[] = [0, 2, 4, 5, 6, 8, 10].map((value) => ({ value, band: bandOf(value) }))

export type BandId = Band['id']

/** Time per rating step, best step first; steps with no time are left out. */
export function bandsOf(stats: Pick<DayStats, 'byRating'>): { band: Band; s: number }[] {
  const out: { band: Band; s: number }[] = []
  for (let r = 10; r >= 0; r--) {
    const s = stats.byRating[r] ?? 0
    if (s <= 0) continue
    const band = bandOf(r)
    const last = out[out.length - 1]
    if (last?.band.id === band.id) last.s += s
    else out.push({ band, s })
  }
  return out
}

export function split(stats: Pick<DayStats, 'totalS' | 'lowS' | 'goodS'>): Record<Worth, number> {
  return { good: stats.goodS, wasted: stats.lowS, neutral: Math.max(0, stats.totalS - stats.goodS - stats.lowS) }
}

/** True once anything has been rated away from neutral (otherwise the split says nothing). */
export function anyRated(stats: Pick<DayStats, 'lowS' | 'goodS'>): boolean {
  return stats.lowS + stats.goodS > 0
}

