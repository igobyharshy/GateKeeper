// One category on a phone: name, how its time feels, what goes in it, what landed there in the last
// 7 days, and where it sits. Every change saves as it's made (the page debounces the writes).
import { Fragment, useEffect, useState, type ReactNode } from 'react'
import { ADULT_RULE, FIELD_LABELS, OP_LABELS, isValidRegex, sameRule, type Cond, type Field, type Op, type Rule } from '../../../../shared/rules'
import { bandOf, fmtDuration } from '../../../../shared/stats'
import { STEPS } from '../../activity/worth'
import { Icon, type IconName } from '../../ui/Icon'
import { Btn, Confirm, Dialog, Empty, IBtn, ListGroup, ListRow, SectionHeader, Select, Skeleton, TopBar, cx, useBackCloses } from '../../ui/kit'
import { SelAction, SelectionBar } from '../../blocking/SelectionBar'
import { useLongPressFor } from '../../blocking/longPress'
import { haptic } from '../../ui/haptic'
import { AutoField, Dot, Note, PickSheet, SaveError } from '../parts'
import type { SaveState } from '../You'
import { ValueInput } from './ValueInput'
import { AppMark } from '../../ui/AppMark'
import { useAppName } from '../../activity/apps'
import { ADULT_HELP, AdultRuleInfo, adultLine } from './AdultRule'
import { KINDS, OPS, defaultOp, placeholder, type CatDraft, type CatOption, type ItemRow } from './model'
import type { MoveTarget } from './tree'

/** A place "Move to…" offers (see moveOptions in tree.ts). */
export interface PlaceOption { key: string; target: MoveTarget; label: string; depth: number; current: boolean; color?: string | null }

export interface CategoryEditorProps {
  cat: CatDraft | null
  /** Still loading (show the editor's own height), or gone (deleted elsewhere). */
  status: 'ready' | 'loading' | 'gone'
  locked: boolean
  notice?: ReactNode
  colors: string[]
  /** "Move to…": up or down a place, the top level, or inside another it may go in. */
  places: PlaceOption[]
  onPlace: (to: MoveTarget) => void
  /** Every other category, for "Move to…". */
  others: CatOption[]
  /** Set when it sits inside another: that one's name and feeling, which it takes until it has its own. */
  inherit: { name: string; rating: number } | null
  /** Other categories that already have this rule. */
  alsoIn: (rule: Rule) => { id: string; name: string }[]
  preview: ItemRow[] | null
  onChange: (patch: Partial<CatDraft>) => void
  /** Moves rules from here to another category. */
  onMoveRules: (rules: Rule[], toId: string) => void
  /** Takes a rule another category has: it leaves there and comes here. */
  onTakeRule: (rule: Rule, fromId: string) => void
  onRemoveRules: (rules: Rule[]) => void
  onDelete: () => void
  /** How many categories sit inside this one (said before deleting). */
  insideCount: number
  onBack: () => void
  save?: SaveState
}

