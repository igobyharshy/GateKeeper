// Categories: sort time any way you like and rate how you feel about each one (0–10).
import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { CATEGORY_COLORS, useCategoryDraft, useDeleteCategory } from '../settings/categories/useCategoryDraft'
import { SaveError } from '../settings/parts'
import { useStore } from '../store'
import { StrictBanner, useLock } from '../strict'
import { supabase } from '../supabase'
import { addKey, periodOf, todayKey, useActivity } from '../data'
import type { Category } from '../../../shared/model'
import { sameRule, type Rule } from '../../../shared/rules'
import { bandOf, categorize, fmtDuration, indexCategories, isPhoneBrowser, pathOf, ratingOf, subjectOf, UNCATEGORIZED, type ChannelTime, type Item } from '../../../shared/stats'
import { RuleList } from '../components/RuleEditor'
import { descendantsOf, visibleRows } from '../../../shared/catTree'
import { useTreeDrag } from '../settings/categories/useTreeDrag'
import { moveOptions, useClosed, useMoveCategory } from '../settings/categories/tree'
import { WhereWouldThisGo, useWhereTest } from '../settings/categories/WhereWouldThisGo'
import { Icon } from '../ui/Icon'
import { WorthPicker } from '../activity/Where'
import { FormRow } from '../blocking/DeskForm'
import { AppMark } from '../ui/AppMark'
import { MoreMenu } from '../ui/Menu'
import { Btn, Confirm, PageBody, Pane, Select, Skeleton, cx, lastCount, lastHeight, radioKeys, rememberCount, rememberHeight, useEsc, useNarrow } from '../ui/kit'
import { SiteBreakdown } from '../report/breakdown'
import { appSiteOf, socialSite } from '../../../shared/breakdown'
import { CategoriesPhone } from './CategoriesPhone'

const NEW = 'new'

export default function Categories() {
  const { id } = useParams()
  const nav = useNavigate()
  // A new category keeps its editor (and the field you're typing in) when it's created and gets its address.
  const editorKey = (useLocation().state as { editorKey?: string } | null)?.editorKey
  const { categories, catIndex, settings, deviceMap, loaded } = useStore()
  const today = todayKey(settings?.day_start_minute ?? 0)
  // The dashboard's own numbers for the last 7 days: every minute counted once (phone and PC at once, a tab and its window).
  const { days, loading: usageLoading } = useActivity(addKey(today, -6), addKey(today, 1))
  const usagePending = !loaded || (usageLoading && !days.length)
  // Last 7 days of apps and sites, to preview what a category catches.
  const week = useMemo(() => periodOf(days, today, catIndex, deviceMap), [days, catIndex, deviceMap, today])
  const selected = id ?? (categories[0]?.id || UNCATEGORIZED)
  const { locked } = useLock()
  const whereTest = useWhereTest()
  const phone = useNarrow()
  // A phone: its own screens (web/src/settings/categories/ via CategoriesPhone.tsx).
  if (phone) return <CategoriesPhone id={id} usage={{ items: week.stats.items, byCategory: week.stats.byCategory, pending: usagePending }} />
  return (
    <>
      <div className="page-head v2">
        <div className="title crumbs"><Link to="/settings">Settings</Link><Icon name="chevRight" /><h1 className="t-hl">Categories</h1></div>
        <div className="actions"><Btn kind="tonal" icon="add" disabled={locked} onClick={() => nav(`/categories/${NEW}`)} data-tip="New category (N)" data-key="n">New category</Btn></div>
      </div>
      <PageBody split className="cats">
        <div className="split-list">
          <Tree selected={selected} week={week.stats.byCategory} onPick={(c) => nav(`/categories/${c}`)} />
          <WhereWouldThisGo test={whereTest} frame="card" />
        </div>
        {selected === UNCATEGORIZED ? <NotSortedPane items={week.stats.items} /> : (
          <Editor key={editorKey ?? selected} id={selected} items={week.stats.items} usagePending={usagePending} />
        )}
      </PageBody>
    </>
  )
}

