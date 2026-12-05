import type { Cond, Field, Op, Rule } from '../../../shared/rules'
import { FIELD_LABELS, OP_LABELS, isValidRegex } from '../../../shared/rules'
import { Icon } from '../ui/Icon'
import { Btn, IBtn, Select } from '../ui/kit'

const OPS: Op[] = ['contains', 'equals', 'prefix', 'suffix', 'regex']

/**
 * A list of rules. Each rule can have extra "and" conditions that must also match:
 * "Site contains pinterest" and "Page text contains anime".
 */
export function RuleList({ rules, onChange, fields, disabled, emptyText, addLabel = 'Add rule', andHint }: {
  rules: Rule[]; onChange: (r: Rule[]) => void; fields: Field[]; disabled?: boolean; emptyText: string; addLabel?: string; andHint?: string
}) {
  const set = (i: number, r: Rule) => onChange(rules.map((x, j) => (j === i ? r : x)))
  return (
    <div className="col gap-8">
      {rules.length === 0 && <div className="t-bm c-muted">{emptyText}</div>}
      {rules.map((r, i) => (
        <div className="rule" key={i}>
          <CondRow cond={r} fields={fields} disabled={disabled}
            // A label names what the value stands for (the channel behind an @handle); it goes when the value changes.
            onChange={(c) => set(i, { ...r, ...c, label: c.value === r.value && c.field === r.field ? r.label : undefined })}
            onRemove={() => onChange(rules.filter((_, j) => j !== i))} />
          {r.label && <span className="field-help"><Icon name="video" size={14} style={{ verticalAlign: -2 }} /> {r.label}</span>}
          {(r.and ?? []).map((c, k) => (
            <div key={k} className="col gap-4">
              <span className="and-tag">AND</span>
              <CondRow cond={c} fields={fields} disabled={disabled}
                onChange={(nc) => set(i, { ...r, and: (r.and ?? []).map((x, j) => (j === k ? nc : x)) })}
                onRemove={() => set(i, { ...r, and: (r.and ?? []).filter((_, j) => j !== k) })} />
            </div>
          ))}
          {!disabled && (
            <Btn kind="text" icon="add" style={{ alignSelf: 'flex-start' }} title={andHint}
              onClick={() => set(i, { ...r, and: [...(r.and ?? []), { field: fields.includes('page') ? 'page' : 'title', op: 'contains', value: '' }] })}>
              And also…
            </Btn>
          )}
        </div>
      ))}
      {!disabled && <Btn kind="tonal" icon="add" style={{ alignSelf: 'flex-start' }} onClick={() => onChange([...rules, { field: fields[0], op: 'contains', value: '' }])}>{addLabel}</Btn>}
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
    default: return 'Asmongold'
  }
}
