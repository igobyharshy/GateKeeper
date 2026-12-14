/**
 * Categories as a tree you rearrange by dragging (web, PC and phone): where a drop lands, whether
 * it's allowed, and the writes it takes. Pure, so it's tested in shared/test/catTree.test.ts.
 *
 * - Three levels at most: a top-level category, one inside it, one inside that (MAX_LEVELS).
 * - Never inside itself or anything inside it (no cycles).
 * - Dropping in the middle of a row nests into it (as its last child); near the top or bottom
 *   edge it goes before/after, at a depth you pick by dragging left (out) or right (in).
 */

export const MAX_LEVELS = 3

export interface TreeCat { id: string; parent_id: string | null; position: number; name?: string }

/** Children by parent, in their order (position, then name), with dangling parents at the top. */
export function childrenOf<T extends TreeCat>(cats: T[]): Map<string | null, T[]> {
  const ids = new Set(cats.map((c) => c.id))
  const out = new Map<string | null, T[]>()
  for (const c of cats) {
    const p = c.parent_id && ids.has(c.parent_id) ? c.parent_id : null
    out.set(p, [...(out.get(p) ?? []), c])
  }
  for (const list of out.values()) list.sort((a, b) => a.position - b.position || (a.name ?? '').localeCompare(b.name ?? ''))
  return out
}

/** Everything inside a category, at any depth. */
export function descendantsOf(id: string, kids: Map<string | null, TreeCat[]>): Set<string> {
  const out = new Set<string>()
  const walk = (p: string) => (kids.get(p) ?? []).forEach((k) => { if (!out.has(k.id)) { out.add(k.id); walk(k.id) } })
  walk(id)
  return out
}

/** Levels below a category, counting itself: 1 for a category with nothing inside. */
export function heightOf(id: string, kids: Map<string | null, TreeCat[]>, seen = new Set<string>()): number {
  if (seen.has(id)) return 1
  seen.add(id)
  return 1 + Math.max(0, ...(kids.get(id) ?? []).map((k) => heightOf(k.id, kids, seen)))
}

/** 0 for a top-level category. */
export function depthOf(id: string | null, byId: Map<string, TreeCat>): number {
  let d = -1
  let c = id ? byId.get(id) : undefined
  const seen = new Set<string>()
  while (c && !seen.has(c.id)) {
    seen.add(c.id)
    d++
    c = c.parent_id ? byId.get(c.parent_id) : undefined
  }
  return d
}

export type Refusal = 'itself' | 'inside' | 'deep'

/** Can `id` (with everything inside it) go inside `parent` (null: top level)? Null when it can. */
export function cannotNest(id: string, parent: string | null, cats: TreeCat[]): Refusal | null {
  if (parent === null) return null
  if (parent === id) return 'itself'
  const kids = childrenOf(cats)
  if (descendantsOf(id, kids).has(parent)) return 'inside'
  const byId = new Map(cats.map((c) => [c.id, c]))
  if (depthOf(parent, byId) + 1 + heightOf(id, kids) > MAX_LEVELS) return 'deep'
  return null
}

export const REFUSAL_TEXT: Record<Refusal, string> = {
  itself: 'A category can’t go inside itself',
  inside: 'It can’t go inside something that’s inside it',
  deep: `Categories go ${MAX_LEVELS} levels deep at most`,
}

/** A row as the list shows it (only rows whose parents are open). */
export interface VisibleRow { id: string; depth: number; parent: string | null }

/** Where a drop goes: `parent` and the index among its children (after the dragged one leaves). */
export interface Drop {
  kind: 'into' | 'between'
  parent: string | null
  index: number
  /** The row it lands on (into), or the gap's row and side (between), and the depth drawn. */
  row: string | null
  side?: 'before' | 'after'
  depth: number
}

/**
 * Where the pointer would drop `drag`, over `rows[over]` at `frac` (0 top … 1 bottom of the row),
 * `levels` steps right (+) or left (-) of where the drag started. Null: nowhere it can go.
 */
export function dropAt(cats: TreeCat[], rows: VisibleRow[], drag: string, over: number, frac: number, levels: number): Drop | null {
  const kids = childrenOf(cats)
  const inside = descendantsOf(drag, kids)
  const list = rows.filter((r) => r.id !== drag && !inside.has(r.id))
  const target = rows[over]
  if (!target) return null
  // The dragged row (or something inside it) is under the pointer: it stays where it is,
  // unless you pull it left or right.
  if (target.id === drag || inside.has(target.id)) {
    const i = rows.findIndex((r) => r.id === drag)
    const above = list.filter((r) => rows.indexOf(r) < i).pop() ?? null
    const below = list.find((r) => rows.indexOf(r) > i) ?? null
    return gap(cats, kids, above, below, drag, rows[i].depth + levels, rows[i].depth)
  }
  const at = list.indexOf(target)
  const self = rows.find((r) => r.id === drag)!
  const want = self.depth + levels
  if (frac > 0.3 && frac < 0.7 && !cannotNest(drag, target.id, cats)) {
    const n = (kids.get(target.id) ?? []).filter((k) => k.id !== drag).length
    return { kind: 'into', parent: target.id, index: n, row: target.id, depth: target.depth + 1 }
  }
  if (frac < 0.5) return gap(cats, kids, list[at - 1] ?? null, target, drag, want, target.depth)
  return gap(cats, kids, target, list[at + 1] ?? null, drag, want, target.depth)
}

