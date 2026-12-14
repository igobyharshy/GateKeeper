// The category tree on both layouts: which categories are folded (remembered on this device), the
// places "Move to…" offers, and the move itself (saved at once, with Undo).
import { useCallback, useState } from 'react'
import { cannotNest, childrenOf, moveWrites, type Drop } from '../../../../shared/catTree'
import type { Category } from '../../../../shared/model'
import { supabase } from '../../supabase'
import { useStore } from '../../store'

const KEY = 'gk.categories.closed'

/** Folded categories (their children hidden). */
export function useClosed(): [Set<string>, (id: string) => void] {
  const [closed, setClosed] = useState<Set<string>>(() => {
    try { return new Set(JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[]) } catch { return new Set() }
  })
  const toggle = useCallback((id: string) => setClosed((now) => {
    const n = new Set(now)
    if (n.has(id)) n.delete(id)
    else n.add(id)
    try { localStorage.setItem(KEY, JSON.stringify([...n])) } catch { /* private mode */ }
    return n
  }), [])
  return [closed, toggle]
}

export type MoveTarget = { kind: 'up' | 'down' } | { kind: 'into'; parent: string | null }

/** "Move to…": up, down, the top level, and every category it may go inside, in tree order. */
export function moveOptions(cats: Category[], id: string): { target: MoveTarget; label: string; depth: number; current: boolean; color?: string | null }[] {
  const me = cats.find((c) => c.id === id)
  if (!me) return []
  const kids = childrenOf(cats)
  const parent = me.parent_id && cats.some((c) => c.id === me.parent_id) ? me.parent_id : null
  const sibs = kids.get(parent) ?? []
  const at = sibs.findIndex((c) => c.id === id)
  const out: ReturnType<typeof moveOptions> = []
  if (at > 0) out.push({ target: { kind: 'up' }, label: 'Up one place', depth: 0, current: false })
  if (at >= 0 && at < sibs.length - 1) out.push({ target: { kind: 'down' }, label: 'Down one place', depth: 0, current: false })
  out.push({ target: { kind: 'into', parent: null }, label: 'Top level', depth: 0, current: parent === null })
  const walk = (p: string | null, depth: number) => {
    for (const c of kids.get(p) ?? []) {
      if (c.id === id) continue // nor anything inside it
      if (!cannotNest(id, c.id, cats)) out.push({ target: { kind: 'into', parent: c.id }, label: c.name, depth: depth + 1, current: parent === c.id, color: c.color })
      walk(c.id, depth + 1)
    }
  }
  walk(null, 0)
  return out
}

/** Moves a category (a drop, or a pick from "Move to…"), then says where it went, with Undo. */
export function useMoveCategory(fail?: (msg: string | null) => void) {
  const { categories, catIndex, reload, toast } = useStore()
  const write = async (rows: { id: string; parent_id: string | null; position: number }[]) => {
    const res = await Promise.all(rows.map((w) => supabase.from('categories').update({ parent_id: w.parent_id, position: w.position }).eq('id', w.id)))
    const err = res.find((r) => r.error)?.error
    if (fail) fail(err ? err.message : null)
    else if (err) toast(err.message)
    return !err
  }
  return async (id: string, to: Drop | MoveTarget) => {
    const me = catIndex.byId.get(id)
    if (!me) return
    const from = me.parent_id && catIndex.byId.has(me.parent_id) ? me.parent_id : null
    const sibs = catIndex.children.get(from) ?? []
    const at = sibs.findIndex((c) => c.id === id)
    let parent: string | null, index: number
    if (to.kind === 'up' || to.kind === 'down') { parent = from; index = at + (to.kind === 'up' ? -1 : 1) }
    else if (to.kind === 'into' && !('index' in to)) { parent = to.parent; index = (catIndex.children.get(to.parent) ?? []).filter((c) => c.id !== id).length }
    else { parent = (to as Drop).parent; index = (to as Drop).index }
    const writes = moveWrites(categories, id, parent, index)
    if (!writes.length) return
    const before = writes.map((w) => { const c = catIndex.byId.get(w.id)!; return { id: c.id, parent_id: c.parent_id, position: c.position } })
    if (!(await write(writes))) { await reload(); return }
    await reload()
    if (parent === from) return // a reorder shows itself
    const where = parent ? `into ${catIndex.byId.get(parent)?.name ?? 'a category'}` : 'to the top level'
    toast(`Moved ${me.name} ${where}`, { action: { label: 'Undo', run: async () => { await write(before); await reload() } } })
  }
}
