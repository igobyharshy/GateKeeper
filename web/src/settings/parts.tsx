// Pieces the phone Settings screens share. Every screen in web/src/settings/ takes its data and
// callbacks as props and never fetches: the pages wire them to the store (pages/Settings.tsx,
// pages/Categories.tsx) and the dev pages (web/src/dev/) to fake data.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Icon, type IconName } from '../ui/Icon'
import { Btn, Dialog, cx } from '../ui/kit'

/** A failed save: what went wrong and one way to try again. Stays until the next save works. */
export function SaveError({ error, onRetry }: { error?: string | null; onRetry?: () => void }) {
  if (!error) return null
  return (
    <div className="set-error" role="alert">
      <Icon name="cloudOff" />
      <span className="set-error-text"><span className="t-bl">Couldn’t save</span><span className="t-bm">{friendly(error)}</span></span>
      {onRetry && <Btn kind="text" onClick={onRetry}>Try again</Btn>}
    </div>
  )
}

/** Server and network messages in plain words. */
export function friendly(error: string): string {
  if (/strict mode/i.test(error)) return 'Strict Mode is on, so this can’t change now.'
  if (/fetch|network|offline|timeout/i.test(error)) return 'Check your connection.'
  return error
}

/** A one-line note under a section (Strict Mode, why something is off). Not a button. */
export function Note({ icon = 'info', children }: { icon?: IconName; children: ReactNode }) {
  return <p className="set-note"><Icon name={icon} />{children}</p>
}

/**
 * A text field that saves itself: [onCommit] runs 600 ms after typing stops, when the field loses
 * focus and when it goes away (Back), and only when the text changed. Shows [value] until edited.
 */
export function AutoField({ label, value, onCommit, placeholder, help, autoFocus, disabled, maxLength = 80, allowEmpty = true, bare }: {
  label: string; value: string; onCommit: (v: string) => void; placeholder?: string; help?: ReactNode; autoFocus?: boolean; disabled?: boolean
  maxLength?: number; allowEmpty?: boolean
  /** The box alone: a form row (blocking/DeskForm.tsx) already says what it is. */
  bare?: boolean
}) {
  const [text, setText] = useState(value)
  const saved = useRef(value)
  const latest = useRef(text)
  latest.current = text
  const commit = useRef(onCommit)
  commit.current = onCommit
  // A new value from outside (it loaded, or changed elsewhere) replaces the text unless you're editing it.
  const editing = useRef(false)
  useEffect(() => { if (!editing.current) { setText(value); saved.current = value } }, [value])
  const flush = () => {
    const v = latest.current.trim()
    if (v === saved.current.trim() || (!allowEmpty && !v)) return
    saved.current = v
    commit.current(v)
  }
  useEffect(() => {
    if (!editing.current) return
    const t = window.setTimeout(flush, 600)
    return () => window.clearTimeout(t)
  }, [text]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => flush(), []) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={cx('col gap-4', bare && 'field-bare')}>
      <div className={cx('field', disabled && 'disabled')}>
        {!bare && <label>{label}</label>}
        <input aria-label={bare ? label : undefined} value={text} placeholder={placeholder} autoFocus={autoFocus} disabled={disabled} maxLength={maxLength}
          onChange={(e) => { editing.current = true; setText(e.target.value) }}
          onBlur={() => { flush(); editing.current = false }}
          onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
      </div>
      {help && <span className="field-help">{help}</span>}
    </div>
  )
}

export interface PickOption<T extends string> { value: T; label: ReactNode; sub?: ReactNode; lead?: ReactNode; indent?: number; disabled?: boolean }

/**
 * A sheet of choices, one tap each (a radio list): the picked one is marked. Used for "Put … in",
 * "Move to…", "Runs on" and similar. Closing without a tap changes nothing.
 */
export function PickSheet<T extends string>({ title, options, value, onPick, onClose, footer }: {
  title: ReactNode; options: PickOption<T>[]; value?: T | null; onPick: (v: T) => void; onClose: () => void; footer?: ReactNode
}) {
  return (
    <Dialog title={title} onClose={onClose} className="pick-sheet">
      <div className="pick-list" role="radiogroup">
        {options.map((o) => (
          <button key={o.value} type="button" role="radio" aria-checked={value === o.value} disabled={o.disabled}
            className={cx('pick-row state', value === o.value && 'on')} style={o.indent ? { paddingLeft: `calc(var(--space-4) + ${Math.min(o.indent, 3)} * var(--space-4))` } : undefined}
            onClick={() => onPick(o.value)}>
            {o.lead && <span className="pick-lead">{o.lead}</span>}
            <span className="pick-text"><span className="t-bl">{o.label}</span>{o.sub && <span className="t-bm">{o.sub}</span>}</span>
            <Icon name={value === o.value ? 'radioOn' : 'radioOff'} className="pick-radio" />
          </button>
        ))}
      </div>
      {footer}
    </Dialog>
  )
}

/** A colour dot in the 40 px lead tile (categories). */
export function Dot({ color }: { color: string }) {
  return <i className="set-dot" style={{ background: color }} />
}

/** Rows leave with a short fade (150 ms, none under reduced motion) before the list drops them. */
export function useLeaving(ms = 160): [Set<string>, (key: string, then: () => void) => void] {
  const [leaving, setLeaving] = useState<Set<string>>(new Set())
  const leave = (key: string, then: () => void) => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduce) { then(); return }
    setLeaving((s) => new Set(s).add(key))
    window.setTimeout(() => { then(); setLeaving((s) => { const n = new Set(s); n.delete(key); return n }) }, ms)
  }
  return [leaving, leave]
}