function Tree({ selected, week, onPick }: { selected: string; week: Map<string, number>; onPick: (id: string) => void }) {
  const { catIndex, settings, loaded, categories } = useStore()
  const { locked } = useLock()
  const narrow = useNarrow()
  useEffect(() => { if (loaded) rememberCount('categories', categories.length + 1) }, [loaded, categories.length])
  const [closed, toggle] = useClosed()
  const rows = useMemo(() => visibleRows(categories, closed), [categories, closed])
  const move = useMoveCategory()
  // Drag a row: up or down to reorder, onto another to put it inside, left or right to change level.
  const { box, state, rowDown, handleDown } = useTreeDrag({ cats: categories, rows, indent: INDENT, disabled: locked, onDrop: (id, drop) => void move(id, drop) })
  // Arrows only when something is nested; otherwise names start at the card's edge.
  const nested = categories.some((c) => c.parent_id && catIndex.byId.has(c.parent_id))
  const dragging = state?.id ?? null
  const inside = useMemo(() => (dragging ? descendantsOf(dragging, catIndex.children) : new Set<string>()), [dragging, catIndex])
  // Until the categories load, the tree keeps the height it had last time, so nothing under it moves.
  if (!loaded) return (
    <div className="cat-tree">
      <div className="row t-bs c-muted cat-tree-head" style={narrow ? { padding: '6px 8px' } : undefined}><span className="grow" /><span>Last 7 days</span></div>
      <Skeleton variant="box" height={`calc(${lastCount('categories', 10)} * var(--skel-cat-row) + var(--space-1))`} />
    </div>
  )
  return (
    <div className={cx('cat-tree', dragging && 'is-dragging')} ref={box}>
      <div className="row t-bs c-muted cat-tree-head"><span className="grow" /><span>Last 7 days</span></div>
      {rows.map(({ id, depth }) => {
        const c = catIndex.byId.get(id)!
        const kids = (catIndex.children.get(c.id) ?? []).length > 0
        const isClosed = closed.has(c.id)
        const band = bandOf(ratingOf(c.id, catIndex))
        return (
          <div key={c.id} data-row-id={c.id} data-ctx role="button" tabIndex={0} aria-current={selected === c.id ? 'true' : undefined}
            className={cx('cat-node state', selected === c.id && 'sel', (dragging === c.id || inside.has(c.id)) && 'dragging', state?.drop?.kind === 'into' && state.drop.row === c.id && 'drop-into')}
            style={{ paddingLeft: `calc(var(--space-3) + ${depth * INDENT}px)` }}
            onPointerDown={rowDown(c.id)} onClick={() => onPick(c.id)} onKeyDown={(e) => e.key === 'Enter' && onPick(c.id)}>
            {!locked && <span className="grip" onPointerDown={handleDown(c.id)} aria-hidden><Icon name="drag" size={16} /></span>}
            {nested && (kids ? (
              <button type="button" className="tw" data-nodrag aria-expanded={!isClosed} aria-label={`${isClosed ? 'Show' : 'Hide'} what’s inside ${c.name}`}
                onClick={(e) => { e.stopPropagation(); toggle(c.id) }}>
                <Icon name={isClosed ? 'chevRight' : 'chevDown'} />
              </button>
            ) : <span className="tw" />)}
            <span className="sw" style={{ background: c.color ?? band.color }} />
            <span className="t-bm">{c.name}</span>
            <span className="t-bs band-word" style={{ '--band': band.color } as CSSProperties}>{band.name}</span>
            <span className="t-bs c-muted t-num" style={{ minWidth: 48, textAlign: 'right' }}>{week.get(c.id) ? fmtDuration(week.get(c.id)!) : ''}</span>
            {!locked && <span className="cat-ctx" onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}><CategoryMenu c={c} /></span>}
          </div>
        )
      })}
      {state?.line && <div className="tree-line" style={{ top: state.line.top, left: `calc(var(--space-3) + ${state.line.left}px)` }} aria-hidden />}
      <div className={cx('cat-node state', selected === UNCATEGORIZED && 'sel')} role="button" tabIndex={0} onClick={() => onPick(UNCATEGORIZED)} onKeyDown={(e) => e.key === 'Enter' && onPick(UNCATEGORIZED)} style={{ paddingLeft: 'var(--space-3)' }}>
        {nested && <span className="tw" />}
        <span className="sw" style={{ background: 'var(--outline-variant)' }} />
        <span className="t-bm">Not sorted</span>
        <span className="t-bs band-word" style={{ '--band': bandOf(settings?.uncategorized_rating ?? 5).color } as CSSProperties}>{bandOf(settings?.uncategorized_rating ?? 5).name}</span>
        <span className="t-bs c-muted t-num" style={{ minWidth: 48, textAlign: 'right' }}>{week.get(UNCATEGORIZED) ? fmtDuration(week.get(UNCATEGORIZED)!) : ''}</span>
      </div>
      {state && <DragGhost name={catIndex.byId.get(state.id)?.name ?? ''} x={state.x} y={state.y} />}
    </div>
  )
}

