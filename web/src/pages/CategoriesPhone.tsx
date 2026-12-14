// Categories on a phone: wires the screens in web/src/settings/categories/ to the store and
// Supabase. Computers keep their own page (Categories.tsx). Every change saves as it's made.
import { useEffect, useMemo, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useStore } from '../store'
import { StrictBanner, useLock } from '../strict'
import { supabase } from '../supabase'
import type { Category } from '../../../shared/model'
import { describeRule, ruleMatches, sameRule, specificity, type Rule } from '../../../shared/rules'
import { bandOf, categorize, indexCategories, isPhoneBrowser, pathOf, ratingOf, subjectOf, UNCATEGORIZED, type ChannelTime, type Item } from '../../../shared/stats'
import { appSiteOf, socialSite } from '../../../shared/breakdown'
import { SiteBreakdown } from '../report/breakdown'
import { rememberCount, useBack } from '../ui/kit'
import { CategoryList } from '../settings/categories/List'
import { CategoryEditor } from '../settings/categories/Editor'
import { NotSortedList } from '../settings/categories/NotSorted'
import { NEW, type CatOption, type CatRow, type ItemRow, type TestResult } from '../settings/categories/model'
import { CATEGORY_COLORS, cleanRules as clean, useCategoryDraft, useDeleteCategory, useFailure } from '../settings/categories/useCategoryDraft'

const LOCKED_LINE = 'Categories can’t change while Strict Mode is on.'

interface Usage { items: Item[]; byCategory: Map<string, number>; pending: boolean }

export function CategoriesPhone({ id, usage }: { id?: string; usage: Usage }) {
  const state = useLocation().state as { editorKey?: string } | null
  if (!id) return <ListPhone usage={usage} />
  if (id === UNCATEGORIZED) return <NotSortedPhone usage={usage} />
  // A new category keeps its page (and the field you're typing in) when it's created and gets its address.
  return <EditorPhone key={state?.editorKey ?? id} id={id} usage={usage} />
}

/** Every category in tree order, as options to pick. */
function useOptions(exclude: Set<string> = new Set()): CatOption[] {
  const { catIndex } = useStore()
  const out: CatOption[] = []
  const walk = (p: string | null, depth: number) => {
    for (const c of catIndex.children.get(p) ?? []) {
      if (exclude.has(c.id)) continue
      out.push({ id: c.id, label: c.name, depth, color: c.color ?? bandOf(ratingOf(c.id, catIndex)).color, feeling: bandOf(ratingOf(c.id, catIndex)).name })
      walk(c.id, depth + 1)
    }
  }
  walk(null, 0)
  return out
}

function ListPhone({ usage }: { usage: Usage }) {
  const { catIndex, categories, settings, loaded, reload } = useStore()
  const { locked } = useLock()
  const nav = useNavigate()
  const back = useBack('/settings')
  const [save, fail] = useFailure()
  useEffect(() => { if (loaded) rememberCount('categories', Math.max(1, categories.length)) }, [loaded, categories.length])
  const rows: CatRow[] = []
  const walk = (p: string | null, depth: number) => {
    for (const c of catIndex.children.get(p) ?? []) {
      const r = ratingOf(c.id, catIndex)
      const from = c.rating == null ? pathOf(c.id, catIndex).slice(0, -1).reverse().find((x) => x.rating != null) : undefined
      rows.push({ id: c.id, name: c.name, parentId: p, depth, color: c.color ?? bandOf(r).color, feeling: bandOf(r).name, inheritedFrom: from?.name,
        seconds: usage.pending ? null : usage.byCategory.get(c.id) ?? 0 })
      walk(c.id, depth + 1)
    }
  }
  walk(null, 0)
  const move = async (id: string, dir: -1 | 1) => {
    const p = catIndex.byId.get(id)?.parent_id ?? null
    const list = [...(catIndex.children.get(p && catIndex.byId.has(p) ? p : null) ?? [])]
    const at = list.findIndex((c) => c.id === id)
    const to = at + dir
    if (at < 0 || to < 0 || to >= list.length) return
    ;[list[at], list[to]] = [list[to], list[at]]
    const changed = list.map((c, i) => ({ c, i })).filter(({ c, i }) => c.position !== i)
    const res = await Promise.all(changed.map(({ c, i }) => supabase.from('categories').update({ position: i }).eq('id', c.id)))
    const err = res.find((r) => r.error)?.error
    fail(err ? err.message : null, () => void move(id, dir))
    await reload()
  }
  const test = (q: string): TestResult => {
    const subject = { app: q, appName: q, title: q, domain: q.replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0], url: q, page: q }
    const win = categorize(subject, catIndex)
    if (win === UNCATEGORIZED) return { winner: null, others: [] }
    const best = (c: Category) => (c.rules ?? []).filter((r) => ruleMatches(r, subject)).sort((a, b) => specificity(b) - specificity(a))[0]
    const w = catIndex.byId.get(win)!
    const wr = best(w)!
    const path = (cid: string) => pathOf(cid, catIndex).map((c) => c.name).join(' › ')
    const others = [...catIndex.byId.values()].filter((c) => c.id !== win).map((c) => ({ c, r: best(c) })).filter((x) => x.r)
      .map(({ c, r }) => ({ path: path(c.id), rule: describeRule(r!),
        why: specificity(r!) < specificity(wr) ? `less specific than ${w.name}’s rule` : (catIndex.depth.get(c.id) ?? 0) < (catIndex.depth.get(win) ?? 0) ? `${w.name} sits deeper` : `${w.name} is listed first` }))
    const r = ratingOf(win, catIndex)
    return { winner: { path: path(win), rule: describeRule(wr), feeling: bandOf(r).name, color: w.color ?? bandOf(r).color }, others }
  }
  return (
    <CategoryList rows={rows} loading={!loaded} locked={locked} save={save} onBack={back}
      notice={<StrictBanner lockedLine={LOCKED_LINE} />}
      notSorted={{ seconds: usage.pending ? null : usage.byCategory.get(UNCATEGORIZED) ?? 0, feeling: bandOf(settings?.uncategorized_rating ?? 5).name }}
      onOpen={(id) => nav(`/categories/${id}`)} onNotSorted={() => nav(`/categories/${UNCATEGORIZED}`)} onNew={() => nav(`/categories/${NEW}`)}
      onMove={(id, dir) => void move(id, dir)} test={test} />
  )
}

