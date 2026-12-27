import type { Cond, Field, Op, Rule } from '../../../shared/rules'
import { useContext, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { ADULT_RULE, FIELD_LABELS, OP_LABELS, isValidRegex, sameRule } from '../../../shared/rules'
import { ADULT_HELP, AdultRuleInfo, adultLine } from '../settings/categories/AdultRule'
import { YT_CATEGORIES } from '../../../shared/ytCategories'
import { AppMark } from '../ui/AppMark'
import { useAppName } from '../activity/apps'
import { Icon } from '../ui/Icon'
import { MoreMenu } from '../ui/Menu'
import { Btn, IBtn, Select, SheetHeadSlot, cx, useBackCloses } from '../ui/kit'
import { SelAction, SelectionBar } from '../blocking/SelectionBar'
import { useLongPressFor } from '../blocking/longPress'
import { ValueInput } from '../settings/categories/ValueInput'

const OPS: Op[] = ['contains', 'equals', 'prefix', 'suffix', 'regex']

/** A YouTube category is one of YouTube's own names: picked from the list, and matched as "is". */
const opsFor = (f: Field): Op[] => (f === 'ytCategory' || f === 'adult' ? ['equals'] : OPS)
/** The condition with its kind changed; a category starts as "is" with nothing picked. */
const withField = <C extends Cond>(c: C, field: Field): C =>
  field === 'adult' ? { ...c, ...ADULT_RULE }
    : field === 'ytCategory' ? { ...c, field, op: 'equals', value: c.field === 'ytCategory' ? c.value : '' }
    : c.field === 'adult' ? { ...c, field, op: 'contains', value: '' } : { ...c, field }

/** YouTube's categories to pick from; those already in [taken] say so. An older name a rule holds stays listed. */
function CategoryPick({ value, onChange, taken = [], disabled }: { value: string; onChange: (v: string) => void; taken?: string[]; disabled?: boolean }) {
  const names: string[] = [...YT_CATEGORIES]
  if (value && !names.some((n) => n.toLowerCase() === value.toLowerCase())) names.push(value)
  const has = new Set(taken.map((t) => t.toLowerCase()))
  return (
    <Select<string> value={value} disabled={disabled} placeholder="Pick a category" ariaLabel="YouTube category" onChange={onChange}
      options={names.map((n) => ({ value: n, label: n, note: n !== value && has.has(n.toLowerCase()) ? 'Added' : undefined }))} />
  )
}

/**
 * A list of rules, compact like Dawdle Block's: one bar to add a rule, then one short line per
 * rule ("YouTube channel is MrBeast  @MrBeast"), newest first. Click a line to edit it, with its
 * extra "and" conditions ("Site contains pinterest" and "Page text contains anime").
 *
 * On a computer it works like a file list: a bar with a box for all of them, how many there are, and a
 * search; Ctrl-click picks lines one by one, Shift-click picks a run, Ctrl+A picks everything, Delete
 * removes, right-click opens a menu. With lines picked the same bar holds what to do with them.
 *
 * On a phone ([touch]) there are no boxes: long-press a line to start selecting (the sheet's title
 * row becomes the selection bar), tap lines to add or remove them, Back or ✕ to stop. Tapping a
 * line otherwise edits it, as before.
 */
export function RuleList({ rules, onChange, fields, disabled, emptyText, addLabel = 'Add', andHint, bulk, hideAdd, plain, touch, onMove, noun = 'rules' }: {
  rules: Rule[]; onChange: (r: Rule[]) => void; fields: Field[]; disabled?: boolean; emptyText: string; addLabel?: string; andHint?: string
  /** The list only: the page has its own way to add (profile sheets). */
  hideAdd?: boolean
  /** One kind of rule (all channels, all sites): no "YouTube channel is" on every line. */
  plain?: boolean
  /** What the lines are, for the count: "16 channels". */
  noun?: string
  /** Extra actions for the selected rules; call `done` once they're handled. */
  bulk?: (picked: Rule[], done: () => void) => ReactNode
  /** Phone: long-press selection, no boxes at rest. */
  touch?: boolean
  /** Phone: Move (or Copy while Strict Mode is locked) for the selected rules. */
  onMove?: (picked: Rule[], done: () => void) => void
}) {
  const [draft, setDraft] = useState<Rule>({ field: fields[0], op: fields[0] === 'domain' || fields[0] === 'app' ? 'equals' : 'contains', value: '' })
  const [editing, setEditing] = useState<number | null>(null)
  const [q, setQ] = useState('')
  const [note, setNote] = useState('')
  const [sel, setSel] = useState<Set<number>>(new Set())
  const anchor = useRef<number | null>(null)
  const set = (i: number, r: Rule) => onChange(rules.map((x, j) => (j === i ? r : x)))
  const clear = () => { setSel(new Set()); anchor.current = null }
  // Indexes shift when the list changes underneath (a move, a remove, Save): start over.
  const count = rules.length
  useEffect(() => { clear() }, [count])

  const add = () => {
    const value = draft.value.trim()
    if (!value) return
    const rule: Rule = { ...draft, value, ...(draft.label ? { label: draft.label } : {}) }
    if (rules.some((r) => sameRule(r, rule))) { setNote('Already in the list.'); return }
    onChange([...rules, rule])
    setDraft({ ...draft, value: '', label: undefined })
    setNote('')
  }
  const bad = draft.op === 'regex' && !!draft.value && !isValidRegex(draft.value)
  // Newest first, so what you just added is right under the bar.
  const order = rules.map((r, i) => ({ r, i })).reverse()
  const needle = q.trim().toLowerCase()
  const shown = needle ? order.filter(({ r }) => [r.value, r.label ?? '', FIELD_LABELS[r.field], ...(r.and ?? []).map((a) => a.value)].some((v) => v.toLowerCase().includes(needle))) : order
  const canSelect = !disabled || !!bulk || !!onMove
  const selecting = sel.size > 0
  const press = useLongPressFor<number>(touch && canSelect && !selecting ? (i) => { setEditing(null); anchor.current = i; setSel(new Set([i])) } : null)
  const allShown = shown.length > 0 && shown.every(({ i }) => sel.has(i))
  const headSlot = useContext(SheetHeadSlot)
  // An app rule shows the app's name, not its id (com.instagram.android).
  const appName = useAppName()
  const shownName = (r: Rule) => r.label || (r.field === 'app' ? appName(r.value) : undefined)

  /** Ctrl toggles one, Shift picks the run from the last one picked (Ctrl+Shift adds the run). */
  const pick = (i: number, e: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }, toggle = false) => {
    const next = new Set(sel)
    if (e.shiftKey && anchor.current != null) {
      const a = shown.findIndex((x) => x.i === anchor.current)
      const b = shown.findIndex((x) => x.i === i)
      if (a >= 0 && b >= 0) {
        if (!(e.ctrlKey || e.metaKey)) next.clear()
        for (let k = Math.min(a, b); k <= Math.max(a, b); k++) next.add(shown[k].i)
        setSel(next)
        return
      }
    }
    if (next.has(i) && (toggle || e.ctrlKey || e.metaKey || selecting)) next.delete(i)
    else next.add(i)
    anchor.current = i
    setSel(next)
  }
  const lineClick = (i: number, e: MouseEvent) => {
    if (canSelect && (e.ctrlKey || e.metaKey || e.shiftKey || selecting)) { setEditing(null); pick(i, e); return }
    if (!disabled) setEditing(i)
  }
  // Esc lets go; Ctrl+A picks everything shown while picking (not while typing in a box).
  useEffect(() => {
    if (!selecting) return
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest('.dialog, .menu, .pop-wrap')) return
      const typing = e.target instanceof HTMLElement && e.target.closest('input, textarea, select, [contenteditable]')
      if (e.key === 'Escape') { clear(); return }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a' && !typing) {
        e.preventDefault()
        setSel(new Set(shown.map((x) => x.i)))
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  const picked = rules.filter((_, i) => sel.has(i))
  const removeAll = (which: Set<number>) => { onChange(rules.filter((_, i) => !which.has(i))); clear() }

  // A computer's list: ↑ ↓ walk the lines, Delete removes, Ctrl+A picks them all, right-click opens the menu.
  const root = useRef<HTMLDivElement>(null)
  const [ctx, setCtx] = useState<number | null>(null)
  const acts = (i: number) => (sel.has(i) ? sel : new Set([i]))
  const listKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const line = (e.target as HTMLElement).closest<HTMLElement>('.rule-line')
    if (!line || e.target !== line) return
    const lines = [...e.currentTarget.querySelectorAll<HTMLElement>('.rule-line')]
    const at = lines.indexOf(line)
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); lines[at + (e.key === 'ArrowDown' ? 1 : -1)]?.focus() }
    else if (e.key === 'Delete' && !disabled) { e.preventDefault(); removeAll(acts(Number(line.dataset.i))); requestAnimationFrame(() => root.current?.querySelectorAll<HTMLElement>('.rule-line')[Math.max(0, Math.min(at, lines.length - 2))]?.focus()) }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a' && canSelect) { e.preventDefault(); setSel(new Set(shown.map((x) => x.i))) }
  }
  const openCtx = (i: number, e: MouseEvent) => {
    if (touch) return
    e.preventDefault()
    flushSync(() => setCtx(i))
    root.current?.querySelector('.row-ctx > .pop-wrap')?.dispatchEvent(new CustomEvent('gk-menu', { detail: { x: e.clientX, y: e.clientY } }))
  }
  const ctxRule = ctx != null ? rules[ctx] : undefined
  const ctxMany = ctx != null && sel.has(ctx) && sel.size > 1 ? sel.size : 0

  return (
    <div ref={root} className={cx('col gap-8 rule-list', plain && 'plain', touch && 'touch')}>
      {!disabled && !hideAdd && (
        <div className="col gap-4">
          <form className="rule-add" onSubmit={(e) => { e.preventDefault(); add() }}>
            <Select<Field> value={draft.field} onChange={(field) => { setDraft(withField(draft, field)); setNote('') }} options={fields.map((f) => ({ value: f, label: FIELD_LABELS[f] }))} />
            {draft.field !== 'adult' && <Select<Op> value={draft.op} onChange={(op) => setDraft({ ...draft, op })} options={opsFor(draft.field).map((o) => ({ value: o, label: OP_LABELS[o] }))} />}
            {draft.field === 'adult' ? <span className="t-bm c-muted rule-add-adult">Built-in detection</span> : draft.field === 'ytCategory' ? (
              <div className="pick-slot">
                <CategoryPick value={draft.value} taken={rules.filter((r) => r.field === 'ytCategory' && !(r.and ?? []).length).map((r) => r.value)}
                  onChange={(v) => { setDraft({ ...draft, value: v }); setNote('') }} />
              </div>
            ) : (
              <ValueInput field={draft.field} className={bad ? 'err' : undefined} value={draft.value} placeholder={draft.field === 'app' && draft.op !== 'regex' ? 'Search your apps' : `e.g. ${placeholder(draft.field, draft.op)}`} ariaLabel="What to match"
                onChange={(v) => { setDraft({ ...draft, value: v, label: undefined }); setNote('') }}
                onPick={(value, label) => { setDraft({ ...draft, value, label }); setNote('') }} />
            )}
            <Btn kind="tonal" icon="add" type="submit" disabled={!draft.value.trim() || bad}>{addLabel}</Btn>
          </form>
          {bad && <span className="field-help err">That pattern isn’t valid.</span>}
          {note && <span className="field-help">{note}</span>}
          {draft.field === 'adult' && <span className="field-help adult-rule-help">{ADULT_HELP}</span>}
        </div>
      )}
      {touch && rules.length > 8 && (
        <div className="rule-search">
          <Icon name="search" size={18} className="c-muted" />
          <input value={q} placeholder={`Search ${rules.length} rules`} onChange={(e) => setQ(e.target.value)} />
          {q && <IBtn icon="close" label="Clear" onClick={() => setQ('')} />}
        </div>
      )}
      {selecting && touch && (
        <>
          {/* In a sheet the bar takes the title row's place; elsewhere it sits above the list. */}
          {(() => {
            const bar = (
              <SelectionBar inSheet count={sel.size} onExit={clear} actions={<>
                <SelAction icon="selectAll" label="Select all" disabled={allShown} onClick={() => setSel(new Set([...sel, ...shown.map((x) => x.i)]))} />
                {onMove && <SelAction icon={disabled ? 'copy' : 'move'} label={disabled ? 'Copy' : 'Move'} onClick={() => onMove(picked, clear)} />}
                {!disabled && <SelAction icon="trash" label="Delete" onClick={() => { onChange(rules.filter((_, i) => !sel.has(i))); clear() }} />}
              </>} />
            )
            return headSlot ? createPortal(bar, headSlot) : bar
          })()}
          <BackExits onExit={clear} />
        </>
      )}
      {!touch && rules.length > 0 && (
        <div className={cx('rule-head', selecting && 'picking')} role="toolbar" aria-label={selecting ? 'Selected rules' : 'Rules'}>
          {canSelect && (
            <button type="button" className="rule-all" role="checkbox" aria-checked={allShown ? true : selecting ? 'mixed' : false} aria-label={allShown ? 'Clear selection' : 'Select all'} data-tip={allShown ? 'Clear selection' : 'Select all'}
              onClick={() => { setEditing(null); if (allShown) clear(); else setSel(new Set([...sel, ...shown.map((x) => x.i)])) }}><Icon name={allShown ? 'checkBox' : selecting ? 'checkBoxSome' : 'checkBoxOff'} size={18} /></button>
          )}
          <span className="t-ls grow">{selecting ? `${sel.size} selected` : needle ? `${shown.length} of ${rules.length}` : `${rules.length} ${rules.length === 1 ? noun.replace(/s$/, '') : noun}`}</span>
          {selecting ? (
            <>
              {bulk?.(picked, clear)}
              {!disabled && <Btn kind="text" icon="trash" onClick={() => removeAll(sel)}>Remove</Btn>}
              <IBtn icon="close" label="Clear selection" onClick={clear} />
            </>
          ) : rules.length > 6 && (
            <div className="rule-search">
              <Icon name="search" size={16} className="c-muted" />
              <input value={q} placeholder="Search" aria-label="Search these rules" onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape' && q) { e.stopPropagation(); setQ('') } }} />
              {q && <IBtn icon="close" label="Clear" onClick={() => setQ('')} />}
            </div>
          )}
        </div>
      )}
      {rules.length === 0 ? <div className="t-bm c-muted">{emptyText}</div> : shown.length === 0 ? <div className="t-bm c-muted">Nothing matches “{q}”.</div> : (
        <div className="rule-lines" onKeyDown={touch ? undefined : listKey}>
          {shown.map(({ r, i }) => editing === i ? (
            <div className="rule" key={i}>
              <CondRow cond={r} fields={fields} disabled={disabled}
                // A label names what the value stands for (the channel behind an @handle); it goes when the value changes.
                onChange={(c) => set(i, { ...r, ...c, label: c.value === r.value && c.field === r.field ? r.label : undefined })}
                onPick={(value, label) => set(i, { ...r, value, label })}
                onRemove={() => { setEditing(null); onChange(rules.filter((_, j) => j !== i)) }} />
              {r.field === 'adult' && <AdultRuleInfo rule={r} disabled={disabled} onChange={(nr) => set(i, nr)} />}
              {r.label && r.field !== 'adult' && <span className="field-help"><Icon name="video" size={14} style={{ verticalAlign: -2 }} /> {r.label}</span>}
              {(r.and ?? []).map((c, k) => (
                <div key={k} className="col gap-4">
                  <span className="and-tag">AND</span>
                  <CondRow cond={c} fields={fields.filter((f) => f !== 'adult')} disabled={disabled}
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
            <div className={cx('rule-line', canSelect && 'can-pick', touch && 'touch', selecting && 'picking', sel.has(i) && 'picked')} key={i} data-i={i} role="button" tabIndex={0} aria-pressed={selecting ? sel.has(i) : undefined}
              onContextMenu={touch ? undefined : (e) => openCtx(i, e)}
              {...press(i)}
              // Shift-click would also select the text in between.
              onMouseDown={(e) => { if (e.shiftKey && canSelect) e.preventDefault() }}
              onClick={(e) => lineClick(i, e)}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), selecting ? pick(i, e, true) : !disabled && setEditing(i))}>
              {touch && selecting && <span className="rule-tick" aria-hidden><Icon name={sel.has(i) ? 'checkCircle' : 'radioOff'} size={22} /></span>}
              {canSelect && !touch && (
                <span className="rule-check" role="checkbox" aria-checked={sel.has(i)} aria-label="Select"
                  onClick={(e) => { e.stopPropagation(); setEditing(null); pick(i, e, true) }}>
                  <Icon name={sel.has(i) ? 'checkBox' : 'checkBoxOff'} size={18} />
                </span>
              )}
              {!plain && <span className="k">{FIELD_LABELS[r.field]}{r.field === 'adult' ? '' : ` ${OP_LABELS[r.op]}`}</span>}
              <span className="v">
                {(!touch || r.field === 'app') && <RuleMark rule={r} name={shownName(r)} />}
                <span className="val">{r.field === 'adult' ? adultLine(r) : shownName(r) || r.value || <i className="c-muted">empty</i>}</span>
                {shownName(r) && shownName(r) !== r.value && r.field !== 'adult' && <span className="sub mono">{r.value}</span>}
                {(r.and ?? []).map((a, k) => <span key={k} className="and"><b>and</b> {FIELD_LABELS[a.field]} {OP_LABELS[a.op]} <span className="mono">{a.value}</span></span>)}
              </span>
              {!disabled ? <IBtn icon="close" label="Remove" onClick={(e) => { e.stopPropagation(); onChange(rules.filter((_, j) => j !== i)) }} /> : <span />}
            </div>
          ))}
        </div>
      )}
      {!touch && ctxRule && (
        <div className="row-ctx">
          <MoreMenu label="Rule">
            {!disabled && !ctxMany && <button type="button" role="menuitem" className="menu-item" onClick={() => { clear(); setEditing(ctx) }}><Icon name="edit" />Edit</button>}
            {bulk && <button type="button" role="menuitem" className="menu-item" onClick={() => {
              // The picked lines' own Move menu, opened for them.
              flushSync(() => { if (!sel.has(ctx!)) setSel(new Set([ctx!])) })
              window.setTimeout(() => root.current?.querySelector<HTMLElement>('.rule-head .pop-wrap > button')?.click())
            }}><Icon name={disabled ? 'copy' : 'move'} />{disabled ? 'Copy to…' : 'Move to…'}</button>}
            {!ctxMany && <button type="button" role="menuitem" className="menu-item" onClick={() => void navigator.clipboard?.writeText(ctxRule.value)}><Icon name="copy" />Copy text</button>}
            {!disabled && <><hr className="divider" /><button type="button" role="menuitem" className="menu-item" onClick={() => removeAll(acts(ctx!))}><Icon name="trash" />{ctxMany ? `Remove ${ctxMany}` : 'Remove'}<kbd>Del</kbd></button></>}
          </MoreMenu>
        </div>
      )}
    </div>
  )
}