export function CategoryEditor(p: CategoryEditorProps) {
  const { cat, status, locked } = p
  const [asking, setAsking] = useState(false)
  // Long-press a rule to pick rules (their indexes); the top bar becomes the selection bar.
  const [sel, setSel] = useState<Set<number> | null>(null)
  const [moving, setMoving] = useState<Rule[] | null>(null)
  const [placing, setPlacing] = useState(false)
  const isNew = !cat?.id
  const title = status === 'gone' ? 'Category' : cat?.name.trim() || (isNew ? 'New category' : 'Untitled')
  const picked = cat && sel ? cat.rules.filter((_, i) => sel.has(i)) : []
  const exit = () => setSel(null)
  return (
    <>
      {sel && cat ? (
        <>
          <SelectionBar count={sel.size} onExit={exit} actions={<>
            <SelAction icon="selectAll" label="Select all" disabled={sel.size >= cat.rules.length} onClick={() => setSel(new Set(cat.rules.map((_, i) => i)))} />
            {p.others.length > 0 && <SelAction icon="move" label="Move" onClick={() => setMoving(picked)} />}
            <SelAction icon="trash" label="Delete" onClick={() => { exit(); p.onRemoveRules(picked) }} />
          </>} />
          <BackExits onExit={exit} />
        </>
      ) : (
        <TopBar title={title} back={p.onBack}
          actions={!isNew && !locked && status === 'ready' ? <>
            <IBtn icon="move" label="Move to…" onClick={() => setPlacing(true)} />
            <IBtn icon="trash" label="Delete category" onClick={() => setAsking(true)} />
          </> : null} />
      )}
      {p.notice}
      {status === 'loading' || !cat ? (
        status === 'gone' ? <div className="set-page"><Empty icon="category" title="This category isn’t there any more." action={<Btn kind="tonal" onClick={p.onBack}>Back to categories</Btn>} /></div>
          : <div className="set-page"><div className="set-first-block"><Skeleton variant="box" height="var(--skel-editor)" /></div></div>
      ) : (
        <div className="set-page cat-editor">
          <SaveError {...p.save} />
          <div className="set-fields set-first-block">
            <AutoField label="Name" value={cat.name} autoFocus={isNew} disabled={locked} allowEmpty={false} maxLength={60}
              help={isNew && !cat.name.trim() ? 'Give it a name to keep it' : undefined} onCommit={(name) => p.onChange({ name })} />
          </div>

          <SectionHeader title="How does this time feel?" />
          <div className="set-fields">
            <Feelings value={cat.rating} inherit={p.inherit} disabled={locked} onChange={(rating) => { haptic('tick'); p.onChange({ rating }) }} />
          </div>

          <SectionHeader title="What goes here" />
          <Rules rules={cat.rules} locked={locked} others={p.others} alsoIn={p.alsoIn} sel={sel} onSel={setSel}
            onAdd={(r) => p.onChange({ rules: [...cat.rules, r] })}
            onChange={(i, r) => p.onChange({ rules: cat.rules.map((x, j) => (j === i ? r : x)) })}
            onRemove={(r) => p.onRemoveRules([r])} onMove={(r, to) => p.onMoveRules([r], to)} onTake={p.onTakeRule} />

          <SectionHeader title="Last 7 days" />
          <Preview rows={p.preview} />

          <SectionHeader title="Colour" />
          <div className="set-fields">
            <div className="col gap-4">
              <div className="color-row" role="radiogroup" aria-label="Colour">
                {p.colors.map((c, i) => (
                  <button key={c} type="button" role="radio" aria-checked={cat.color === c} aria-label={`Colour ${i + 1}`} disabled={locked}
                    className={cx(cat.color === c && 'on')} onClick={() => { haptic('tick'); p.onChange({ color: c }) }}>
                    <i style={{ background: c }}>{cat.color === c && <Icon name="check" />}</i>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
      {placing && cat?.id && (
        <PickSheet title={`Move ${cat.name || 'this category'} to`} onClose={() => setPlacing(false)} value={p.places.find((o) => o.current)?.key ?? null}
          onPick={(key) => { const o = p.places.find((x) => x.key === key); setPlacing(false); if (o && !o.current) { haptic('tick'); p.onPlace(o.target) } }}
          options={p.places.map((o) => ({ value: o.key, label: o.label, indent: o.depth, sub: o.target.kind === 'into' && o.target.parent === null ? 'Not inside anything' : undefined,
            lead: o.target.kind === 'up' ? <Icon name="arrowUp" /> : o.target.kind === 'down' ? <Icon name="arrowDown" /> : o.target.kind === 'into' && o.target.parent === null ? <Icon name="category" /> : <Dot color={o.color ?? 'var(--outline-variant)'} /> }))} />
      )}
      {moving && (
        <PickSheet title={moving.length === 1 ? 'Move to' : `Move ${moving.length} rules to`} onClose={() => setMoving(null)} value={null}
          onPick={(id) => { haptic('tick'); const r = moving; setMoving(null); exit(); p.onMoveRules(r, id) }}
          options={p.others.map((o) => ({ value: o.id, label: o.label, sub: o.feeling, indent: o.depth, lead: <Dot color={o.color} /> }))} />
      )}
      {asking && cat?.id && (
        <Confirm danger title={`Delete ${cat.name || 'this category'}?`} confirm="Delete" onClose={() => setAsking(false)}
          body={`Its rules go too${p.insideCount ? `, and ${p.insideCount} categor${p.insideCount === 1 ? 'y' : 'ies'} inside it` : ''}. Their time goes back to Not sorted.`}
          onConfirm={() => { haptic('confirm'); p.onDelete() }} />
      )}
    </>
  )
}

/** Seven named steps; inside another category, "Same as …" first, picked while it has none of its own. */
export function Feelings({ value, inherit, disabled, onChange }: { value: number | null; inherit?: { name: string; rating: number } | null; disabled?: boolean; onChange: (v: number | null) => void }) {
  const cur = value == null ? null : bandOf(value).id
  return (
    <div className="worth-steps feel-chips" role="radiogroup" aria-label="How does this time feel?">
      {inherit && (
        <button type="button" role="radio" aria-checked={value == null} disabled={disabled} className={cx('state', value == null && 'on')}
          style={{ ['--c' as string]: bandOf(inherit.rating).color }} onClick={() => onChange(null)}>
          <i />Same as {inherit.name} ({bandOf(inherit.rating).name})
        </button>
      )}
      {STEPS.map((s) => (
        <button key={s.value} type="button" role="radio" aria-checked={cur === s.band.id} disabled={disabled} className={cx('state', cur === s.band.id && 'on')}
          style={{ ['--c' as string]: s.band.color }} onClick={() => onChange(s.value)}>
          <i />{s.band.name}
        </button>
      ))}
    </div>
  )
}

const ruleTitle = (r: Rule, appName?: (app: string) => string | undefined) => (r.field === 'adult' ? FIELD_LABELS.adult : r.label || (r.field === 'app' && appName?.(r.value)) || r.value)
const ruleKind = (r: Rule) => [r.field === 'adult' ? adultLine(r) : `${FIELD_LABELS[r.field]} ${OP_LABELS[r.op]}`, ...(r.and ?? []).map((a) => `and ${FIELD_LABELS[a.field].toLowerCase()} ${OP_LABELS[a.op]} “${a.value}”`)].join(' ')

/** A rule's mark, like the rows under "Last 7 days": the app's or site's own icon, else what kind of rule it is. */
function RuleLead({ rule: r, name }: { rule: Rule; name: string }) {
  const host = r.field === 'domain' || r.field === 'url' ? r.value.replace(/^https?:\/\//, '').split('/')[0] : ''
  const mark = r.op === 'regex' ? null
    : r.field === 'app' ? <AppMark label={name} app={r.value} size={32} />
    : host.includes('.') ? <AppMark label={host} domain={host} size={32} /> : null
  const icon: IconName = r.field === 'app' ? 'apps' : r.field === 'domain' || r.field === 'url' ? 'globe' : r.field === 'ytChannel' || r.field === 'ytCategory' ? 'video'
    : r.field === 'reddit' ? 'forum' : r.field === 'adult' ? 'shield' : 'label'
  return <span className="lrow-lead cat-rule-lead">{mark ?? <Icon name={icon} />}</span>
}

/** While rules are picked, the system Back button stops picking (not the page). */
function BackExits({ onExit }: { onExit: () => void }) {
  useBackCloses(onExit)
  return null
}

function Rules({ rules, locked, others, alsoIn, sel, onSel, onAdd, onChange, onRemove, onMove, onTake }: {
  rules: Rule[]; locked: boolean; others: CatOption[]; alsoIn: (r: Rule) => { id: string; name: string }[]
  sel: Set<number> | null; onSel: (s: Set<number> | null) => void
  onAdd: (r: Rule) => void; onChange: (i: number, r: Rule) => void; onRemove: (r: Rule) => void; onMove: (r: Rule, to: string) => void; onTake: (r: Rule, from: string) => void
}) {
  const [field, setField] = useState<Field>('domain')
  const [value, setValue] = useState('')
  const [label, setLabel] = useState<string | undefined>()
  const [note, setNote] = useState<{ text: string; take?: { rule: Rule; from: { id: string; name: string } } } | null>(null)
  const [open, setOpen] = useState<number | null>(null)
  const [q, setQ] = useState('')
  const add = () => {
    const v = field === 'adult' ? ADULT_RULE.value : value.trim()
    if (!v) return
    const rule: Rule = field === 'adult' ? { ...ADULT_RULE } : { field, op: defaultOp(field), value: v, ...(label ? { label } : {}) }
    if (rules.some((r) => sameRule(r, rule))) { setNote({ text: 'Already here.' }); return }
    const elsewhere = alsoIn(rule)[0]
    if (elsewhere) { setNote({ text: `${elsewhere.name} already has this rule.`, take: { rule, from: elsewhere } }); return }
    haptic('tick')
    onAdd(rule)
    setValue('')
    setLabel(undefined)
    setNote(null)
  }
  const selecting = !!sel
  // Indexes shift when the list changes underneath (an add, a remove elsewhere): stop picking.
  const count = rules.length
  useEffect(() => { onSel(null) }, [count]) // eslint-disable-line react-hooks/exhaustive-deps
  const press = useLongPressFor<number>(!locked && !selecting ? (i) => { setOpen(null); onSel(new Set([i])) } : null)
  const appName = useAppName()
  const toggle = (i: number) => {
    const next = new Set(sel)
    if (next.has(i)) next.delete(i)
    else next.add(i)
    onSel(next.size ? next : null)
  }
  const needle = q.trim().toLowerCase()
  const shown = rules.map((r, i) => ({ r, i })).reverse().filter(({ r }) => !needle || [r.value, r.label ?? '', FIELD_LABELS[r.field]].some((x) => x.toLowerCase().includes(needle)))
  return (
    <>
      {!locked && (
        <div className="set-fields cat-add">
          <form className="cat-add-row" onSubmit={(e) => { e.preventDefault(); add() }}>
            <Select<Field> label="Kind" value={field} onChange={(f) => { setField(f); setNote(null) }} options={KINDS.map((f) => ({ value: f, label: FIELD_LABELS[f] }))} />
            {field === 'adult' ? <span className="t-bm c-muted cat-add-adult">Built-in detection</span> : (
              <ValueInput field={field} value={value} placeholder={placeholder(field)} ariaLabel="What to match" mono={false}
                onChange={(v) => { setValue(v); setLabel(undefined); setNote(null) }} onPick={(v, l) => { setValue(v); setLabel(l); setNote(null) }} />
            )}
            <Btn kind="tonal" icon="add" type="submit" disabled={field !== 'adult' && !value.trim()}>Add</Btn>
          </form>
          {field === 'adult' && <span className="t-bm c-muted adult-rule-help">{ADULT_HELP}</span>}
          {note && (
            <span className="cat-add-note t-bm">
              {note.text}
              {note.take && <Btn kind="text" onClick={() => { onTake(note.take!.rule, note.take!.from.id); setValue(''); setNote(null) }}>Move it here</Btn>}
            </span>
          )}
        </div>
      )}
      {rules.length > 8 && (
        <div className="set-fields cat-rule-search"><div className="field"><input value={q} placeholder={`Search ${rules.length} rules`} aria-label="Search rules" onChange={(e) => setQ(e.target.value)} /></div></div>
      )}
      {rules.length === 0 ? <Note>Nothing goes here yet. Add a site, an app or a word, or sort things from Not sorted.</Note>
        : shown.length === 0 ? <Note icon="search">No rule matches “{q.trim()}”.</Note> : (
          <ListGroup className="cat-rules">
            {shown.map(({ r, i }) => {
              const also = alsoIn(r)
              const on = !!sel?.has(i)
              // Picking keeps every row where it is: the remove button's place shows the tick.
              return (
                <div key={i} className={cx('lrow two cat-rule', on && 'sel')}>
                  <button type="button" className="lrow-main" {...press(i)} aria-pressed={selecting ? on : undefined}
                    onClick={() => (selecting ? toggle(i) : setOpen(i))}>
                    <RuleLead rule={r} name={ruleTitle(r, appName)} />
                    <span className="lrow-text">
                      <span className="lrow-title">{ruleTitle(r, appName)}</span>
                      <span className="lrow-sub">{ruleKind(r)}{also.length > 0 && <span className="cat-also"> · also in {also.map((a) => a.name).join(', ')}</span>}</span>
                    </span>
                  </button>
                  {selecting ? <span className="lrow-trail cat-rule-tick" aria-hidden><Icon name={on ? 'checkCircle' : 'radioOff'} /></span>
                    : locked ? <Icon name="chevRight" className="lrow-chev" />
                    : <span className="lrow-trail"><IBtn icon="close" label={`Remove ${ruleTitle(r, appName)}`} onClick={() => onRemove(r)} /></span>}
                </div>
              )
            })}
          </ListGroup>
        )}
      {open != null && rules[open] && (
        <RuleSheet rule={rules[open]} locked={locked} others={others} onClose={() => setOpen(null)}
          onChange={(r) => onChange(open, r)} onRemove={() => { const r = rules[open]; setOpen(null); onRemove(r) }}
          onMove={(to) => { const r = rules[open]; setOpen(null); onMove(r, to) }} />
      )}
    </>
  )
}

/** One rule: what it looks at, how it matches, extra "and" conditions, and moving or removing it. */
export function RuleSheet({ rule, locked, others, onChange, onRemove, onMove, onClose }: {
  rule: Rule; locked: boolean; others: CatOption[]; onChange: (r: Rule) => void; onRemove: () => void; onMove: (toId: string) => void; onClose: () => void
}) {
  const [moving, setMoving] = useState(false)
  // The sheet keeps what you type; a change saves once it's a rule that can work (not empty, a valid pattern).
  const [draft, setDraft] = useState<Rule>(rule)
  const valid = (c: Cond) => !!c.value.trim() && (c.op !== 'regex' || isValidRegex(c.value))
  const set = (r: Rule) => {
    setDraft(r)
    if (valid(r) && (r.and ?? []).every(valid)) onChange({ ...r, value: r.value.trim(), and: (r.and ?? []).map((a) => ({ ...a, value: a.value.trim() })), label: r.value === rule.value && r.field === rule.field ? r.label : undefined })
  }
  if (moving) {
    return (
      <PickSheet title="Move to" onClose={onClose} value={null} onPick={(id) => { haptic('tick'); onMove(id) }}
        options={others.map((o) => ({ value: o.id, label: o.label, sub: o.feeling, indent: o.depth, lead: <Dot color={o.color} /> }))} />
    )
  }
  return (
    <Dialog title="Rule" onClose={onClose}>
      {draft.field === 'adult' ? <AdultRuleInfo rule={draft} disabled={locked} onChange={set} /> : <>
        <Cond cond={draft} disabled={locked} onChange={(c) => set({ ...draft, ...c })} onPick={(value, label) => set({ ...draft, value, label })} />
        {draft.label && <span className="field-help"><Icon name="video" size={14} /> {draft.label}</span>}
      </>}
      {(draft.and ?? []).map((c, k) => (
        <div key={k} className="col gap-8 cat-and">
          <span className="row gap-8"><span className="and-tag">AND</span><span className="grow" />
            {!locked && <IBtn icon="close" label="Remove this condition" onClick={() => set({ ...draft, and: (draft.and ?? []).filter((_, j) => j !== k) })} />}</span>
          <Cond cond={c} disabled={locked} onChange={(nc) => set({ ...draft, and: (draft.and ?? []).map((x, j) => (j === k ? nc : x)) })} />
        </div>
      ))}
      {!locked && (
        <div className="col gap-4 cat-sheet-actions">
          <Btn kind="text" icon="add" onClick={() => setDraft({ ...draft, and: [...(draft.and ?? []), { field: 'title', op: 'contains', value: '' }] })}>And also…</Btn>
          {others.length > 0 && <Btn kind="text" icon="move" onClick={() => setMoving(true)}>Move to another category</Btn>}
          <Btn kind="error-text" icon="trash" onClick={onRemove}>Remove rule</Btn>
        </div>
      )}
    </Dialog>
  )
}

function Cond({ cond, disabled, onChange, onPick }: { cond: Cond; disabled?: boolean; onChange: (c: Cond) => void; onPick?: (value: string, label?: string) => void }) {
  const bad = cond.op === 'regex' && !!cond.value && !isValidRegex(cond.value)
  return (
    <div className="col gap-8">
      <div className="cat-cond">
        <Select<Field> label="Kind" value={cond.field} disabled={disabled} onChange={(field) => onChange({ ...cond, field })} options={KINDS.filter((f) => f !== 'adult').map((f) => ({ value: f, label: FIELD_LABELS[f] }))} />
        <Select<Op> label="Match" value={cond.op} disabled={disabled} onChange={(op) => onChange({ ...cond, op })} options={OPS.map((o) => ({ value: o, label: OP_LABELS[o] }))} />
      </div>
      <ValueInput field={cond.field} className={cx(bad && 'err', disabled && 'disabled')} value={cond.value} disabled={disabled} placeholder={placeholder(cond.field)} ariaLabel="What to match"
        onChange={(value) => onChange({ ...cond, value })} onPick={onPick} />
      {bad && <span className="field-help err">That pattern isn’t valid, so it isn’t saved yet.</span>}
      {!bad && !cond.value.trim() && <span className="field-help">Empty: not saved until it has something to match.</span>}
    </div>
  )
}

/** What landed here in the last 7 days with the rules as they are now. */
function Preview({ rows }: { rows: ItemRow[] | null }) {
  const [open, setOpen] = useState<string | null>(null)
  if (rows == null) return <Skeleton variant="list" rows={3} />
  if (!rows.length) return <Note>Nothing landed here in the last 7 days.</Note>
  return (
    <ListGroup className="cat-preview">
      {rows.slice(0, 8).map((r) => (
        <Fragment key={r.key}>
          <ListRow lead={<Icon name={r.icon} />} title={r.label} sub={r.detailLabel} meta={fmtDuration(r.seconds)}
            onClick={r.detail ? () => setOpen(open === r.key ? null : r.key) : undefined} trail={r.detail ? <Icon name={open === r.key ? 'chevUp' : 'chevDown'} className="lrow-chev" /> : undefined} />
          {r.detail && open === r.key && <div className="cat-preview-detail">{r.detail}</div>}
        </Fragment>
      ))}
      {rows.length > 8 && <ListRow title={<span className="c-muted">and {rows.length - 8} more</span>} />}
    </ListGroup>
  )
}
