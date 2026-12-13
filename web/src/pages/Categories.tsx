// Categories: sort time any way you like and rate how you feel about each one (0–10).
import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { useStore } from '../store'
import { StrictBanner, useLock } from '../strict'
import { supabase } from '../supabase'
import { addKey, dayData, todayKey, useDays } from '../data'
import type { Category } from '../../../shared/model'
import { describeRule, ruleMatches, sameRule, type Rule } from '../../../shared/rules'
import { bandOf, categorize, fmtDuration, indexCategories, isPhoneBrowser, pathOf, ratingOf, subjectOf, UNCATEGORIZED, type ChannelTime, type Item } from '../../../shared/stats'
import { RuleList } from '../components/RuleEditor'
import { Icon } from '../ui/Icon'
import { WorthPicker } from '../activity/Where'
import { Btn, Confirm, Field, IBtn, Select, Skeleton, TopBar, cx, lastCount, lastHeight, rememberCount, rememberHeight, useBack, useEsc, useNarrow } from '../ui/kit'
import { RatingChip } from '../report/parts'
import { SiteBreakdown } from '../report/breakdown'
import { appSiteOf, socialSite } from '../../../shared/breakdown'
import { CategoriesPhone } from './CategoriesPhone'

const COLORS = ['#c62828', '#e8710a', '#c49000', '#6b7a2a', '#2e7d32', '#00796b', '#0b57d0', '#495d92', '#6750a4', '#c2185b', '#7a5a2e', '#546e7a']
const NEW = 'new'

export default function Categories() {
  const { id } = useParams()
  const nav = useNavigate()
  const { categories, catIndex, settings, deviceMap, loaded } = useStore()
  const today = todayKey(settings?.day_start_minute ?? 0)
  const { days, loading: usageLoading } = useDays(addKey(today, -6), addKey(today, 1))
  const usagePending = !loaded || (usageLoading && !days.length)
  // Last 7 days of apps and sites, to preview what a category catches.
  const week = useMemo(() => dayData(today, days.flatMap((d) => d.rows), catIndex, deviceMap), [days, catIndex, deviceMap, today])
  const selected = id ?? (categories[0]?.id || UNCATEGORIZED)
  const { locked } = useLock()
  // A phone: the list, and a category on its own page (not an editor far down the list).
  const phone = useNarrow()
  const toSettings = useBack('/settings')
  // A phone: its own screens (web/src/settings/categories/ via CategoriesPhone.tsx).
  if (phone) return <CategoriesPhone id={id} usage={{ items: week.stats.items, byCategory: week.stats.byCategory, pending: usagePending }} />
  if (phone && id) {
    const name = id === NEW ? 'New category' : id === UNCATEGORIZED ? 'Not sorted' : categories.find((c) => c.id === id)?.name ?? 'Category'
    return (
      <>
        <TopBar title={name} back={() => nav('/categories', { replace: true })} />
        <StrictBanner />
        {id === UNCATEGORIZED ? <UncategorizedPane items={week.stats.items} /> : <Editor key={id} id={id} items={week.stats.items} usagePending={usagePending} />}
      </>
    )
  }

  return (
    <>
      {phone ? (
        <TopBar title="Categories" back={toSettings}
          actions={<IBtn icon="add" label="New category" disabled={locked} onClick={() => nav(`/categories/${NEW}`)} />} />
      ) : (
        <div className="page-head v2">
          <IBtn icon="back" label="Back" onClick={() => (history.length > 1 ? nav(-1) : nav('/settings'))} />
          <div className="title"><h1 className="t-hl">Categories</h1></div>
          <div className="actions"><Btn kind="tonal" icon="add" disabled={locked} onClick={() => nav(`/categories/${NEW}`)}>New category</Btn></div>
        </div>
      )}
      <StrictBanner />
      <div className="cat-layout">
        <div className="col gap-16">
          <div className="card">
            <Tree selected={phone ? '' : selected} week={week.stats.byCategory} onPick={(c) => nav(`/categories/${c}`)} />
          </div>
          <Tester />
        </div>
        {phone ? null : selected === UNCATEGORIZED ? <UncategorizedPane items={week.stats.items} /> : (
          <Editor key={selected} id={selected} items={week.stats.items} usagePending={usagePending} />
        )}
      </div>
    </>
  )
}