/**
 * A drop between `above` and `below`: any depth from `below`'s (it can't break into the middle of
 * a group) to one past `above`'s (as `above`'s first child), nearest to `want`, as deep as allowed.
 */
function gap(cats: TreeCat[], kids: Map<string | null, TreeCat[]>, above: VisibleRow | null, below: VisibleRow | null, drag: string, want: number, fallback: number): Drop | null {
  const lo = below ? below.depth : 0
  // Not as the first child of a closed category (its children are hidden: you'd lose it).
  const closedAbove = !!above && (kids.get(above.id) ?? []).some((k) => k.id !== drag) && below?.parent !== above.id
  const hi = above ? above.depth + (closedAbove ? 0 : 1) : 0
  if (lo > hi) return null
  const byId = new Map(cats.map((c) => [c.id, c]))
  const h = heightOf(drag, kids)
  const cap = MAX_LEVELS - h
  const tryDepth = (d: number): Drop | null => {
    if (d < lo || d > hi || d > cap) return null
    // The parent at depth d-1 is `above` or one of its ancestors.
    let parent: string | null = null
    let after: string | null = null // the sibling it goes after
    if (above) {
      if (d === above.depth + 1) parent = above.id
      else {
        let c: TreeCat | undefined = byId.get(above.id)
        while (c && depthOf(c.id, byId) > d) c = c.parent_id ? byId.get(c.parent_id) : undefined
        after = c?.id ?? null
        parent = c?.parent_id && byId.has(c.parent_id) ? c.parent_id : null
      }
    }
    if (cannotNest(drag, parent, cats)) return null
    const sibs = (kids.get(parent) ?? []).filter((k) => k.id !== drag)
    const index = after ? sibs.findIndex((s) => s.id === after) + 1 : 0
    return { kind: 'between', parent, index, row: above?.id ?? below?.id ?? null, side: above ? 'after' : 'before', depth: d }
  }
  // The allowed depth nearest to the one asked for (ties: the one it had).
  const start = Math.max(lo, Math.min(hi, want))
  const order = [start]
  for (let k = 1; k <= MAX_LEVELS + 1; k++) order.push(...(start - k >= fallback ? [start - k, start + k] : [start + k, start - k]))
  for (const d of order) {
    const hit = tryDepth(d)
    if (hit) return hit
  }
  return null
}

export interface Write { id: string; parent_id: string | null; position: number }

/**
 * The writes that put `id` at `index` among `parent`'s children: its own row, and the new
 * positions of the siblings it joined and left (only rows that change).
 */
export function moveWrites(cats: TreeCat[], id: string, parent: string | null, index: number): Write[] {
  if (cannotNest(id, parent, cats)) return []
  const kids = childrenOf(cats)
  const me = cats.find((c) => c.id === id)
  if (!me) return []
  const from = me.parent_id && cats.some((c) => c.id === me.parent_id) ? me.parent_id : null
  const out = new Map<string, Write>()
  const into = (kids.get(parent) ?? []).filter((c) => c.id !== id)
  into.splice(Math.max(0, Math.min(index, into.length)), 0, me)
  into.forEach((c, i) => {
    const p = c.id === id ? parent : c.parent_id
    if (c.position !== i || (c.id === id && from !== parent)) out.set(c.id, { id: c.id, parent_id: p, position: i })
  })
  if (from !== parent) {
    ;(kids.get(from) ?? []).filter((c) => c.id !== id).forEach((c, i) => {
      if (c.position !== i) out.set(c.id, { id: c.id, parent_id: c.parent_id, position: i })
    })
  }
  return [...out.values()]
}

/** The rows a list shows, in tree order, skipping what's inside closed categories. */
export function visibleRows(cats: TreeCat[], closed: Set<string>): VisibleRow[] {
  const kids = childrenOf(cats)
  const out: VisibleRow[] = []
  const walk = (p: string | null, depth: number, seen: Set<string>) => {
    for (const c of kids.get(p) ?? []) {
      if (seen.has(c.id)) continue
      seen.add(c.id)
      out.push({ id: c.id, depth, parent: p })
      if (!closed.has(c.id)) walk(c.id, depth + 1, seen)
    }
  }
  walk(null, 0, new Set())
  return out
}