/** The category being dragged, under the pointer. */
export function DragGhost({ name, x, y }: { name: string; x: number; y: number }) {
  return <div className="drag-ghost t-ll" style={{ transform: `translate(${x + 12}px, ${y + 12}px)` }} aria-hidden>{name}</div>
}

const INDENT = 18

/**
 * A category's editor. It mounts only once the category is there (its fields start from it), and
 * shows the editor's own height until then, so nothing is empty and then filled.
 */
function Editor({ id, items, usagePending }: { id: string; items: Item[]; usagePending: boolean }) {
  const { categories, loaded } = useStore()
  if (id !== NEW && !categories.some((c) => c.id === id)) {
    return (
      <Pane title={loaded ? 'Not here any more' : ' '}>
        {loaded ? <span className="c-muted">This category was deleted.</span> : <Skeleton variant="box" height={lastHeight('category-editor') ? `${lastHeight('category-editor')}px` : 'var(--skel-editor)'} />}
      </Pane>
    )
  }
  return <EditorForm id={id} items={items} usagePending={usagePending} />
}

function EditorForm({ id, items, usagePending }: { id: string; items: Item[]; usagePending: boolean }) {
  const { categories, catIndex, reload, toast } = useStore()
  const { locked } = useLock()
  const nav = useNavigate()
  const isNew = id === NEW
  const existing = categories.find((c) => c.id === id)
  // Saved as it changes (the phone's writer): no Save button. A new one exists once it has a name.
  const { draft, change, save, fail, cancelPending } = useCategoryDraft(id)
  const c = { name: draft?.name ?? '', parent_id: draft?.parentId ?? null, color: draft?.color, rating: draft?.rating ?? null, rules: (draft?.rules ?? []) as Rule[], position: existing?.position }
  const parentRating = c.parent_id ? ratingOf(c.parent_id, catIndex) : 5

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
  const form = useRef<HTMLDivElement>(null)
  const previewBox = useRef<HTMLDivElement>(null)
  useEffect(() => { if (!usagePending && previewBox.current) rememberHeight('category-preview', previewBox.current.offsetHeight) }, [usagePending, preview])
  useEffect(() => { if (existing && !usagePending && form.current) rememberHeight('category-editor', form.current.offsetHeight) }, [existing, usagePending, preview])
  if (!existing && !isNew) return null // the gate (Editor) shows the skeleton or the message

  // Picked rules go to another category at once (no Save): they leave here and join it there.
  const moveRules = async (picked: Rule[], toId: string, done: () => void) => {
    const target = catIndex.byId.get(toId)
    if (!existing || !target) return
    const keep = (c.rules ?? []).filter((r) => !picked.includes(r) && r.value.trim())
    const add = picked.filter((r) => r.value.trim() && !target.rules.some((x) => sameRule(x, r)))
    const beforeHere = existing.rules, beforeThere = target.rules
    const there = await supabase.from('categories').update({ rules: [...target.rules, ...add] }).eq('id', target.id)
    if (there.error) { fail(there.error.message); return }
    done()
    change({ rules: keep })
    await reload()
    const what = picked.length === 1 ? picked[0].label || picked[0].value : `${picked.length} rules`
    toast(`${what} moved to ${target.name}`, { action: { label: 'Undo', run: async () => {
      await supabase.from('categories').update({ rules: beforeThere }).eq('id', target.id)
      change({ rules: beforeHere })
      await reload()
    } } })
  }

  const total = preview.reduce((n, p) => n + p.seconds, 0)
  return (
    <Pane className="cat-ed" lead={<span className="sw" style={{ background: c.color ?? bandOf(c.rating ?? parentRating).color }} />}
      title={(
        <>
          <h2 className="pp-sr">{c.name || 'New category'}</h2>
          <input className="title-input" value={c.name} aria-label="Name" placeholder="Name the category" autoFocus={isNew} disabled={locked}
            onChange={(e) => change({ name: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />
        </>
      )}
      actions={existing && !locked && <CategoryMenu c={existing} beforeDelete={cancelPending} onDeleted={() => nav('/categories')} />}>
      <StrictBanner lockedLine="Categories can’t change until you unlock it." />
      <SaveError {...save} />
      <div className="fm" ref={form}>
        {/* Locked by Strict Mode: the banner above says why; nothing here can change. */}
        <FormRow label="Rating">
          <div className="fm-line" inert={locked}>
            <WorthPicker value={c.rating ?? parentRating} inherited={c.rating == null} onChange={(rating) => change({ rating })} />
            {c.parent_id && (c.rating != null ? <Btn kind="text" onClick={() => change({ rating: null })}>Same as {catIndex.byId.get(c.parent_id)?.name}</Btn>
              : <span className="c-muted">Same as {catIndex.byId.get(c.parent_id)?.name}</span>)}
          </div>
        </FormRow>
        <FormRow label="Colour">
          <div className="swatches" role="radiogroup" aria-label="Colour" onKeyDown={radioKeys} inert={locked}>
            {CATEGORY_COLORS.map((col, i) => (
              <button key={col} type="button" role="radio" aria-checked={c.color === col} aria-label={`Colour ${i + 1}`} tabIndex={c.color === col || (!i && !CATEGORY_COLORS.includes(c.color ?? '')) ? 0 : -1}
                className={cx(c.color === col && 'on')} style={{ '--c': col } as CSSProperties} onClick={() => change({ color: col })} />
            ))}
          </div>
        </FormRow>
        <FormRow label="Inside"><InsideSelect id={existing?.id ?? NEW} parent={c.parent_id} disabled={locked} onNew={(parentId) => change({ parentId })} /></FormRow>
        <FormRow label="Rules" className="wide">
          <div className="grow" inert={locked}>
            <RuleList rules={c.rules ?? []} onChange={(rules: Rule[]) => change({ rules })} fields={['any', 'app', 'title', 'domain', 'url', 'ytChannel', 'ytCategory', 'reddit', 'adult']}
              emptyText="Apps and sites that match a rule are counted here."
              bulk={existing && !locked ? (picked, done) => <CatMoveMenu exclude={existing.id} onPick={(to) => void moveRules(picked, to, done)} /> : undefined} />
          </div>
        </FormRow>
        <FormRow label="Last 7 days" hint={total > 0 ? fmtDuration(total) : undefined}>
          <div className="grow" ref={previewBox}>
            {usagePending ? <Skeleton variant="box" height={`${lastHeight('category-preview') ?? 200}px`} /> : preview.length === 0 ? <span className="c-muted">Nothing matches yet</span> : (
              <div className="line-rows">
                {preview.slice(0, 12).map((p) => {
                  const site = p.it?.pages?.length ? socialSite(p.it.domain) ?? (p.it.source === 'app' ? appSiteOf(p.it.app, isPhoneBrowser(p.it.app)) : null) : null
                  const isOpen = open === p.key
                  return (
                    <Fragment key={p.key}>
                      <div className={cx('line-row', site && 'state click')} role={site ? 'button' : undefined} tabIndex={site ? 0 : undefined} aria-expanded={site ? isOpen : undefined}
                        data-tip={site ? (site === 'youtube' ? 'Channels and videos' : site === 'reddit' ? 'Communities and posts' : 'Accounts and posts') : undefined}
                        onClick={() => site && setOpen(isOpen ? null : p.key)} onKeyDown={(e) => { if (site && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setOpen(isOpen ? null : p.key) } }}>
                        {p.it ? <AppMark label={p.label} domain={p.it.domain} app={p.it.app} web={p.it.source === 'web'} size={20} /> : <Icon name={p.icon} className="c-muted" />}
                        <span className="grow ellipsis">{p.label}{site && <Icon name={isOpen ? 'chevUp' : 'chevDown'} className="c-muted" />}</span>
                        <span className="t-num">{fmtDuration(p.seconds)}</span>
                      </div>
                      {site && isOpen && <div className="bd-wrap"><SiteBreakdown site={site} pages={p.it!.pages!} /></div>}
                    </Fragment>
                  )
                })}
                {preview.length > 12 && <span className="c-muted line-more">and {preview.length - 12} more</span>}
              </div>
            )}
          </div>
        </FormRow>
      </div>
    </Pane>
  )
}

/** The category this one sits in: the keyboard's way to do what dragging onto another row does. Never itself, nor deeper than three levels. */
function InsideSelect({ id, parent, disabled, onNew }: { id: string; parent: string | null; disabled?: boolean; onNew: (parent: string | null) => void }) {
  const { categories } = useStore()
  const move = useMoveCategory()
  const cats = id === NEW ? [...categories, { id: NEW, parent_id: parent, name: '', position: 999, rating: null, rules: [] } as unknown as Category] : categories
  const places = moveOptions(cats, id).filter((o) => o.target.kind === 'into')
  const parentOf = (o: (typeof places)[number]) => (o.target.kind === 'into' ? o.target.parent ?? '' : '')
  return (
    <Select ariaLabel="Inside" disabled={disabled} value={parent && places.some((o) => parentOf(o) === parent) ? parent : ''}
      options={places.map((o) => ({ value: parentOf(o), label: parentOf(o) ? `${'\u2003'.repeat(Math.max(0, o.depth - 1))}${o.label}` : 'Nothing, it’s at the top level' }))}
      onChange={(v) => (id === NEW ? onNew(v || null) : void move(id, { kind: 'into', parent: v || null }))} />
  )
}

/** ⋮ on the editor's head, and a right-click on the category's row in the list: up, down, delete. */
function CategoryMenu({ c, beforeDelete, onDeleted }: { c: Category; beforeDelete?: () => void; onDeleted?: () => void }) {
  const { categories, catIndex, toast } = useStore()
  const move = useMoveCategory()
  const removeCategory = useDeleteCategory((msg) => { if (msg) toast(msg) })
  const [asking, setAsking] = useState(false)
  const inside = descendantsOf(c.id, catIndex.children)
  const steps = moveOptions(categories, c.id).filter((o) => o.target.kind !== 'into')
  const remove = async () => {
    beforeDelete?.()
    if (await removeCategory(c.id, c.name, inside)) onDeleted?.()
  }
  return (
    <>
      <MoreMenu label={`More for ${c.name}`}>
        {steps.map((o) => (
          <button key={o.target.kind} type="button" role="menuitem" className="menu-item" onClick={() => void move(c.id, o.target)}>
            <Icon name={o.target.kind === 'up' ? 'arrowUp' : 'arrowDown'} />{o.label}
          </button>
        ))}
        {steps.length > 0 && <div className="menu-sep" role="separator" />}
        <button type="button" role="menuitem" className="menu-item" onClick={() => setAsking(true)}><Icon name="trash" />Delete</button>
      </MoreMenu>
      {asking && (
        <Confirm danger title={`Delete ${c.name}?`} confirm="Delete" body={inside.size ? 'Everything inside it goes too.' : 'Its rules go with it.'}
          onConfirm={() => { setAsking(false); void remove() }} onClose={() => setAsking(false)} />
      )}
    </>
  )
}

/** Time no category catches: rate it, or put an item (or a YouTube channel inside it) in a category. */
function NotSortedPane({ items }: { items: Item[] }) {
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
    toast(`${label} is now in ${cat.name}`, { action: { label: 'Undo', run: async () => { await supabase.from('categories').update({ rules: cat.rules }).eq('id', cat.id); await reload() } } })
  }
  const path = (id: string) => pathOf(id, catIndex).map((p) => p.name).join(' › ')
  const opts = [...categories.map((c) => ({ value: c.id, label: path(c.id) })), ...(locked ? [] : [{ value: NEW, label: 'New category…' }])]
  // A site shows when it's uncategorized, or when some channel inside it is.
  const rows = items
    .map((it) => ({ it, channels: [...it.channels.values()].filter((ch) => ch.categoryId === UNCATEGORIZED).sort((a, b) => b.seconds - a.seconds) }))
    .filter((x) => x.it.categoryId === UNCATEGORIZED || x.channels.length > 0)
  const put = (label: string, rule: Rule) => <Select value="" placeholder="Put in…" ariaLabel={`Put ${label} in`} disabled={locked} onChange={(v) => v && void assign(label, rule, v)} options={opts} />
  return (
    <Pane title="Not sorted" sub="Apps and sites no rule matches">
      <StrictBanner lockedLine="Categories can’t change until you unlock it." />
      <div className="fm">
        <FormRow label="Rating"><WorthPicker value={settings?.uncategorized_rating ?? 5} onChange={(v) => saveSettings({ uncategorized_rating: v })} /></FormRow>
        <FormRow label="Last 7 days">
          {rows.length === 0 ? <span className="c-muted">Everything is sorted</span> : (
            <div className="line-rows">
              {rows.slice(0, 60).map(({ it, channels }) => (
                <Fragment key={it.key}>
                  <div className="line-row">
                    <AppMark label={it.label} domain={it.domain} app={it.app} web={it.source === 'web'} size={20} />
                    <span className="grow ellipsis" data-tip={it.source === 'web' ? it.domain : it.app}>{it.label}</span>
                    <span className="t-num">{fmtDuration(it.seconds)}</span>
                    {it.categoryId === UNCATEGORIZED ? put(it.label, ruleFor(it)) : <span className="c-muted line-in ellipsis">{path(it.categoryId)}</span>}
                  </div>
                  {channels.slice(0, 25).map((ch) => (
                    <div key={ch.key} className="line-row sub">
                      <Icon name="video" className="c-muted" />
                      <span className="grow ellipsis" data-tip={`YouTube channel${ch.handle && ch.handle !== ch.name ? ` · ${ch.handle}` : ''}`}>{ch.name}</span>
                      <span className="t-num">{fmtDuration(ch.seconds)}</span>
                      {put(ch.name, channelRule(ch))}
                    </div>
                  ))}
                  {channels.length > 25 && <span className="c-muted line-more">and {channels.length - 25} more channels</span>}
                </Fragment>
              ))}
              {rows.length > 60 && <span className="c-muted line-more">and {rows.length - 60} more</span>}
            </div>
          )}
        </FormRow>
      </div>
    </Pane>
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
