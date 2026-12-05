// Categories: sort time any way you like and rate how you feel about each one (0–10).
import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { useStore } from '../store'
import { StrictBanner, useStrict } from '../strict'
import { supabase } from '../supabase'
import { addKey, dayData, todayKey, useDays } from '../data'
import type { Category } from '../../../shared/model'
import { describeRule, ruleMatches, type Rule } from '../../../shared/rules'
import { bandOf, categorize, fmtDuration, indexCategories, pathOf, ratingOf, subjectOf, UNCATEGORIZED, type ChannelTime, type Item } from '../../../shared/stats'
import { RuleList } from '../components/RuleEditor'
import { Icon } from '../ui/Icon'
import { Btn, Field, IBtn, Select, cx } from '../ui/kit'
import { RatingChip } from '../report/parts'
import { SiteBreakdown } from '../report/breakdown'
import { socialSite } from '../../../shared/breakdown'

const COLORS = ['#c62828', '#e8710a', '#c49000', '#6b7a2a', '#2e7d32', '#00796b', '#0b57d0', '#495d92', '#6750a4', '#c2185b', '#7a5a2e', '#546e7a']
const NEW = 'new'

export default function Categories() {
  const { id } = useParams()
  const nav = useNavigate()
  const { categories, catIndex, settings, deviceMap, goals } = useStore()
  const today = todayKey(settings?.day_start_minute ?? 0)
  const { days } = useDays(addKey(today, -6), addKey(today, 1))
  // Last 7 days of apps and sites, to preview what a category catches.
  const week = useMemo(() => dayData(today, days.flatMap((d) => d.rows), catIndex, deviceMap, goals), [days, catIndex, deviceMap, goals, today])
  const selected = id ?? (categories[0]?.id || UNCATEGORIZED)
  const { locked } = useStrict()

  return (
    <>
      <div className="page-head">
        <div className="title">
          <h1 className="t-hl">Categories</h1>
          <span className="t-bm c-muted">Group apps, sites and titles any way you like, then rate how you feel about time spent in each.</span>
        </div>
        <div className="actions"><Btn icon="add" disabled={locked} onClick={() => nav(`/categories/${NEW}`)}>New category</Btn></div>
      </div>
      <StrictBanner what="Categories" />
      <div className="cat-layout">
        <div className="col gap-16">
          <div className="card">
            <Tree selected={selected} week={week.stats.byCategory} onPick={(c) => nav(`/categories/${c}`)} />
          </div>
          <Tester />
        </div>
        {selected === UNCATEGORIZED ? <UncategorizedPane items={week.stats.items} /> : (
          <Editor key={selected} id={selected} items={week.stats.items} />
        )}
      </div>
    </>
  )
}

function Tree({ selected, week, onPick }: { selected: string; week: Map<string, number>; onPick: (id: string) => void }) {
  const { catIndex, settings } = useStore()
  const [closed, setClosed] = useState<Set<string>>(new Set())
  const rows: ReactNode[] = []
  const walk = (parent: string | null, depth: number) => {
    for (const c of catIndex.children.get(parent) ?? []) {
      const kids = (catIndex.children.get(c.id) ?? []).length > 0
      const isClosed = closed.has(c.id)
      rows.push(
        <div key={c.id} className={cx('cat-node state', selected === c.id && 'sel')} style={{ paddingLeft: 8 + depth * 18 }} role="button" tabIndex={0}
          onClick={() => onPick(c.id)} onKeyDown={(e) => e.key === 'Enter' && onPick(c.id)}>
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
          <RatingChip rating={ratingOf(c.id, catIndex)} label={String(ratingOf(c.id, catIndex))} />
          <span className="t-bs c-muted t-num" style={{ minWidth: 48, textAlign: 'right' }}>{week.get(c.id) ? fmtDuration(week.get(c.id)!) : ''}</span>
        </div>,
      )
      if (!isClosed) walk(c.id, depth + 1)
    }
  }
  walk(null, 0)
  return (
    <div className="cat-tree">
      <div className="row t-bs c-muted" style={{ padding: '6px 8px' }}><span className="grow">Category</span><span>Rating · last 7 days</span></div>
      {rows}
      <div className={cx('cat-node state', selected === UNCATEGORIZED && 'sel')} role="button" tabIndex={0} onClick={() => onPick(UNCATEGORIZED)} style={{ marginTop: 6 }}>
        <span className="tw" />
        <span className="sw" style={{ background: 'var(--outline-variant)' }} />
        <span className="t-bm">Uncategorized</span>
        <RatingChip rating={settings?.uncategorized_rating ?? 5} label={String(settings?.uncategorized_rating ?? 5)} />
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
      <span className="t-tm">Which category is this?</span>
      <Field value={q} onChange={setQ} placeholder="youtube.com, Asmongold TV, code.exe…" sm />
      {id && (
        <div className="result">
          <Icon name={id === UNCATEGORIZED ? 'info' : 'checkCircle'} size={18} className={id === UNCATEGORIZED ? 'c-muted' : 'c-primary'} />
          <span className="grow">{id === UNCATEGORIZED ? 'Uncategorized' : pathOf(id, catIndex).map((c) => c.name).join(' › ')}{rule && <span className="c-muted"> · {describeRule(rule)}</span>}</span>
          {id !== UNCATEGORIZED && <RatingChip rating={ratingOf(id, catIndex)} />}
        </div>
      )}
      <span className="t-bs c-muted">When several categories match, the most specific rule wins: a title, URL or channel beats a whole site, and a site beats a whole app.</span>
    </div>
  )
}

