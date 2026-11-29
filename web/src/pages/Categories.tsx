import { useState } from 'react'
import { useStore } from '../store'
import { supabase } from '../supabase'
import { Dialog, Icon, KIND_COLOR, KIND_LABEL, KindChip } from '../components/ui'
import { RuleList } from '../components/RuleEditor'
import type { Category, CategoryKind } from '../../../shared/model'
import { describeRule } from '../../../shared/rules'

const COLORS = ['#E8453C', '#F9AB00', '#1E8E3E', '#1A73E8', '#9334E6', '#E8710A', '#12B5CB', '#D01884', '#5F6368']

/** ActivityWatch-style category tree: any depth, each with rules and a kind used for scoring. */
export default function Categories() {
  const { catIndex, reload, toast } = useStore()
  const [editing, setEditing] = useState<Partial<Category> | null>(null)

  const save = async (c: Partial<Category>) => {
    const row = {
      name: c.name?.trim() || 'Untitled',
      kind: c.kind ?? 'neutral',
      color: c.color ?? null,
      parent_id: c.parent_id ?? null,
      rules: (c.rules ?? []).filter((r) => r.value.trim()),
      position: c.position ?? (catIndex.children.get(c.parent_id ?? null)?.length ?? 0),
    }
    const res = c.id ? await supabase.from('categories').update(row).eq('id', c.id) : await supabase.from('categories').insert(row)
    if (res.error) { toast(res.error.message); return }
    setEditing(null)
    await reload()
    toast('Saved')
  }

  const remove = async (c: Partial<Category>) => {
    if (!c.id) return
    await supabase.from('categories').delete().eq('id', c.id)
    setEditing(null)
    await reload()
    toast(`${c.name} deleted`)
  }

  const render = (parent: string | null, depth: number): React.ReactElement[] =>
    (catIndex.children.get(parent) ?? []).flatMap((c) => [
      <div key={c.id} className="item clickable" style={{ paddingLeft: 16 + depth * 28 }} onClick={() => setEditing(c)}>
        <span className="circle sm" style={{ background: `color-mix(in srgb, ${c.color || KIND_COLOR[c.kind]} 22%, transparent)`, color: c.color || KIND_COLOR[c.kind] }}>
          <Icon name={depth === 0 ? 'folder' : 'label'} />
        </span>
        <div className="text">
          <span className="headline">{c.name}</span>
          <span className="supporting">{c.rules.length ? c.rules.map(describeRule).join(' · ') : 'No rules · collects its subcategories'}</span>
        </div>
        <span className="hidden-sm"><KindChip kind={c.kind} /></span>
        <button className="icon-btn" aria-label="Add subcategory" onClick={(e) => { e.stopPropagation(); setEditing({ parent_id: c.id, kind: c.kind, rules: [] }) }}>
          <Icon name="add" />
        </button>
      </div>,
      ...render(c.id, depth + 1),
    ])

  const rows = render(null, 0)
  return (
    <div className="page narrow">
      <div className="tab-header">
        <div>
          <h1 className="display-s">Categories</h1>
          <p className="body-m muted">Sort your time any way you like. The deepest matching category wins.</p>
        </div>
        <button className="btn filled" onClick={() => setEditing({ parent_id: null, kind: 'neutral', rules: [] })}><Icon name="add" /> New category</button>
      </div>
      <div className="group">{rows}</div>
      <div className="card high" style={{ marginTop: 16 }}>
        <div className="row" style={{ alignItems: 'flex-start' }}>
          <Icon name="info" className="muted" />
          <div className="body-m muted">
            <b>Productive</b> time raises your score, <b>brain rotting</b> time lowers it, and <b>pseudo productive</b> time counts toward screen time only.
            Rules match the app (exe or Android package), window or tab title, site or URL. Add <b>And…</b> to make a rule stricter.
          </div>
        </div>
      </div>
      {editing && <EditDialog value={editing} onClose={() => setEditing(null)} onSave={save} onDelete={remove} />}
    </div>
  )
}

function EditDialog({ value, onClose, onSave, onDelete }: { value: Partial<Category>; onClose: () => void; onSave: (c: Partial<Category>) => void; onDelete: (c: Partial<Category>) => void }) {
  const { catIndex } = useStore()
  const [c, setC] = useState<Partial<Category>>(value)
  const parent = c.parent_id ? catIndex.byId.get(c.parent_id) : null
  return (
    <Dialog
      title={value.id ? 'Edit category' : parent ? `New category in ${parent.name}` : 'New category'}
      onClose={onClose}
      actions={
        <>
          {value.id && <button className="btn danger" onClick={() => onDelete(value)}><Icon name="delete" /> Delete</button>}
          <span className="spacer" />
          <button className="btn text" onClick={onClose}>Cancel</button>
          <button className="btn filled" onClick={() => onSave(c)}>Save</button>
        </>
      }
    >
      <div className="stack" style={{ gap: 16 }}>
        <div className="field">
          <label>Name</label>
          <input className="input" autoFocus value={c.name ?? ''} placeholder="Brain rotting, Design, Social…" onChange={(e) => setC({ ...c, name: e.target.value })} />
        </div>
        <div className="field">
          <label>Counts as</label>
          <div className="segmented">
            {(['productive', 'neutral', 'distracting'] as CategoryKind[]).map((k) => (
              <button key={k} className={c.kind === k ? 'on' : ''} onClick={() => setC({ ...c, kind: k })}>{c.kind === k && <Icon name="check" />}{KIND_LABEL[k]}</button>
            ))}
          </div>
        </div>
        <div className="field">
          <label>Color</label>
          <div className="row wrap">
            <button className={`chip ${!c.color ? 'on' : ''}`} onClick={() => setC({ ...c, color: null })}>Auto</button>
            {COLORS.map((col) => (
              <button key={col} aria-label={col} onClick={() => setC({ ...c, color: col })}
                style={{ width: 32, height: 32, borderRadius: 16, border: c.color === col ? '3px solid var(--on-surface)' : '0', background: col, cursor: 'pointer' }} />
            ))}
          </div>
        </div>
        <div className="field">
          <label>Rules (any one matches)</label>
          <RuleList
            rules={c.rules ?? []}
            onChange={(rules) => setC({ ...c, rules })}
            fields={['app', 'title', 'domain', 'url', 'any']}
            emptyText="No rules: this category only groups its subcategories."
          />
        </div>
      </div>
    </Dialog>
  )
}
