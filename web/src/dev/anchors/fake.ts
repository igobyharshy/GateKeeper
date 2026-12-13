// Fake data for /dev/anchors: a made-up plan and journal, never anyone's real ones, and a source that
// keeps them in memory (the same rules as the phone's AnchorStore), so every change stays on the page.
import { BREATHE_ID, defaultPlan, LIMITS, normalizePlan, type Anchor, type AnchorPlan, type JournalEntry } from '../../../../shared/anchors'
import type { AnchorSource, EntryChange } from '../../anchors/source'
import type { PhoneApp } from '../../anchors/AnchorSheet'

const MIN = 60_000
const DAY = 86_400_000

/** Exactly 400 characters, the most a note can hold. */
export const LONG_NOTE = 'You said you wanted evenings back. Remember how good last Sunday felt: the walk, the long call, ' +
  'the book you finally finished. None of it came from scrolling. The feeling right now is real, and it will pass ' +
  'in a few minutes whether you open this or not. Put the phone face down, get a glass of water, and give it ten ' +
  'minutes. If you still want it after that, decide then, on purpose. You can do this.'

const a = (x: Partial<Anchor> & Pick<Anchor, 'id' | 'kind'>): Anchor => ({ on: true, createdAt: Date.now() - 20 * DAY, ...x })

export const ANCHORS: Anchor[] = [
  a({ id: BREATHE_ID, kind: 'breathe', minutes: 3 }),
  a({ id: 'note-1', kind: 'note', text: 'You wanted to finish the chapter tonight. Ten pages, then bed.', times: ['evening', 'night'] }),
  a({ id: 'think-1', kind: 'think', lines: ['A quick laugh, then more of the same', 'Annoyed that the time went', 'Glad I read instead'] }),
  a({ id: 'do-1', kind: 'do', text: 'Drink a glass of water' }),
  a({ id: 'do-2', kind: 'do', text: 'Call someone you like', feelings: ['lonely'] }),
  a({ id: 'link-1', kind: 'link', text: 'A calm channel', url: 'https://www.youtube.com/@calmchannel' }),
  a({ id: 'link-2', kind: 'link', url: 'https://example.org/poem-a-day', text: 'A poem a day', on: false }),
  a({ id: 'app-1', kind: 'app', text: 'Reader', pkg: 'org.example.reader' }),
]

export const APPS: PhoneApp[] = [
  'Reader', 'Notes', 'Calendar', 'Camera', 'Clock', 'Maps', 'Music', 'Podcasts', 'Weather', 'Language course', 'Sketchbook',
  'Short videos', 'Photo feed', 'Chat', 'Mail', 'Files', 'Calculator', 'Recipes', 'Meditation timer', 'Running log',
].map((label) => ({ label, pkg: `org.example.${label.toLowerCase().replace(/\W+/g, '')}` }))

/** The plan in each state the dev page offers. */
export function fakePlan(state: string): AnchorPlan {
  const base = defaultPlan(Date.now())
  switch (state) {
    case 'new': return base
    case 'only-ask': case 'only-feelings': return { ...base, ask: true }
    case 'many': return normalizePlan({
      ...base, anchors: [ANCHORS[0], ...Array.from({ length: 30 }, (_, i) => a({ id: `do-${i + 1}`, kind: 'do', text: `Something small to do, number ${i + 1}` }))],
    })
    case 'long': return normalizePlan({ ...base, anchors: [{ ...ANCHORS[0], on: false }, a({ id: 'note-long', kind: 'note', text: LONG_NOTE })] })
    default: return normalizePlan({ ...base, anchors: ANCHORS, ask: state === 'ask' || state === 'feelings' || state === 'words' })
  }
}

/** A plan with only [kind] on, at any time of day (the block screen shows that card first). */
export function planShowing(kind: Anchor['kind'], ask = false): AnchorPlan {
  const p = fakePlan('default')
  return { ...p, ask, anchors: p.anchors.map((x) => ({ ...x, times: undefined, on: x.kind === kind && x.id !== 'link-2' })) }
}

