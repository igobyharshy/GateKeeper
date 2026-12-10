// Fake categories for the /dev/settings category pages. Invented, no real account.
import type { Rule } from '../../../shared/rules'
import type { CatOption, CatRow, ItemRow } from '../settings/categories/model'
import { LONG } from './fake'

export interface FakeCat { id: string; name: string; parentId: string | null; rating: number | null; color: string; rules: Rule[]; seconds: number }

const C = ['#c62828', '#e8710a', '#c49000', '#6b7a2a', '#2e7d32', '#00796b', '#0b57d0', '#495d92', '#6750a4', '#c2185b', '#7a5a2e', '#546e7a']
export const COLORS = C
const BAND = (r: number) => (r <= 1 ? 'Brain rot' : r <= 3 ? 'Bad' : r === 4 ? 'Meh' : r === 5 ? 'Neutral' : r === 6 ? 'Okay' : r <= 8 ? 'Good' : 'Great')
export const feeling = BAND

export const MANY: FakeCat[] = [
  { id: 'social', name: 'Social media', parentId: null, rating: 2, color: C[1], seconds: 41400, rules: [{ field: 'domain', op: 'equals', value: 'reddit.com' }, { field: 'domain', op: 'equals', value: 'x.com' }, { field: 'app', op: 'equals', value: 'com.example.photos' }] },
  { id: 'video', name: 'Video', parentId: null, rating: 3, color: C[0], seconds: 30060, rules: [{ field: 'domain', op: 'contains', value: 'youtube.com' }] },
  { id: 'vfx', name: 'VFX breakdowns', parentId: 'video', rating: 7, color: C[8], seconds: 1620, rules: [{ field: 'title', op: 'contains', value: 'breakdown' }] },
  { id: 'docs', name: 'Documentaries', parentId: 'video', rating: null, color: C[4], seconds: 5400, rules: [{ field: 'ytCategory', op: 'equals', value: 'Education' }] },
  { id: 'games', name: 'Games', parentId: null, rating: 2, color: C[4], seconds: 26760, rules: [{ field: 'app', op: 'equals', value: 'game.exe' }] },
  { id: 'chat', name: 'Messaging', parentId: null, rating: 5, color: C[7], seconds: 35460, rules: [{ field: 'app', op: 'equals', value: 'Chat.exe' }] },
  { id: 'work', name: 'Work', parentId: null, rating: 8, color: C[6], seconds: 75120, rules: [{ field: 'app', op: 'equals', value: 'Editor.exe' }, { field: 'domain', op: 'contains', value: 'youtube.com' }] },
  { id: 'music', name: 'Music', parentId: null, rating: 6, color: C[5], seconds: 14880, rules: [{ field: 'app', op: 'equals', value: 'Music.exe' }] },
]

export function catsFor(state: string): FakeCat[] {
  if (state === 'empty' || state === 'loading') return []
  if (state === 'one') return [MANY[1]]
  if (state === 'long') return [...MANY.slice(0, 3), { id: 'long', name: LONG, parentId: 'vfx', rating: null, color: C[9], seconds: 600, rules: [] }, ...MANY.slice(3)]
  return MANY
}

const depthOf = (cats: FakeCat[], c: FakeCat): number => (c.parentId ? 1 + depthOf(cats, cats.find((x) => x.id === c.parentId)!) : 0)
/** Tree order: each category followed by what's inside it. */
export function ordered(cats: FakeCat[]): FakeCat[] {
  const out: FakeCat[] = []
  const walk = (p: string | null) => cats.filter((c) => c.parentId === p).forEach((c) => { out.push(c); walk(c.id) })
  walk(null)
  return out
}
export const ratingOf = (cats: FakeCat[], c: FakeCat): number => c.rating ?? (c.parentId ? ratingOf(cats, cats.find((x) => x.id === c.parentId)!) : 5)
export function rows(cats: FakeCat[]): CatRow[] {
  return ordered(cats).map((c) => ({ id: c.id, name: c.name, parentId: c.parentId, depth: depthOf(cats, c), color: c.color, feeling: BAND(ratingOf(cats, c)),
    inheritedFrom: c.rating == null && c.parentId ? cats.find((x) => x.id === c.parentId)!.name : undefined, seconds: c.seconds }))
}
export function options(cats: FakeCat[], exclude: string[] = []): CatOption[] {
  return ordered(cats).filter((c) => !exclude.includes(c.id)).map((c) => ({ id: c.id, label: c.name, depth: depthOf(cats, c), color: c.color, feeling: BAND(ratingOf(cats, c)) }))
}

export const UNSORTED: ItemRow[] = [
  { key: 'figma', label: 'Figma', sub: 'figma.exe', icon: 'pc', seconds: 7260 },
  { key: 'pinterest', label: 'pinterest.com', sub: 'pinterest.com', icon: 'web', seconds: 6180 },
  { key: 'yt|ch1', label: 'A cooking channel', sub: 'YouTube channel · @cooking', icon: 'video', seconds: 3900 },
  { key: 'maps', label: 'Maps', sub: 'com.example.maps', icon: 'phone', seconds: 2520 },
  { key: 'dribbble', label: 'dribbble.com', sub: 'dribbble.com', icon: 'web', seconds: 600 },
]
export const PREVIEW: ItemRow[] = [
  { key: 'yt', label: 'youtube.com', icon: 'web', seconds: 18540, detailLabel: 'Channels and videos' },
  { key: 'ytapp', label: 'YouTube', icon: 'phone', seconds: 11460 },
]