function EditorPhone({ id, usage }: { id: string; usage: Usage }) {
  const { categories, catIndex, loaded, reload, toast } = useStore()
  const { locked } = useLock()
  const nav = useNavigate()
  const back = useBack('/categories')
  const { draft, change, save, fail, cancelPending } = useCategoryDraft(id)
  const removeCategory = useDeleteCategory(fail)

  const descendants = useMemo(() => {
    const out = new Set<string>()
    const walk = (p: string) => (catIndex.children.get(p) ?? []).forEach((k) => { out.add(k.id); walk(k.id) })
    if (draft?.id) walk(draft.id)
    return out
  }, [catIndex, draft?.id])
  const parents = useOptions(new Set([...(draft?.id ? [draft.id] : []), ...descendants]))
  const others = useOptions(new Set(draft?.id ? [draft.id] : []))

  const setRules = async (catId: string, rules: Rule[]) => {
    const res = await supabase.from('categories').update({ rules: clean(rules) }).eq('id', catId)
    if (res.error) { fail(res.error.message); return false }
    return true
  }
  const nameOf = (cid: string) => catIndex.byId.get(cid)?.name ?? 'Category'

  const preview = useMemo((): ItemRow[] | null => {
    if (!draft || usage.pending) return null
    const self = draft.id ?? NEW
    const base = draft.id ? categories.find((c) => c.id === draft.id) : undefined
    const cat = { ...(base ?? {}), id: self, name: draft.name, rating: draft.rating, color: draft.color, parent_id: draft.parentId, rules: clean(draft.rules), position: base?.position ?? 999 } as Category
    const idx = indexCategories([...categories.filter((x) => x.id !== self), cat], catIndex.uncategorizedRating)
    const out: ItemRow[] = []
    for (const it of usage.items) {
      const titles = it.titles.size ? [...it.titles.keys()] : ['']
      const row = { device_id: '', source: it.source, app: it.app, app_name: it.label, domain: it.domain, seconds: 0 }
      if (titles.some((t) => categorize(subjectOf({ ...row, title: t }), idx) === self)) {
        const site = it.pages?.length ? socialSite(it.domain) ?? (it.source === 'app' ? appSiteOf(it.app, isPhoneBrowser(it.app)) : null) : null
        out.push({ key: it.key, label: it.label, icon: it.source === 'web' ? 'web' : it.source === 'app' ? 'phone' : 'pc', seconds: it.seconds,
          detail: site ? <SiteBreakdown site={site} pages={it.pages!} /> : undefined,
          detailLabel: site ? (site === 'youtube' ? 'Channels and videos' : site === 'reddit' ? 'Communities and posts' : 'Accounts and posts') : undefined })
        continue
      }
      for (const ch of it.channels.values())
        if (categorize(subjectOf({ ...row, title: '', yt_channel: ch.raw }), idx) === self) out.push({ key: `${it.key}|${ch.key}`, label: ch.name, icon: 'video', seconds: ch.seconds, detailLabel: 'YouTube channel' })
    }
    return out.sort((a, b) => b.seconds - a.seconds)
  }, [draft, usage, categories, catIndex])

  const status = !loaded && id !== NEW ? 'loading' : !draft ? 'gone' : 'ready'
  const parent = draft?.parentId ? catIndex.byId.get(draft.parentId) : undefined
  return (
    <CategoryEditor cat={draft} status={status} locked={locked} save={save} onBack={back} colors={CATEGORY_COLORS}
      notice={<StrictBanner lockedLine={LOCKED_LINE} />}
      parents={parents} others={others} insideCount={descendants.size} preview={preview}
      inherit={parent ? { name: parent.name, rating: ratingOf(parent.id, catIndex) } : null}
      alsoIn={(rule) => categories.filter((c) => c.id !== draft?.id && (c.rules ?? []).some((r) => sameRule(r, rule))).map((c) => ({ id: c.id, name: c.name }))}
      onChange={change}
      onRemoveRules={(gone) => {
        if (!draft) return
        const before = draft.rules
        change({ rules: draft.rules.filter((r) => !gone.includes(r)) })
        const what = gone.length === 1 ? gone[0].label || gone[0].value : `${gone.length} rules`
        toast(`${what} removed`, { action: { label: 'Undo', run: () => change({ rules: before }) } })
      }}
      onMoveRules={async (moved, toId) => {
        if (!draft) return
        const target = catIndex.byId.get(toId)
        if (!target) return
        const before = draft.rules, beforeThere = target.rules
        change({ rules: draft.rules.filter((r) => !moved.includes(r)) })
        const add = moved.filter((r) => !target.rules.some((x) => sameRule(x, r)))
        if (add.length && !(await setRules(toId, [...target.rules, ...add]))) return
        await reload()
        const what = moved.length === 1 ? moved[0].label || moved[0].value : `${moved.length} rules`
        toast(`${what} moved to ${target.name}`, { action: { label: 'Undo', run: async () => {
          await setRules(toId, beforeThere)
          change({ rules: before })
        } } })
      }}
      onTakeRule={async (rule, fromId) => {
        if (!draft) return
        const from = catIndex.byId.get(fromId)
        if (from && !(await setRules(fromId, from.rules.filter((r) => !sameRule(r, rule))))) return
        change({ rules: [...draft.rules, rule] })
        toast(`${rule.value} moved here from ${nameOf(fromId)}`)
      }}
      onDelete={async () => {
        if (!draft?.id) return
        cancelPending()
        if (await removeCategory(draft.id, draft.name, descendants)) nav('/categories', { replace: true })
      }} />
  )
}