function RatingPicker({ value, inherited, onChange }: { value: number | null; inherited: number; onChange: (v: number | null) => void }) {
  const eff = value ?? inherited
  return (
    <div className="rating">
      <div className="rating-scale">
        {Array.from({ length: 11 }, (_, r) => (
          <button key={r} type="button" className={cx(r === eff && 'on', r === eff && value == null && 'inherit')}
            style={r === eff ? { background: bandOf(r).color } : undefined} onClick={() => onChange(r)} aria-pressed={r === eff}>{r}</button>
        ))}
      </div>
      <div className="rating-ends"><span>0 · pure brain rot</span><span>5 · neutral</span><span>10 · great use of time</span></div>
      <div className="row gap-8 t-bm">
        <RatingChip rating={eff} />
        <span className="c-muted grow">{value == null ? `Same as its parent (${inherited})` : eff < 5 ? 'Counts against your daily budget, more the lower it is.' : eff > 5 ? "Doesn't count as screen time." : 'Counts as normal screen time.'}</span>
        {value != null && <Btn kind="text" onClick={() => onChange(null)}>Use parent's</Btn>}
      </div>
    </div>
  )
}

function Editor({ id, items }: { id: string; items: Item[] }) {
  const { categories, catIndex, reload, toast } = useStore()
  const { locked } = useStrict()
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
  if (!isNew && !existing) return <div className="card pad"><span className="t-bm c-muted">Loading…</span></div>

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
    toast('Saved. Reports use it right away.')
    if (isNew && res.data) nav(`/categories/${(res.data as { id: string }).id}`, { replace: true })
  }
  const remove = async () => {
    if (!existing) return
    if (!confirm(`Delete “${existing.name}”${descendants.size ? ' and everything inside it' : ''}?`)) return
    const res = await supabase.from('categories').delete().eq('id', existing.id)
    if (res.error) { toast(res.error.message); return }
    await reload()
    toast(`${existing.name} deleted`)
    nav('/categories')
  }

  return (
    <div className="card pad" style={{ gap: 18 }}>
      <div className="card-head">
        <span className="t-tl grow">{isNew ? 'New category' : existing!.name}</span>
        {!isNew && !locked && <IBtn icon="trash" label="Delete" onClick={remove} />}
        <Btn onClick={save} icon={locked ? 'lock' : 'check'} disabled={locked}>Save</Btn>
      </div>
      <div className="grid two" style={{ gap: 12 }}>
        <Field label="Name" value={c.name ?? ''} onChange={(name) => setC({ ...c, name })} placeholder="Bad YouTube, Design apps, Anime…" autoFocus={isNew} />
        <Select value={c.parent_id ?? ''} onChange={(v) => setC({ ...c, parent_id: v || null })} options={parentOptions} label="Inside" />
      </div>
      <div className="col gap-8">
        <span className="t-ts">Colour</span>
        <div className="swatches">
          {COLORS.map((col) => <button key={col} type="button" className={cx(c.color === col && 'on')} style={{ background: col }} onClick={() => setC({ ...c, color: col })} aria-label={col}>{c.color === col && <Icon name="check" />}</button>)}
        </div>
      </div>
      <div className="col gap-8">
        <span className="t-ts">How do you feel about time here?</span>
        <RatingPicker value={c.rating ?? null} inherited={parentRating} onChange={(rating) => setC({ ...c, rating })} />
      </div>
      <div className="col gap-8">
        <span className="t-ts">Rules</span>
        <span className="t-bs c-muted">Time matches this category when any rule matches. “And also…” narrows one rule, like <i>Site is youtube.com</i> and also <i>Title contains podcast</i>.</span>
        <RuleList rules={c.rules ?? []} onChange={(rules: Rule[]) => setC({ ...c, rules })} fields={['any', 'app', 'title', 'domain', 'url', 'ytChannel', 'ytCategory', 'reddit']}
          emptyText="No rules yet. Without rules, a category only collects what's in its sub-categories." />
      </div>
      <div className="col gap-8">
        <span className="t-ts">Lands here (last 7 days, with these rules)</span>
        {preview.length === 0 ? <span className="t-bm c-muted">Nothing yet. Check the spelling, or use “Anything contains”.</span> : (
          <div className="rows flat">
            {preview.slice(0, 8).map((p) => {
              const site = p.it?.pages?.length ? socialSite(p.it.domain) : null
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
  )
}

/** Time nobody categorized: rate it, or drop items (and the YouTube channels inside) into a category with one tap. */
function UncategorizedPane({ items }: { items: Item[] }) {
  const { settings, saveSettings, categories, catIndex, reload, toast } = useStore()
  const { locked } = useStrict()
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
      <div className="card-head"><span className="t-tl grow">Uncategorized</span></div>
      <div className="col gap-8">
        <span className="t-ts">How should uncategorized time count?</span>
        <RatingPicker value={settings?.uncategorized_rating ?? 5} inherited={5} onChange={(v) => saveSettings({ uncategorized_rating: v ?? 5 })} />
      </div>
      <div className="col gap-8">
        <span className="t-ts">Not in any category (last 7 days)</span>
        <span className="t-bs c-muted">YouTube channels show under youtube.com, from Build 10 of the browser extension on.</span>
        {rows.length === 0 ? <span className="t-bm c-muted">Everything is categorized.</span> : (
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
