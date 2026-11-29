import type { Cond, Field, Op, Rule } from '../../../shared/rules'
import { FIELD_LABELS, OP_LABELS, isValidRegex } from '../../../shared/rules'
import { Icon } from './ui'

const OPS: Op[] = ['contains', 'equals', 'prefix', 'suffix', 'regex']

/**
 * Edits a list of rules. Each rule can have extra "and" conditions (meta-level):
 * "Site contains pinterest" AND "Page text contains anime".
 */
export function RuleList({
  rules, onChange, fields, disabled, emptyText, addLabel = 'Add rule',
}: {
  rules: Rule[]
  onChange: (r: Rule[]) => void
  fields: Field[]
  disabled?: boolean
  emptyText: string
  addLabel?: string
}) {
  const set = (i: number, r: Rule) => onChange(rules.map((x, j) => (j === i ? r : x)))
  return (
    <div className="stack">
      {rules.length === 0 && <div className="body-m muted" style={{ padding: '4px 4px 8px' }}>{emptyText}</div>}
      {rules.map((r, i) => (
        <div className="rule" key={i}>
          <CondRow cond={r} fields={fields} disabled={disabled} onChange={(c) => set(i, { ...r, ...c })} onRemove={() => onChange(rules.filter((_, j) => j !== i))} />
          {(r.and ?? []).map((c, k) => (
            <div key={k} className="stack" style={{ gap: 4 }}>
              <span className="and-tag">AND</span>
              <CondRow
                cond={c}
                fields={fields}
                disabled={disabled}
                onChange={(nc) => set(i, { ...r, and: (r.and ?? []).map((x, j) => (j === k ? nc : x)) })}
                onRemove={() => set(i, { ...r, and: (r.and ?? []).filter((_, j) => j !== k) })}
              />
            </div>
          ))}
          {!disabled && (
            <div>
              <button
                type="button"
                className="btn text"
                onClick={() => set(i, { ...r, and: [...(r.and ?? []), { field: fields.includes('page') ? 'page' : 'title', op: 'contains', value: '' }] })}
              >
                <Icon name="add" /> And…
              </button>
            </div>
          )}
        </div>
      ))}
      {!disabled && (
        <div>
          <button type="button" className="btn tonal" onClick={() => onChange([...rules, { field: fields[0], op: 'contains', value: '' }])}>
            <Icon name="add" /> {addLabel}
          </button>
        </div>
      )}
    </div>
  )
}

function CondRow({ cond, fields, onChange, onRemove, disabled }: { cond: Cond; fields: Field[]; onChange: (c: Cond) => void; onRemove: () => void; disabled?: boolean }) {
  const bad = cond.op === 'regex' && cond.value && !isValidRegex(cond.value)
  return (
    <div className="cond">
      <select className="select sm" value={cond.field} disabled={disabled} onChange={(e) => onChange({ ...cond, field: e.target.value as Field })}>
        {fields.map((f) => <option key={f} value={f}>{FIELD_LABELS[f]}</option>)}
      </select>
      <select className="select sm" value={cond.op} disabled={disabled} onChange={(e) => onChange({ ...cond, op: e.target.value as Op })}>
        {OPS.map((o) => <option key={o} value={o}>{OP_LABELS[o]}</option>)}
      </select>
      <input
        className="input sm code"
        value={cond.value}
        disabled={disabled}
        placeholder={placeholder(cond.field, cond.op)}
        style={bad ? { borderColor: 'var(--error)' } : undefined}
        onChange={(e) => onChange({ ...cond, value: e.target.value })}
      />
      {!disabled ? (
        <button type="button" className="icon-btn" onClick={onRemove} aria-label="Remove"><Icon name="close" /></button>
      ) : <span />}
    </div>
  )
}

function placeholder(f: Field, op: Op): string {
  if (op === 'regex') return 'reddit\\.com/r/(drama|news)'
  switch (f) {
    case 'domain': return 'pinterest.com'
    case 'url': return 'youtube.com/shorts'
    case 'app': return 'Photoshop.exe, com.instagram.android'
    case 'title': return 'podcast'
    case 'page': return 'anime'
    case 'ytChannel': return '@SomeChannel'
    case 'ytCategory': return 'Gaming'
    default: return 'text'
  }
}