/** A computer's lines carry the site's or app's own icon, so a long list is scanned by shape too. */
function RuleMark({ rule: r, name }: { rule: Rule; name?: string }) {
  if (r.op === 'regex') return null
  if (r.field === 'app') return <AppMark label={name || r.value} app={r.value} size={18} />
  if (r.field !== 'domain' && r.field !== 'url') return null
  const host = r.value.replace(/^https?:\/\//, '').split('/')[0]
  return host.includes('.') ? <AppMark label={host} domain={host} size={18} /> : null
}

/** While rules are selected on a phone, Back stops selecting (the sheet stays). */
function BackExits({ onExit }: { onExit: () => void }) {
  useBackCloses(onExit)
  return null
}

function CondRow({ cond, fields, onChange, onPick, onRemove, disabled }: { cond: Cond; fields: Field[]; onChange: (c: Cond) => void; onPick?: (value: string, label?: string) => void; onRemove: () => void; disabled?: boolean }) {
  const bad = cond.op === 'regex' && !!cond.value && !isValidRegex(cond.value)
  const spaces = cond.value !== cond.value.trim()
  return (
    <div className="col gap-4">
      <div className="cond">
        <Select<Field> value={cond.field} disabled={disabled} onChange={(field) => onChange(withField(cond, field))} options={fields.map((f) => ({ value: f, label: FIELD_LABELS[f] }))} />
        {cond.field === 'adult' ? <span /> : <Select<Op> value={cond.op} disabled={disabled} onChange={(op) => onChange({ ...cond, op })} options={opsFor(cond.field).map((o) => ({ value: o, label: OP_LABELS[o] }))} />}
        {cond.field === 'adult' ? <span className="t-bm c-muted rule-add-adult">Built-in detection</span> : cond.field === 'ytCategory' ? (
          <div className="pick-slot"><CategoryPick value={cond.value} disabled={disabled} onChange={(value) => onChange({ ...cond, value })} /></div>
        ) : (
          <ValueInput field={cond.field} className={bad ? 'err' : undefined} value={cond.value} disabled={disabled} placeholder={placeholder(cond.field, cond.op)} ariaLabel="What to match"
            onChange={(value) => onChange({ ...cond, value })} onPick={onPick} />
        )}
        {!disabled ? <IBtn icon="close" label="Remove" onClick={onRemove} /> : <span />}
      </div>
      {bad && <span className="field-help err">That pattern isn’t valid.</span>}
      {!bad && spaces && <span className="field-help"><Icon name="info" size={14} style={{ verticalAlign: -2 }} /> Spaces at the start or end are ignored.</span>}
    </div>
  )
}

function placeholder(f: Field, op: Op): string {
  if (op === 'regex') return 'reddit\\.com/r/(drama|news)'
  switch (f) {
    case 'domain': return 'example.com'
    case 'url': return 'youtube.com/shorts'
    case 'app': return op === 'equals' ? 'Search your apps' : 'Photoshop'
    case 'title': return 'podcast'
    case 'page': return 'spoiler'
    case 'ytChannel': return '@handle'
    case 'reddit': return 'r/AskReddit'
    default: return 'A word or name'
  }
}
