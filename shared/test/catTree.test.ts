import { cannotNest, dropAt, moveWrites, visibleRows, MAX_LEVELS, type TreeCat } from '../catTree'

let n = 0
function eq(a: unknown, b: unknown, what: string) {
  const x = JSON.stringify(a), y = JSON.stringify(b)
  if (x !== y) throw new Error(`${what}\n  got  ${x}\n  want ${y}`)
  n++
}
const c = (id: string, parent_id: string | null, position: number): TreeCat => ({ id, parent_id, position, name: id })
// Work > Code > Rust ; Work > Mail ; Fun > Games ; Social
const cats = [c('work', null, 0), c('code', 'work', 0), c('rust', 'code', 0), c('mail', 'work', 1), c('fun', null, 1), c('games', 'fun', 0), c('social', null, 2)]
const rows = visibleRows(cats, new Set())
eq(rows.map((r) => `${r.id}:${r.depth}`), ['work:0', 'code:1', 'rust:2', 'mail:1', 'fun:0', 'games:1', 'social:0'], 'tree order')
eq(visibleRows(cats, new Set(['work'])).map((r) => r.id), ['work', 'fun', 'games', 'social'], 'closed hides inside')

// Cycles and depth
eq(cannotNest('work', 'work', cats), 'itself', 'not inside itself')
eq(cannotNest('work', 'rust', cats), 'inside', 'not inside its own descendant')
eq(cannotNest('code', 'games', cats), 'deep', 'code has a child: under games would be 4 levels')
eq(cannotNest('mail', 'games', cats), null, 'a leaf can go 3 deep')
eq(cannotNest('mail', 'rust', cats), 'deep', 'never a 4th level')
eq(cannotNest('fun', null, cats), null, 'top level is always fine')
eq(MAX_LEVELS, 3, 'cap is 3 levels')

const at = (id: string) => rows.findIndex((r) => r.id === id)
// Middle of a row: nest into it, as its last child
const into = dropAt(cats, rows, 'social', at('fun'), 0.5, 0)
eq(into && [into.kind, into.parent, into.index], ['into', 'fun', 1], 'middle nests')
// Middle of a row it can't go into (too deep): falls back to the gap
const deep = dropAt(cats, rows, 'code', at('games'), 0.5, 0)
eq(deep && [deep.kind, deep.parent], ['between', 'fun'], 'too deep to nest: goes beside instead')
// Can't nest into its own child (the subtree is skipped, so the row under it is used)
const self = dropAt(cats, rows, 'work', at('rust'), 0.5, 0)
eq(self && [self.kind, self.parent, self.index], ['between', null, 0], 'over its own inside: stays where it is')
// Top edge: before, at that row's depth
const before = dropAt(cats, rows, 'social', at('fun'), 0.1, 0)
eq(before && [before.kind, before.parent, before.index, before.depth], ['between', null, 1, 0], 'top edge of fun: a top-level drag stays top level, after work')
const beforeIn = dropAt(cats, rows, 'social', at('fun'), 0.1, 1)
eq(beforeIn && [beforeIn.parent, beforeIn.index, beforeIn.depth], ['work', 2, 1], 'same gap, one level right: last inside work')
// Drag out to the left: mail (depth 1, last child of work) one level left -> top level after work
const out = dropAt(cats, rows, 'mail', at('mail'), 0.5, -1)
eq(out && [out.parent, out.index, out.depth], [null, 1, 0], 'drag left un-nests')
// Pulled far left from a nested row (more levels than there are): the nearest allowed, top level
const far = dropAt(cats, rows, 'rust', at('rust'), 0.6, -3)
eq(far && [far.parent, far.depth], ['work', 1], 'between rust and mail: depth 1 at least (mail is depth 1)')
const far2 = dropAt(cats, visibleRows(cats, new Set()), 'mail', at('mail'), 0.6, -3)
eq(far2 && [far2.parent, far2.index], [null, 1], 'mail pulled far left: top level after work')
// Drag right: fun one level right, over itself -> last child of work (after mail)
const inn = dropAt(cats, rows, 'fun', at('fun'), 0.5, 1)
eq(inn && [inn.parent, inn.index, inn.depth], ['work', 2, 1], 'drag right nests under the row above')
// Bottom edge of a row with open children: first child
const first = dropAt(cats, rows, 'social', at('fun'), 0.9, 0)
eq(first && [first.parent, first.index], ['fun', 0], 'bottom edge of an open parent: first inside')
// A closed parent: bottom edge goes after it, not inside where you can't see it
const rowsClosed = visibleRows(cats, new Set(['fun']))
const closedDrop = dropAt(cats, rowsClosed, 'mail', rowsClosed.findIndex((r) => r.id === 'fun'), 0.9, 0)
eq(closedDrop && [closedDrop.parent, closedDrop.index], [null, 2], 'closed parent: after it')

// Writes
eq(moveWrites(cats, 'social', 'fun', 1), [{ id: 'social', parent_id: 'fun', position: 1 }], 'nest: one write')
eq(moveWrites(cats, 'work', null, 2), [{ id: 'fun', parent_id: null, position: 0 }, { id: 'social', parent_id: null, position: 1 }, { id: 'work', parent_id: null, position: 2 }], 'reorder renumbers siblings')
eq(moveWrites(cats, 'code', null, 1), [{ id: 'code', parent_id: null, position: 1 }, { id: 'fun', parent_id: null, position: 2 }, { id: 'social', parent_id: null, position: 3 }, { id: 'mail', parent_id: 'work', position: 0 }], 'un-nest closes the gap it left')
eq(moveWrites(cats, 'work', 'rust', 0), [], 'a cycle writes nothing')
eq(moveWrites(cats, 'code', 'games', 0), [], 'too deep writes nothing')
// Rules and time roll up through parent_id: nothing else is written, so a category keeps its rules.
eq(Object.keys(moveWrites(cats, 'mail', 'fun', 0)[0]).sort(), ['id', 'parent_id', 'position'], 'only parent and position change')
console.log(`catTree: ok (${n})`)
