import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useStore } from '../store'
import { today, useUsage } from '../usage'
import { supabase } from '../supabase'
import { DayPicker } from './Dashboard'
import { Dialog, Icon, KIND_COLOR } from '../components/ui'
import { UNCATEGORIZED, categorize, fmtDuration, isBrowserWindow, prettyApp, subjectOf } from '../../../shared/stats'
import type { UsageRow } from '../../../shared/model'
import type { Rule } from '../../../shared/rules'

interface Group {
  key: string
  label: string
  source: UsageRow['source']
  app: string
  domain: string | null
  seconds: number
  categoryId: string
  titles: { title: string; seconds: number }[]
}

export default function Activity() {
  const { settings, devices, catIndex, categories, reload, toast } = useStore()
  const dsm = settings?.day_start_minute ?? 0
  const [params] = useSearchParams()
  const [date, setDate] = useState(() => today(dsm))
  const [device, setDevice] = useState<string>('all')
  const [onlyUnc, setOnlyUnc] = useState(params.get('filter') === 'uncategorized')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const [assign, setAssign] = useState<Group | null>(null)
  const u = useUsage(date)

  const groups = useMemo(() => {
    const hasWeb = u.rows.some((r) => r.source === 'web')
    const map = new Map<string, Group>()
    for (const r of u.rows) {
      if (device !== 'all' && r.device_id !== device) continue
      if (hasWeb && isBrowserWindow(r)) continue
      const key = r.source === 'web' ? `web:${r.domain}` : `${r.source}:${r.app}`
      const g = map.get(key) ?? {
        key, source: r.source, app: r.app, domain: r.domain, seconds: 0, titles: [],
        label: r.source === 'web' ? r.domain ?? 'Website' : prettyApp(r.app, r.app_name),
        categoryId: categorize(subjectOf(r), catIndex),
      }
      g.seconds += Number(r.seconds)
      if (r.title) g.titles.push({ title: r.title, seconds: Number(r.seconds) })
      map.set(key, g)
    }
    let list = [...map.values()]
    if (onlyUnc) list = list.filter((g) => g.categoryId === UNCATEGORIZED)
    if (q.trim()) list = list.filter((g) => `${g.label} ${g.app} ${g.domain ?? ''} ${g.titles.map((t) => t.title).join(' ')}`.toLowerCase().includes(q.toLowerCase()))
    for (const g of list) g.titles.sort((a, b) => b.seconds - a.seconds)
    return list.sort((a, b) => b.seconds - a.seconds)
  }, [u.rows, device, onlyUnc, q, catIndex])

  const used = devices.filter((d) => u.rows.some((r) => r.device_id === d.id))

  return (
    <div className="page narrow">
      <div className="tab-header">
        <div>
          <h1 className="display-s">Activity</h1>
          <p className="body-m muted">Every app, window and site, with its category</p>
        </div>
        <DayPicker date={date} setDate={setDate} dsm={dsm} />
      </div>

      <div className="search"><Icon name="search" className="muted" /><input placeholder="Search apps, sites and titles" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <div className="chips" style={{ margin: '12px 0 16px' }}>
        <button className={`chip ${device === 'all' ? 'on' : ''}`} onClick={() => setDevice('all')}>{device === 'all' && <Icon name="check" />}All devices</button>
        {used.map((d) => (
          <button key={d.id} className={`chip ${device === d.id ? 'on' : ''}`} onClick={() => setDevice(d.id)}>{device === d.id && <Icon name="check" />}{d.name}</button>
        ))}
        <button className={`chip ${onlyUnc ? 'on' : ''}`} onClick={() => setOnlyUnc(!onlyUnc)}>{onlyUnc && <Icon name="check" />}Uncategorized</button>
      </div>

      <div className="group">
        {groups.map((g) => {
          const c = catIndex.byId.get(g.categoryId)
          const isOpen = open === g.key
          return (
            <div key={g.key} className="item" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
              <div className="row clickable" style={{ cursor: 'pointer' }} onClick={() => setOpen(isOpen ? null : g.key)}>
                <span className="circle sm c-high"><Icon name={g.source === 'web' ? 'public' : g.source === 'app' ? 'smartphone' : 'desktop_windows'} /></span>
                <div className="text grow" style={{ display: 'flex', flexDirection: 'column' }}>
                  <span className="headline">{g.label}</span>
                  <span className="supporting" style={{ color: c ? c.color || KIND_COLOR[c.kind] : 'var(--on-surface-variant)' }}>{c?.name ?? 'Uncategorized'}</span>
                </div>
                <span className="trail">{fmtDuration(g.seconds)}</span>
                <span className={`icon muted twisty ${isOpen ? 'open' : ''}`} style={{ transition: 'transform 200ms' }}>expand_more</span>
              </div>
              {isOpen && (
                <div className="stack" style={{ paddingLeft: 48, gap: 6 }}>
                  <div className="body-s muted code">{g.source === 'web' ? g.domain : g.app}</div>
                  {g.titles.slice(0, 12).map((t, i) => (
                    <div key={i} className="row body-s">
                      <span className="grow" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.title}</span>
                      <span className="muted">{fmtDuration(t.seconds)}</span>
                    </div>
                  ))}
                  <div><button className="btn tonal" onClick={() => setAssign(g)}><Icon name="label" /> {c ? 'Change category' : 'Categorize'}</button></div>
                </div>
              )}
            </div>
          )
        })}
      </div>
      {groups.length === 0 && !u.loading && <div className="body-m muted" style={{ padding: 24, textAlign: 'center' }}>Nothing here.</div>}

      {assign && (
        <AssignDialog
          group={assign}
          onClose={() => setAssign(null)}
          onPick={async (catId, rule) => {
            const cat = categories.find((c) => c.id === catId)
            if (!cat) return
            await supabase.from('categories').update({ rules: [...cat.rules, rule] }).eq('id', catId)
            setAssign(null)
            await reload()
            toast(`Added to ${cat.name}`)
          }}
        />
      )}
    </div>
  )
}

function AssignDialog({ group, onClose, onPick }: { group: Group; onClose: () => void; onPick: (catId: string, rule: Rule) => void }) {
  const { catIndex } = useStore()
  const [cat, setCat] = useState<string>('')
  const rule: Rule = group.source === 'web'
    ? { field: 'domain', op: 'equals', value: group.domain ?? '' }
    : { field: 'app', op: 'equals', value: group.app }
  const options: { id: string; label: string }[] = []
  const walk = (p: string | null, depth: number) => {
    for (const c of catIndex.children.get(p) ?? []) {
      options.push({ id: c.id, label: `${'— '.repeat(depth)}${c.name}` })
      walk(c.id, depth + 1)
    }
  }
  walk(null, 0)
  return (
    <Dialog
      title={`Categorize ${group.label}`}
      onClose={onClose}
      actions={<><button className="btn text" onClick={onClose}>Cancel</button><button className="btn filled" disabled={!cat} onClick={() => onPick(cat, rule)}>Save</button></>}
    >
      <div className="stack">
        <select className="select" value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="">Choose a category</option>
          {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </select>
        <div className="body-s muted">Adds the rule <span className="code">{rule.field} is “{rule.value}”</span>. You can fine-tune it in Categories.</div>
      </div>
    </Dialog>
  )
}
