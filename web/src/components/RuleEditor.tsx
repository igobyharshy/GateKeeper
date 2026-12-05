import type { Cond, Field, Op, Rule } from '../../../shared/rules'
import { useState } from 'react'
import { FIELD_LABELS, OP_LABELS, isValidRegex, sameRule } from '../../../shared/rules'
import { Icon } from '../ui/Icon'
import { Btn, IBtn, Select } from '../ui/kit'

const OPS: Op[] = ['contains', 'equals', 'prefix', 'suffix', 'regex']

/**
 * A list of rules, compact like Dawdle Block's: one bar to add a rule, then one short line per
 * rule ("YouTube channel is MrBeast  @MrBeast"), newest first. Tap a line to edit it, with its
 * extra "and" conditions ("Site contains pinterest" and "Page text contains anime").
 */
export function RuleList({ rules, onChange, fields, disabled, emptyText, addLabel = 'Add', andHint }: {
  rules: Rule[]; onChange: (r: Rule[]) => void; fields: Field[]; disabled?: boolean; emptyText: string; addLabel?: string; andHint?: string
}) {
  const [draft, setDraft] = useState<Cond>({ field: fields[0], op: fields[0] === 'domain' || fields[0] === 'app' ? 'equals' : 'contains', value: '' })
  const [editing, setEditing] = useState<number | null>(null)
  const [q, setQ] = useState('')
  const [note, setNote] = useState('')
  const set = (i: number, r: Rule) => onChange(rules.map((x, j) => (j === i ? r : x)))

  const add = () => {
    const value = draft.value.trim()
    if (!value) return
    const rule: Rule = { ...draft, value }
    if (rules.some((r) => sameRule(r, rule))) { setNote('Already in the list.'); return }
    onChange([...rules, rule])
    setDraft({ ...draft, value: '' })
    setNote('')
  }
  const bad = draft.op === 'regex' && !!draft.value && !isValidRegex(draft.value)
  // Newest first, so what you just added is right under the bar.
  const order = rules.map((r, i) => ({ r, i })).reverse()
  const needle = q.trim().toLowerCase()
  const shown = needle ? order.filter(({ r }) => [r.value, r.label ?? '', FIELD_LABELS[r.field], ...(r.and ?? []).map((a) => a.value)].some((v) => v.toLowerCase().includes(needle))) : order

  return (
    <div className="col gap-8 rule-list">
      {!disabled && (
        <div className="col gap-4">
          <form className="rule-add" onSubmit={(e) => { e.preventDefault(); add() }}>
            <Select<Field> value={draft.field} onChange={(field) => setDraft({ ...draft, field })} options={fields.map((f) => ({ value: f, label: FIELD_LABELS[f] }))} />
            <Select<Op> value={draft.op} onChange={(op) => setDraft({ ...draft, op })} options={OPS.map((o) => ({ value: o, label: OP_LABELS[o] }))} />
            <div className={`field${bad ? ' err' : ''}`}>
              <input className="mono" value={draft.value} placeholder={`e.g. ${placeholder(draft.field, draft.op)}`} onChange={(e) => { setDraft({ ...draft, value: e.target.value }); setNote('') }} />
            </div>
            <Btn kind="tonal" icon="add" type="submit" disabled={!draft.value.trim() || bad}>{addLabel}</Btn>
          </form>
          {bad && <span className="field-help err">That regex isn't valid.</span>}
          {note && <span className="field-help">{note}</span>}
        </div>
      )}
      {rules.length > 8 && (
        <div className="rule-search">
          <Icon name="search" size={18} className="c-muted" />
          <input value={q} placeholder={`Search ${rules.length} rules`} onChange={(e) => setQ(e.target.value)} />
          {q && <IBtn icon="close" label="Clear" onClick={() => setQ('')} />}
        </div>
      )}
      {rules.length === 0 ? <div className="t-bm c-muted">{emptyText}</div> : shown.length === 0 ? <div className="t-bm c-muted">Nothing matches “{q}”.</div> : (
        <div className="rule-lines">
          {shown.map(({ r, i }) => editing === i ? (
            <div className="rule" key={i}>
              <CondRow cond={r} fields={fields} disabled={disabled}
                // A label names what the value stands for (the channel behind an @handle); it goes when the value changes.
                onChange={(c) => set(i, { ...r, ...c, label: c.value === r.value && c.field === r.field ? r.label : undefined })}
                onRemove={() => { setEditing(null); onChange(rules.filter((_, j) => j !== i)) }} />
              {r.label && <span className="field-help"><Icon name="video" size={14} style={{ verticalAlign: -2 }} /> {r.label}</span>}
              {(r.and ?? []).map((c, k) => (
                <div key={k} className="col gap-4">
                  <span className="and-tag">AND</span>
                  <CondRow cond={c} fields={fields} disabled={disabled}
                    onChange={(nc) => set(i, { ...r, and: (r.and ?? []).map((x, j) => (j === k ? nc : x)) })}
                    onRemove={() => set(i, { ...r, and: (r.and ?? []).filter((_, j) => j !== k) })} />
                </div>
              ))}
              <div className="row gap-8">
                {!disabled && (
                  <Btn kind="text" icon="add" title={andHint}
                    onClick={() => set(i, { ...r, and: [...(r.and ?? []), { field: fields.includes('page') ? 'page' : 'title', op: 'contains', value: '' }] })}>
                    And also…
                  </Btn>
                )}
                <span className="grow" />
                <Btn kind="tonal" icon="check" onClick={() => setEditing(null)}>Done</Btn>
              </div>
            </div>
          ) : (
            <div className="rule-line" key={i} role="button" tabIndex={0} title={disabled ? undefined : 'Tap to edit'}
              onClick={() => setEditing(i)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setEditing(i))}>
              <span className="k">{FIELD_LABELS[r.field]} {OP_LABELS[r.op]}</span>
              <span className="v">
                <span className="val">{r.label || r.value || <i className="c-muted">empty</i>}</span>
                {r.label && r.label !== r.value && <span className="sub mono">{r.value}</span>}
                {(r.and ?? []).map((a, k) => <span key={k} className="and"><b>and</b> {FIELD_LABELS[a.field]} {OP_LABELS[a.op]} <span className="mono">{a.value}</span></span>)}
              </span>
              {!disabled && <IBtn icon="close" label="Remove" onClick={(e) => { e.stopPropagation(); onChange(rules.filter((_, j) => j !== i)) }} />}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function CondRow({ cond, fields, onChange, onRemove, disabled }: { cond: Cond; fields: Field[]; onChange: (c: Cond) => void; onRemove: () => void; disabled?: boolean }) {
  const bad = cond.op === 'regex' && !!cond.value && !isValidRegex(cond.value)
  const spaces = cond.value !== cond.value.trim()
  return (
    <div className="col gap-4">
      <div className="cond">
        <Select<Field> value={cond.field} disabled={disabled} onChange={(field) => onChange({ ...cond, field })} options={fields.map((f) => ({ value: f, label: FIELD_LABELS[f] }))} />
        <Select<Op> value={cond.op} disabled={disabled} onChange={(op) => onChange({ ...cond, op })} options={OPS.map((o) => ({ value: o, label: OP_LABELS[o] }))} />
        <div className={`field${bad ? ' err' : ''}`}>
          <input className="mono" value={cond.value} disabled={disabled} placeholder={placeholder(cond.field, cond.op)} onChange={(e) => onChange({ ...cond, value: e.target.value })} />
        </div>
        {!disabled ? <IBtn icon="close" label="Remove" onClick={onRemove} /> : <span />}
      </div>
      {bad && <span className="field-help err">That regex isn't valid.</span>}
      {!bad && spaces && <span className="field-help"><Icon name="info" size={14} style={{ verticalAlign: -2 }} /> Spaces at the start or end are ignored.</span>}
    </div>
  )
}

function placeholder(f: Field, op: Op): string {
  if (op === 'regex') return 'reddit\\.com/r/(drama|news)'
  switch (f) {
    case 'domain': return 'pinterest.com'
    case 'url': return 'youtube.com/shorts'
    case 'app': return 'Photoshop.exe or com.instagram.android'
    case 'title': return 'podcast'
    case 'page': return 'anime'
    case 'ytChannel': return '@AsmonTV'
    case 'ytCategory': return 'Gaming'
    case 'reddit': return 'r/AskReddit or u/spez'
    default: return 'Asmongold'
  }
}
