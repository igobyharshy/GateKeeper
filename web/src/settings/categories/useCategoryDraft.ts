// A category being edited, saved as it changes, on phones and computers alike: changes are written
// 400 ms after the last one, a new category exists once it has a name, and a failed write can be retried.
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useStore } from '../../store'
import { supabase } from '../../supabase'
import type { Category } from '../../../../shared/model'
import type { Rule } from '../../../../shared/rules'
import type { SaveState } from '../You'
import { NEW, type CatDraft } from './model'

export const CATEGORY_COLORS = ['#c62828', '#e8710a', '#c49000', '#6b7a2a', '#2e7d32', '#00796b', '#0b57d0', '#495d92', '#6750a4', '#c2185b', '#7a5a2e', '#546e7a']

/** Rules as they are stored: values trimmed, empty ones and empty "and" parts dropped. */
export const cleanRules = (rules: Rule[]) => rules
  .map((r) => ({ ...r, value: r.value.trim(), and: (r.and ?? []).map((a) => ({ ...a, value: a.value.trim() })).filter((a) => a.value) }))
  .filter((r) => r.value)
  .map((r) => (r.and.length ? r : (({ and: _and, ...rest }) => rest)(r)))

/** A failed write: its message and a retry of the same thing. */
export function useFailure(): [SaveState, (msg: string | null, retry?: () => void) => void] {
  const [f, setF] = useState<{ msg: string; retry?: () => void } | null>(null)
  return [{ error: f?.msg ?? null, onRetry: f?.retry ? () => { setF(null); f.retry!() } : undefined }, (msg, retry) => setF(msg ? { msg, retry } : null)]
}

export const draftOf = (c: Category): CatDraft => ({ id: c.id, name: c.name, rating: c.rating, color: c.color ?? CATEGORY_COLORS[6], parentId: c.parent_id, rules: c.rules ?? [] })

/** [id] is a category id or NEW. A seed (from Not sorted's "New category…") gives a new one its name and first rule. */
export function useCategoryDraft(id: string) {
  const { categories, catIndex, reload } = useStore()
  const nav = useNavigate()
  const loc = useLocation()
  const [save, fail] = useFailure()
  const seed = (loc.state ?? null) as { name?: string; rule?: Rule } | null
  const existing = id === NEW ? undefined : categories.find((c) => c.id === id)
  const [draft, setDraft] = useState<CatDraft | null>(() => (existing ? draftOf(existing)
    : id === NEW ? { id: null, name: seed?.name ?? '', rating: 5, color: CATEGORY_COLORS[6], parentId: null, rules: seed?.rule ? [seed.rule] : [] } : null))
  // Writes waiting or on their way: the draft is ahead of the store until they've landed.
  const busy = useRef(0)
  const timer = useRef<number | undefined>(undefined)
  const latest = useRef(draft)
  latest.current = draft
  useEffect(() => { if (existing && busy.current === 0 && !timer.current) setDraft(draftOf(existing)) }, [existing]) // eslint-disable-line react-hooks/exhaustive-deps

  const write = async (d: CatDraft) => {
    busy.current++
    const row = { name: d.name.trim() || 'Untitled', rating: d.rating, color: d.color, parent_id: d.parentId, rules: cleanRules(d.rules) }
    if (!d.id) {
      const position = catIndex.children.get(d.parentId)?.length ?? 0
      const res = await supabase.from('categories').insert({ ...row, position }).select('id').single()
      busy.current--
      if (res.error) { fail(res.error.message, () => void write(latest.current ?? d)); return }
      fail(null)
      const newId = (res.data as { id: string }).id
      setDraft((cur) => (cur ? { ...cur, id: newId } : cur))
      await reload()
      nav(`/categories/${newId}`, { replace: true, state: { editorKey: loc.pathname } })
      return
    }
    // Where it sits is changed only by dragging or "Move to…" (settings/categories/tree.ts), never
    // here: a write still waiting must not put it back where it was.
    const { parent_id: _parent, ...fields } = row
    const res = await supabase.from('categories').update(fields).eq('id', d.id)
    busy.current--
    fail(res.error ? res.error.message : null, () => void write(latest.current ?? d))
    if (busy.current === 0) await reload()
  }
  const creating = useRef(false)
  const change = (patch: Partial<CatDraft>) => {
    if (!draft) return
    const next = { ...draft, ...patch }
    setDraft(next)
    // A new category exists once it has a name; until then its choices wait in the draft.
    if (!next.id) {
      if (next.name.trim() && !creating.current) { creating.current = true; void write(next).finally(() => { creating.current = false }) }
      return
    }
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => { timer.current = undefined; void write(latest.current!) }, 400)
  }
  /** Drops a change still waiting (the category is being deleted). */
  const cancelPending = () => { window.clearTimeout(timer.current); timer.current = undefined }
  // Leaving with a change still waiting: write it now.
  useEffect(() => () => { if (timer.current) { window.clearTimeout(timer.current); timer.current = undefined; if (latest.current?.id) void write(latest.current) } }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // Opened from Not sorted with a name and a rule: it's ready, so it exists.
  useEffect(() => { if (id === NEW && seed?.name && draft && !draft.id) change({}) }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return { draft, change, save, fail, cancelPending }
}

/** Deletes a category and everything inside it, with Undo (puts them all back, parents first). False when it failed. */
export function useDeleteCategory(fail: (msg: string | null) => void) {
  const { categories, catIndex, reload, toast } = useStore()
  return async (id: string, name: string, inside: Iterable<string>): Promise<boolean> => {
    const gone = [id, ...inside].map((cid) => categories.find((c) => c.id === cid)).filter(Boolean) as Category[]
    gone.sort((a, b) => (catIndex.depth.get(a.id) ?? 0) - (catIndex.depth.get(b.id) ?? 0))
    const res = await supabase.from('categories').delete().eq('id', id)
    if (res.error) { fail(res.error.message); return false }
    await reload()
    toast(`${name || 'Category'} deleted`, { action: { label: 'Undo', run: async () => {
      const r = await supabase.from('categories').insert(gone.map(({ kind: _kind, ...c }) => c))
      if (r.error) toast(r.error.message)
      await reload()
    } } })
    return true
  }
}