function NotSortedPhone({ usage }: { usage: Usage }) {
  const { settings, saveSettings, catIndex, reload, toast } = useStore()
  const { locked } = useLock()
  const nav = useNavigate()
  const back = useBack('/categories')
  const [save, fail] = useFailure()
  const options = useOptions()
  const rules = useRef(new Map<string, Rule>())
  const ruleFor = (it: Item): Rule => (it.source === 'web' && it.domain ? { field: 'domain', op: 'equals', value: it.domain } : { field: 'app', op: 'equals', value: it.app })
  const channelRule = (ch: ChannelTime): Rule => {
    const value = ch.handle || ch.id || ch.name
    return { field: 'ytChannel', op: 'equals', value, ...(ch.name && ch.name !== value ? { label: ch.name } : {}) }
  }
  let more = 0
  const items: ItemRow[] | null = usage.pending ? null : (() => {
    const out: ItemRow[] = []
    rules.current.clear()
    const all = usage.items
      .map((it) => ({ it, channels: [...it.channels.values()].filter((ch) => ch.categoryId === UNCATEGORIZED).sort((a, b) => b.seconds - a.seconds) }))
      .filter((x) => x.it.categoryId === UNCATEGORIZED || x.channels.length > 0)
    more = Math.max(0, all.length - 40)
    for (const { it, channels } of all.slice(0, 40)) {
      if (it.categoryId === UNCATEGORIZED) {
        out.push({ key: it.key, label: it.label, sub: it.source === 'web' ? it.domain ?? undefined : it.app, icon: it.source === 'web' ? 'web' : it.source === 'app' ? 'phone' : 'pc', seconds: it.seconds })
        rules.current.set(it.key, ruleFor(it))
      }
      for (const ch of channels.slice(0, 25)) {
        const key = `${it.key}|${ch.key}`
        out.push({ key, label: ch.name, sub: `YouTube channel${ch.handle && ch.handle !== ch.name ? ` · ${ch.handle}` : ''}`, icon: 'video', seconds: ch.seconds, nested: it.categoryId === UNCATEGORIZED })
        rules.current.set(key, channelRule(ch))
      }
      more += Math.max(0, channels.length - 25)
    }
    return out
  })()
  return (
    <NotSortedList rating={settings?.uncategorized_rating ?? 5} items={items} more={more} categories={options} locked={locked} save={save} onBack={back}
      notice={<StrictBanner lockedLine={LOCKED_LINE} />}
      onRate={async (v) => { const err = await saveSettings({ uncategorized_rating: v }); fail(err) }}
      onAssign={async (it, catId) => {
        const rule = rules.current.get(it.key)
        if (!rule) return
        if (catId === NEW) { nav(`/categories/${NEW}`, { state: { name: it.label, rule } }); return }
        const cat = catIndex.byId.get(catId)
        if (!cat) return
        const res = await supabase.from('categories').update({ rules: [...cat.rules, rule] }).eq('id', cat.id)
        if (res.error) { fail(res.error.message); return }
        fail(null)
        await reload()
        toast(`${it.label} → ${cat.name}`, { action: { label: 'Undo', run: async () => {
          const now = catIndex.byId.get(cat.id)?.rules ?? cat.rules
          await supabase.from('categories').update({ rules: now.filter((r) => !sameRule(r, rule)) }).eq('id', cat.id)
          await reload()
        } } })
      }} />
  )
}