function Tree({ selected, week, onPick }: { selected: string; week: Map<string, number>; onPick: (id: string) => void }) {
  const { catIndex, settings, reload, toast, loaded, categories } = useStore()
  const narrow = useNarrow()
  useEffect(() => { if (loaded) rememberCount('categories', categories.length + 1) }, [loaded, categories.length])
  const [closed, setClosed] = useState<Set<string>>(new Set())
  // Drag a category up or down among its siblings; the order is yours, not alphabetical.
  const [drag, setDrag] = useState<string | null>(null)
  const [drop, setDrop] = useState<{ id: string; after: boolean } | null>(null)
  const parentOf = (id: string) => catIndex.byId.get(id)?.parent_id ?? null
  const move = async (id: string, target: string, after: boolean) => {
    const p = parentOf(id)
    if (id === target || parentOf(target) !== p) return
    const list = (catIndex.children.get(p && catIndex.byId.has(p) ? p : null) ?? []).filter((c) => c.id !== id)
    const at = list.findIndex((c) => c.id === target) + (after ? 1 : 0)
    list.splice(at, 0, catIndex.byId.get(id)!)
    const changed = list.map((c, i) => ({ c, i })).filter(({ c, i }) => c.position !== i)
    const res = await Promise.all(changed.map(({ c, i }) => supabase.from('categories').update({ position: i }).eq('id', c.id)))
    const err = res.find((r) => r.error)
    if (err?.error) toast(err.error.message)
    await reload()
  }
  const rows: ReactNode[] = []
  const walk = (parent: string | null, depth: number) => {
    for (const c of catIndex.children.get(parent) ?? []) {
      const kids = (catIndex.children.get(c.id) ?? []).length > 0
      const isClosed = closed.has(c.id)
      const sibling = drag && drag !== c.id && parentOf(drag) === parentOf(c.id)
      rows.push(
        <div key={c.id} className={cx('cat-node state', selected === c.id && 'sel', drag === c.id && 'dragging', drop?.id === c.id && (drop.after ? 'drop-after' : 'drop-before'))}
          style={{ paddingLeft: 8 + depth * 18 }} role="button" tabIndex={0} draggable
          onDragStart={(e) => { setDrag(c.id); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', c.id) }}
          onDragEnd={() => { setDrag(null); setDrop(null) }}
          onDragOver={(e) => {
            if (!sibling) return
            e.preventDefault()
            const r = e.currentTarget.getBoundingClientRect()
            const after = e.clientY > r.top + r.height / 2
            if (drop?.id !== c.id || drop.after !== after) setDrop({ id: c.id, after })
          }}
          onDrop={(e) => { e.preventDefault(); if (drag && drop) void move(drag, drop.id, drop.after); setDrag(null); setDrop(null) }}
          onClick={() => onPick(c.id)} onKeyDown={(e) => e.key === 'Enter' && onPick(c.id)}>
          <Icon name="drag" size={16} className="grip" />
          <span className="tw" onClick={(e) => {
            if (!kids) return
            e.stopPropagation()
            const n = new Set(closed)
            if (isClosed) n.delete(c.id)
            else n.add(c.id)
            setClosed(n)
          }}>{kids ? <Icon name={isClosed ? 'chevRight' : 'chevDown'} /> : null}</span>
          <span className="sw" style={{ background: c.color ?? bandOf(ratingOf(c.id, catIndex)).color }} />
          <span className="t-bm">{c.name}</span>
          <span className="t-bs band-word" style={{ '--band': bandOf(ratingOf(c.id, catIndex)).color } as CSSProperties}>{bandOf(ratingOf(c.id, catIndex)).name}</span>
          <span className="t-bs c-muted t-num" style={{ minWidth: 48, textAlign: 'right' }}>{week.get(c.id) ? fmtDuration(week.get(c.id)!) : ''}</span>
        </div>,
      )
      if (!isClosed) walk(c.id, depth + 1)
    }
  }
  walk(null, 0)
  if (narrow && !loaded) return (
    <div className="cat-tree">
      <div className="row t-bs c-muted" style={{ padding: '6px 8px' }}><span className="grow" /><span>Last 7 days</span></div>
      <Skeleton variant="box" height={`calc(${lastCount('categories', 10)} * var(--skel-cat-row) + var(--space-1))`} />
    </div>
  )
  return (
    <div className="cat-tree">
      <div className="row t-bs c-muted" style={{ padding: '6px 8px' }}><span className="grow" /><span>Last 7 days</span></div>
      {rows}
      <div className={cx('cat-node state', selected === UNCATEGORIZED && 'sel')} role="button" tabIndex={0} onClick={() => onPick(UNCATEGORIZED)} style={{ marginTop: 6 }}>
        <span className="grip-space" />
        <span className="tw" />
        <span className="sw" style={{ background: 'var(--outline-variant)' }} />
        <span className="t-bm">Not sorted</span>
        <span className="t-bs band-word" style={{ '--band': bandOf(settings?.uncategorized_rating ?? 5).color } as CSSProperties}>{bandOf(settings?.uncategorized_rating ?? 5).name}</span>
        <span className="t-bs c-muted t-num" style={{ minWidth: 48, textAlign: 'right' }}>{week.get(UNCATEGORIZED) ? fmtDuration(week.get(UNCATEGORIZED)!) : ''}</span>
      </div>
    </div>
  )
}

/** Type anything and see which category wins, and why. */
function Tester() {
  const { catIndex } = useStore()
  const [q, setQ] = useState('')
  const subject = { app: q, appName: q, title: q, domain: q.replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0], url: q, page: q }
  const id = q.trim() ? categorize(subject, catIndex) : null
  const rule = id && id !== UNCATEGORIZED ? catIndex.byId.get(id)!.rules.find((r) => ruleMatches(r, subject)) : null
  return (
    <div className="card pad tester">
      <span className="t-tm">Test</span>
      <Field value={q} onChange={setQ} placeholder="An app, site or title" sm />
      {id && (
        <div className="result">
          <Icon name={id === UNCATEGORIZED ? 'info' : 'checkCircle'} size={18} className={id === UNCATEGORIZED ? 'c-muted' : 'c-primary'} />
          <span className="grow">{id === UNCATEGORIZED ? 'Not sorted' : pathOf(id, catIndex).map((c) => c.name).join(' › ')}{rule && <span className="c-muted"> · {describeRule(rule)}</span>}</span>
          {id !== UNCATEGORIZED && <RatingChip rating={ratingOf(id, catIndex)} />}
        </div>
      )}
    </div>
  )
}

/**
 * A category's editor. It mounts only once the category is there (its fields start from it), and
 * shows the editor's own height until then, so nothing is empty and then filled.
 */
function Editor({ id, items, usagePending }: { id: string; items: Item[]; usagePending: boolean }) {
  const { categories, loaded } = useStore()
  if (id !== NEW && !categories.some((c) => c.id === id)) {
    if (!loaded) return <Skeleton variant="box" height={lastHeight('category-editor') ? `${lastHeight('category-editor')}px` : 'var(--skel-editor)'} />
    return <div className="card pad"><span className="t-bm c-muted">This category isn’t there any more.</span></div>
  }
  return <EditorForm id={id} items={items} usagePending={usagePending} />
}

function EditorForm({ id, items, usagePending }: { id: string; items: Item[]; usagePending: boolean }) {
  const { categories, catIndex, reload, toast } = useStore()
  const { locked } = useLock()
  const nav = useNavigate()
  const isNew = id === NEW
  const existing = categories.find((c) => c.id === id)
  // "Add to… › New category…" in the uncategorized list hands over a name and its first rule.
  const seed = (useLocation().state ?? null) as { name?: string; rule?: Rule } | null
  const [c, setC] = useState<Partial<Category>>(existing ?? { name: seed?.name ?? '', rating: 5, rules: seed?.rule ? [seed.rule] : [], parent_id: null, color: COLORS[6] })
  useEffect(() => { if (existing) setC(existing) }, [existing])
  const parentRating = c.parent_id ? ratingOf(c.parent_id, catIndex) : 5
  const descendants = new Set<string>()
  if (existing) {
    const walk = (p: string) => (catIndex.children.get(p) ?? []).forEach((k) => { descendants.add(k.id); walk(k.id) })
    walk(existing.id)
  }
  const parentOptions = [{ value: '', label: 'None (top level)' }, ...categories.filter((x) => x.id !== id && !descendants.has(x.id)).map((x) => ({ value: x.id, label: pathOf(x.id, catIndex).map((p) => p.name).join(' › ') }))]

  // Preview with the rules being edited: what would land here.
  const preview = useMemo(() => {
    const draft = { ...(existing ?? {}), ...c, id: existing?.id ?? NEW, rules: (c.rules ?? []).filter((r) => r.value.trim()), position: c.position ?? 999 } as Category
    const idx = indexCategories([...categories.filter((x) => x.id !== draft.id), draft], catIndex.uncategorizedRating)
    // A whole item when its titles land here; otherwise just the YouTube channels inside it that do.
    const out: { key: string; label: string; icon: 'web' | 'phone' | 'pc' | 'video'; seconds: number; it?: Item }[] = []
    for (const it of items) {
      const titles = it.titles.size ? [...it.titles.keys()] : ['']
      const base = { device_id: '', source: it.source, app: it.app, app_name: it.label, domain: it.domain, seconds: 0 }
      if (titles.some((t) => categorize(subjectOf({ ...base, title: t }), idx) === draft.id)) {
        out.push({ key: it.key, label: it.label, icon: it.source === 'web' ? 'web' : it.source === 'app' ? 'phone' : 'pc', seconds: it.seconds, it })
        continue
      }
      for (const ch of it.channels.values())
        if (categorize(subjectOf({ ...base, title: '', yt_channel: ch.raw }), idx) === draft.id) out.push({ key: `${it.key}|${ch.key}`, label: ch.name, icon: 'video', seconds: ch.seconds })
    }
    return out.sort((a, b) => b.seconds - a.seconds)
  }, [c, items, categories, catIndex, existing])

  const [open, setOpen] = useState<string | null>(null)
  const card = useRef<HTMLDivElement>(null)
  const previewBox = useRef<HTMLDivElement>(null)
  useEffect(() => { if (!usagePending && previewBox.current) rememberHeight('category-preview', previewBox.current.offsetHeight) }, [usagePending, preview])
  useEffect(() => { if (existing && !usagePending && card.current) rememberHeight('category-editor', card.current.offsetHeight) }, [existing, usagePending, preview])
  const [asking, setAsking] = useState(false)
  if (!existing && !isNew) return null // the gate (Editor) shows the skeleton or the message

  const save = async () => {
    const row = {
      name: c.name?.trim() || 'Untitled',
      rating: c.rating ?? null,
      color: c.color ?? null,
      parent_id: c.parent_id || null,
      rules: (c.rules ?? []).map((r) => ({ ...r, value: r.value.trim(), and: (r.and ?? []).map((a) => ({ ...a, value: a.value.trim() })).filter((a) => a.value) })).filter((r) => r.value),
      position: c.position ?? (catIndex.children.get(c.parent_id ?? null)?.length ?? 0),
    }
    const res = isNew ? await supabase.from('categories').insert(row).select('id').single() : await supabase.from('categories').update(row).eq('id', id)
    if (res.error) { toast(res.error.message); return }
    await reload()
    toast('Saved')
    if (isNew && res.data) nav(`/categories/${(res.data as { id: string }).id}`, { replace: true })
  }
  // Picked rules go to another category at once (no Save): they leave here and join it there.
  const moveRules = async (picked: Rule[], toId: string, done: () => void) => {
    const target = catIndex.byId.get(toId)
    if (!existing || !target) return
    const keep = (c.rules ?? []).filter((r) => !picked.includes(r) && r.value.trim())
    const add = picked.filter((r) => r.value.trim() && !target.rules.some((x) => sameRule(x, r)))
    const beforeHere = existing.rules, beforeThere = target.rules
    const there = await supabase.from('categories').update({ rules: [...target.rules, ...add] }).eq('id', target.id)
    if (there.error) { toast(there.error.message); return }
    const here = await supabase.from('categories').update({ rules: keep }).eq('id', existing.id)
    if (here.error) { toast(here.error.message); return }
    done()
    setC({ ...c, rules: keep })
    await reload()
    const what = picked.length === 1 ? picked[0].label || picked[0].value : `${picked.length} rules`
    toast(`${what} moved to ${target.name}`, { action: { label: 'Undo', run: async () => {
      await supabase.from('categories').update({ rules: beforeThere }).eq('id', target.id)
      await supabase.from('categories').update({ rules: beforeHere }).eq('id', existing.id)
      await reload()
    } } })
  }
  const remove = async () => {
    if (!existing) return
    const res = await supabase.from('categories').delete().eq('id', existing.id)
    if (res.error) { toast(res.error.message); return }
    await reload()
    toast(`${existing.name} deleted`)
    nav('/categories')
  }

  return (
    <>
    <div className="card pad" style={{ gap: 18 }} ref={card}>
      <div className="card-head">
        <span className="t-tl grow">{isNew ? 'New category' : existing!.name}</span>
        {!isNew && !locked && <IBtn icon="trash" label="Delete" onClick={() => setAsking(true)} />}
        <Btn onClick={save} icon={locked ? 'lock' : 'check'} disabled={locked}>Save</Btn>
      </div>
      <div className="grid two" style={{ gap: 12 }}>
        <Field label="Name" value={c.name ?? ''} onChange={(name) => setC({ ...c, name })} autoFocus={isNew} />
        <Select value={c.parent_id ?? ''} onChange={(v) => setC({ ...c, parent_id: v || null })} options={parentOptions} label="Inside" />
      </div>
      <div className="col gap-8">
        <span className="t-ts">Colour</span>
        <div className="swatches">
          {COLORS.map((col) => <button key={col} type="button" className={cx(c.color === col && 'on')} style={{ background: col }} onClick={() => setC({ ...c, color: col })} aria-label={col}>{c.color === col && <Icon name="check" />}</button>)}
        </div>
      </div>
      <div className="col gap-8">
        <WorthPicker value={c.rating ?? parentRating} inherited={c.rating == null} onChange={(rating) => setC({ ...c, rating })} />
        {c.rating != null && c.parent_id && <Btn kind="text" style={{ alignSelf: 'flex-start' }} onClick={() => setC({ ...c, rating: null })}>Same as its parent</Btn>}
      </div>
      <div className="col gap-8">
        <span className="t-ts">Rules</span>
        <RuleList rules={c.rules ?? []} onChange={(rules: Rule[]) => setC({ ...c, rules })} fields={['any', 'app', 'title', 'domain', 'url', 'ytChannel', 'ytCategory', 'reddit']}
          emptyText="No rules yet."
          bulk={existing && !locked ? (picked, done) => <CatMoveMenu exclude={existing.id} onPick={(to) => void moveRules(picked, to, done)} /> : undefined} />
      </div>
      <div className="col gap-8" ref={previewBox}>
        <span className="t-ts">Last 7 days</span>
        {usagePending ? <Skeleton variant="box" height={`${(lastHeight('category-preview') ?? 226) - 28}px`} /> : preview.length === 0 ? <span className="t-bm c-muted">Nothing matches yet.</span> : (
          <div className="rows flat">
            {preview.slice(0, 8).map((p) => {
              const site = p.it?.pages?.length ? socialSite(p.it.domain) ?? (p.it.source === 'app' ? appSiteOf(p.it.app, isPhoneBrowser(p.it.app)) : null) : null
              const isOpen = open === p.key
              return (
                <Fragment key={p.key}>
                  <div className={cx('r', site && 'click')} role={site ? 'button' : undefined} tabIndex={site ? 0 : undefined} aria-expanded={site ? isOpen : undefined}
                    onClick={() => site && setOpen(isOpen ? null : p.key)} onKeyDown={(e) => site && e.key === 'Enter' && setOpen(isOpen ? null : p.key)}>
                    <Icon name={p.icon} size={18} className="c-muted" />
                    <span className="text"><span className="t-bm ellipsis">{p.label}</span>{site && <span className="t-bs c-muted">{site === 'youtube' ? 'Channels and videos' : site === 'reddit' ? 'Communities and posts' : 'Accounts and posts'}</span>}</span>
                    <span className="t-bs c-muted">{fmtDuration(p.seconds)}</span>
                    {site && <Icon name={isOpen ? 'chevUp' : 'chevDown'} size={18} className="c-faint" />}
                  </div>
                  {site && isOpen && <div className="bd-wrap"><SiteBreakdown site={site} pages={p.it!.pages!} /></div>}
                </Fragment>
              )
            })}
            {preview.length > 8 && <span className="t-bs c-muted" style={{ padding: '4px 8px' }}>and {preview.length - 8} more</span>}
          </div>
        )}
      </div>
    </div>
    {asking && existing && (
      <Confirm danger title={`Delete ${existing.name}?`} confirm="Delete" body={descendants.size ? 'Everything inside it goes too.' : 'Its rules go with it.'}
        onConfirm={() => void remove()} onClose={() => setAsking(false)} />
    )}
    </>
  )
}

/** Time nobody categorized: rate it, or drop items (and the YouTube channels inside) into a category with one tap. */
function UncategorizedPane({ items }: { items: Item[] }) {
  const { settings, saveSettings, categories, catIndex, reload, toast } = useStore()
  const { locked } = useLock()
  const nav = useNavigate()
  const ruleFor = (it: Item): Rule => (it.source === 'web' && it.domain ? { field: 'domain', op: 'equals', value: it.domain } : { field: 'app', op: 'equals', value: it.app })
  const channelRule = (ch: ChannelTime): Rule => {
    const value = ch.handle || ch.id || ch.name
    return { field: 'ytChannel', op: 'equals', value, ...(ch.name && ch.name !== value ? { label: ch.name } : {}) }
  }
  const assign = async (label: string, rule: Rule, catId: string) => {
    if (catId === NEW) { nav(`/categories/${NEW}`, { state: { name: label, rule } }); return }
    const cat = categories.find((c) => c.id === catId)
    if (!cat) return
    const res = await supabase.from('categories').update({ rules: [...cat.rules, rule] }).eq('id', cat.id)
    if (res.error) { toast(res.error.message); return }
    await reload()
    toast(`${label} → ${cat.name}`)
  }
  const opts = [
    { value: '', label: 'Add to…' },
    ...categories.map((c) => ({ value: c.id, label: pathOf(c.id, catIndex).map((p) => p.name).join(' › ') })),
    ...(locked ? [] : [{ value: NEW, label: 'New category…' }]),
  ]
  // A site shows when it's uncategorized, or when some channel inside it is.
  const rows = items
    .map((it) => ({ it, channels: [...it.channels.values()].filter((ch) => ch.categoryId === UNCATEGORIZED).sort((a, b) => b.seconds - a.seconds) }))
    .filter((x) => x.it.categoryId === UNCATEGORIZED || x.channels.length > 0)
  return (
    <div className="card pad" style={{ gap: 18 }}>
      <div className="card-head"><span className="t-tl grow">Not sorted</span></div>
      <WorthPicker value={settings?.uncategorized_rating ?? 5} onChange={(v) => saveSettings({ uncategorized_rating: v })} />
      <div className="col gap-8">
        <span className="t-ts">Last 7 days</span>
        {rows.length === 0 ? <span className="t-bm c-muted">Everything is sorted.</span> : (
          <div className="rows flat">
            {rows.slice(0, 40).map(({ it, channels }) => (
              <Fragment key={it.key}>
                <div className="r">
                  <Icon name={it.source === 'web' ? 'web' : it.source === 'app' ? 'phone' : 'pc'} size={18} className="c-muted" />
                  <span className="text"><span className="t-bm ellipsis">{it.label}</span><span className="t-bs c-muted ellipsis">{it.source === 'web' ? it.domain : it.app}</span></span>
                  <span className="t-bs c-muted t-num">{fmtDuration(it.seconds)}</span>
                  {it.categoryId === UNCATEGORIZED ? <Select value="" disabled={locked} onChange={(v) => v && assign(it.label, ruleFor(it), v)} options={opts} /> : <span className="t-bs c-muted">{pathOf(it.categoryId, catIndex).map((p) => p.name).join(' › ')}</span>}
                </div>
                {channels.slice(0, 25).map((ch) => (
                  <div key={ch.key} className="r sub">
                    <Icon name="video" size={18} className="c-muted" />
                    <span className="text"><span className="t-bm ellipsis">{ch.name}</span><span className="t-bs c-muted ellipsis">YouTube channel{ch.handle && ch.handle !== ch.name ? ` · ${ch.handle}` : ''}</span></span>
                    <span className="t-bs c-muted t-num">{fmtDuration(ch.seconds)}</span>
                    <Select value="" disabled={locked} onChange={(v) => v && assign(ch.name, channelRule(ch), v)} options={opts} />
                  </div>
                ))}
                {channels.length > 25 && <div className="r sub"><span className="t-bs c-muted">and {channels.length - 25} more channels</span></div>}
              </Fragment>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

/** "Move to…" for the picked rules: every other category, in tree order. */
function CatMoveMenu({ exclude, onPick }: { exclude: string; onPick: (id: string) => void }) {
  const { catIndex } = useStore()
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEsc(() => setOpen(false), open)
  useEffect(() => {
    if (!open) return
    const out = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', out, true)
    return () => document.removeEventListener('pointerdown', out, true)
  }, [open])
  const rows: { c: Category; depth: number }[] = []
  const walk = (p: string | null, depth: number) => (catIndex.children.get(p) ?? []).forEach((c) => { if (c.id !== exclude) { rows.push({ c, depth }); walk(c.id, depth + 1) } })
  walk(null, 0)
  if (!rows.length) return null
  return (
    <div className="pop-wrap" ref={box}>
      <Btn kind="text" icon="move" onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="menu">Move to…</Btn>
      {open && (
        <div className="menu cat-move-menu" role="menu" aria-label="Move to">
          {rows.map(({ c, depth }) => (
            <button key={c.id} type="button" role="menuitem" className="menu-item" style={depth ? { paddingLeft: `calc(var(--space-3) + ${depth * 16}px)` } : undefined}
              onClick={() => { setOpen(false); onPick(c.id) }}>
              <span className="sw" style={{ background: c.color ?? bandOf(ratingOf(c.id, catIndex)).color }} />
              <span className="grow ellipsis">{c.name}</span>
              <span className="t-bs c-muted">{bandOf(ratingOf(c.id, catIndex)).name}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