// A small seeded random, so the journal is the same on every load.
function rng(seed: number) {
  let s = seed
  return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296 }
}

const WHAT: [string, string, string][] = [
  ['Short videos', 'YouTube', 'Evenings'], ['Photo feed', 'Photo feed', 'Evenings'], ['example-news.com', 'Chrome', 'Work hours'],
  ['Games', 'Puzzle game', 'Work hours'], ['example-forum.com', 'Chrome', 'Late night'],
]
const NOTES = ['Long day, wanted to switch off', 'Waiting for the bus', 'Couldn’t sleep', 'Avoiding the report', 'Just picked it up without thinking']
const FEEL = ['bored', 'bored', 'stressed', 'tired', 'lonely', 'habit', 'avoiding', undefined, undefined]
const HOURS = [8, 12, 13, 17, 19, 20, 21, 21, 22, 22, 22, 23, 23, 0, 1]

/** About [n] blocks over the last 30 days, busiest late in the evening. */
export function fakeJournal(state: string, now = Date.now()): JournalEntry[] {
  if (state === 'empty') return []
  const n = state === 'many' ? 600 : 64
  const r = rng(7)
  const out: JournalEntry[] = []
  const ids = ANCHORS.map((x) => x.id)
  for (let i = 0; i < n; i++) {
    const daysAgo = Math.floor(r() * (state === 'quiet-week' ? 23 : 30)) + (state === 'quiet-week' ? 8 : 0)
    const d = new Date(now - daysAgo * DAY)
    d.setHours(HOURS[Math.floor(r() * HOURS.length)], Math.floor(r() * 60), 0, 0)
    // Later today than now: the day before instead.
    const at = d.getTime() > now - 15 * MIN ? d.getTime() - DAY : d.getTime()
    const [what, where, profile] = WHAT[Math.floor(r() * WHAT.length)]
    const feeling = FEEL[Math.floor(r() * FEEL.length)]
    const anchor = ids[Math.floor(r() * ids.length)]
    const roll = r()
    const e: JournalEntry = { id: `e${i}`, at, what, where, profile, anchor, closedAt: at + Math.floor(r() * 90_000) + 5000 }
    if (feeling) e.feeling = feeling
    if (r() < 0.15) e.note = state === 'long' && i % 3 === 0 ? LONG_NOTE.slice(0, LIMITS.entryNote) : NOTES[Math.floor(r() * NOTES.length)]
    if (roll < 0.18) e.acted = anchor === BREATHE_ID ? 'breathed' : anchor.startsWith('link') || anchor.startsWith('app') ? 'opened' : 'did'
    if (e.acted === 'breathed') e.breathedS = 60 + Math.floor(r() * 120)
    out.push(e)
  }
  return out.sort((x, y) => x.at - y.at)
}

/** A source that keeps a plan and a journal in memory, with the phone's rules (AnchorStore). */
export function memorySource(plan: AnchorPlan | null, journal: JournalEntry[]): AnchorSource {
  let p = plan
  let list = [...journal]
  return {
    plan: () => p,
    setPlan: (next) => (p ? (p = normalizePlan(next)) : null),
    journal: (since) => list.filter((e) => e.at >= since).sort((x, y) => x.at - y.at),
    edit: (c: EntryChange) => {
      if ('deleteAll' in c) { list = []; return true }
      if ('restore' in c) { if (!list.some((e) => e.id === c.restore.id)) list.push(c.restore); return true }
      const i = list.findIndex((e) => e.id === c.id)
      if (i < 0) return false
      if ('delete' in c) { list.splice(i, 1); return true }
      const e = { ...list[i] }
      if ('feeling' in c) { if (c.feeling) e.feeling = c.feeling.slice(0, 40); else delete e.feeling }
      if ('note' in c) { if (c.note?.trim()) e.note = c.note.slice(0, LIMITS.entryNote); else delete e.note }
      list[i] = e
      return true
    },
  }
}
