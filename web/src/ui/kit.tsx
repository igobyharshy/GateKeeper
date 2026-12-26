// Small component kit in Ontrack's design language (see styles/base.css).
import { createContext, useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { Link, useNavigate } from 'react-router-dom'
import { Icon, type IconName } from './Icon'

export const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ')

type BtnKind = 'filled' | 'tonal' | 'elevated' | 'outlined' | 'text' | 'error' | 'error-text'

export function Btn({ kind = 'filled', icon, trail, big, children, className, ...rest }: {
  kind?: BtnKind; icon?: IconName; trail?: IconName; big?: boolean; children?: ReactNode
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={cx('btn state', kind, icon && 'has-icon', trail && 'has-trail', big && 'big', className)} {...rest}>
      {icon && <Icon name={icon} />}
      {children}
      {trail && <Icon name={trail} />}
    </button>
  )
}

export function IBtn({ icon, label, kind, sm, className, ...rest }: {
  icon: IconName; label: string; kind?: 'tonal' | 'filled' | 'selected' | 'outlined'; sm?: boolean
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" aria-label={label} data-tip={label} className={cx('ibtn state', kind, sm && 'sm', className)} {...rest}>
      <Icon name={icon} />
    </button>
  )
}

/** [kind] is the M3 chip type: assist (an action), filter (on/off, shows a check) or input (something entered). */
export function Chip({ children, icon, sel, onClick, title, kind, label }: {
  children: ReactNode; icon?: IconName; sel?: boolean; onClick?: () => void; title?: string; kind?: 'assist' | 'filter' | 'input'
  /** An accessible name that says more than the visible text (it must contain it). */
  label?: string
}) {
  return (
    <button type="button" title={title} aria-label={label} className={cx('chip state', kind && `chip-${kind}`, sel && 'sel', icon && 'has-lead')} onClick={onClick} aria-pressed={sel}>
      {sel ? <Icon name="check" /> : icon && <Icon name={icon} />}
      {children}
    </button>
  )
}

/** [why] is the reason a disabled switch is disabled (shown on hover, read aloud with it). */
export function Switch({ on, onChange, label, disabled, why }: { on: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean; why?: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} title={disabled ? why : undefined} aria-description={disabled ? why : undefined}
      className={cx('switch', on && 'on')} onClick={(e) => { e.stopPropagation(); onChange(!on) }} style={disabled ? { opacity: 0.38 } : undefined}>
      <span className="thumb">{on && <Icon name="check" />}</span>
    </button>
  )
}

/** Arrow keys, Home and End inside a radio group: they move and pick, like every radio group on a computer. */
export function radioKeys(e: React.KeyboardEvent<HTMLElement>) {
  const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
  if (!step && e.key !== 'Home' && e.key !== 'End') return
  if (e.altKey || e.ctrlKey || e.metaKey) return
  const all = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]:not(:disabled)')]
  const at = all.indexOf(document.activeElement as HTMLElement)
  if (at < 0) return
  e.preventDefault()
  e.stopPropagation()
  const next = e.key === 'Home' ? all[0] : e.key === 'End' ? all[all.length - 1] : all[(at + step + all.length) % all.length]
  next.focus()
  next.click()
}

/** M3 segmented button; [full] stretches the segments equally across the width. */
/** ← and → between the tabs of a tab list, Home and End to its ends. */
export function tabKeys(e: React.KeyboardEvent<HTMLElement>) {
  const all = [...e.currentTarget.querySelectorAll<HTMLElement>('[role=tab]')]
  const i = all.indexOf(e.target as HTMLElement)
  const to = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : -1
  if (i < 0 || !all[to]) return
  e.preventDefault()
  all[to].focus(); all[to].click()
}

export function Seg<T extends string>({ items, value, onChange, full, label }: { items: { value: T; label?: string; icon?: IconName; tip?: string; k?: string }[]; value: T; onChange: (v: T) => void; full?: boolean; label?: string }) {
  return (
    <div className={cx('seg', full && 'full')} role="radiogroup" aria-label={label} onKeyDown={radioKeys}>
      {items.map((it) => (
        <button key={it.value} type="button" role="radio" aria-checked={value === it.value} tabIndex={value === it.value ? 0 : -1} className={cx('state', value === it.value && 'on')} onClick={() => onChange(it.value)} data-tip={it.tip} data-key={it.k}>
          {value === it.value ? <Icon name="check" /> : it.icon && <Icon name={it.icon} />}
          {it.label}
        </button>
      ))}
    </div>
  )
}

export function Field({ label, value, onChange, placeholder, type = 'text', sm, error, autoFocus, onKeyDown, onBlur, style, disabled, inputMode, mono, autoComplete, support, trailing, name, autoCapitalize, spellCheck, enterKeyHint, inputRef, ...aria }: {
  label?: string; value: string; onChange: (v: string) => void; placeholder?: string; type?: string; sm?: boolean
  /** true marks the field wrong; a string also says why, under the field (read with it). */
  error?: boolean | string
  autoFocus?: boolean; onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void; onBlur?: () => void; style?: CSSProperties
  disabled?: boolean; inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode']; mono?: boolean; autoComplete?: string
  /** A short line under the field (M3 supporting text); an error string replaces it. */
  support?: ReactNode
  /** An icon button at the end of the field (show password). */
  trailing?: ReactNode
  name?: string; autoCapitalize?: string; spellCheck?: boolean; enterKeyHint?: React.InputHTMLAttributes<HTMLInputElement>['enterKeyHint']
  inputRef?: RefObject<HTMLInputElement | null>
  'aria-label'?: string; 'aria-describedby'?: string
}) {
  const id = useId()
  const note = typeof error === 'string' && error ? error : support
  const field = (
    <div className={cx('field', sm && 'sm', error && 'err')} style={{ ...(disabled ? { opacity: 0.6 } : {}), ...(note ? {} : style) }}>
      {label && <label htmlFor={id}>{label}</label>}
      <input id={id} ref={inputRef} type={type} value={value} placeholder={placeholder} autoFocus={autoFocus} disabled={disabled} inputMode={inputMode} autoComplete={autoComplete}
        name={name} autoCapitalize={autoCapitalize} spellCheck={spellCheck} enterKeyHint={enterKeyHint} aria-invalid={error ? true : undefined}
        className={mono ? 'mono' : undefined} onChange={(e) => onChange(e.target.value)} onKeyDown={onKeyDown} onBlur={onBlur} {...aria}
        aria-describedby={[note ? `${id}-note` : '', aria['aria-describedby'] ?? ''].filter(Boolean).join(' ') || undefined} />
      {trailing}
    </div>
  )
  if (!note) return field
  return (
    <div className="field-wrap" style={style}>
      {field}
      <span id={`${id}-note`} className={cx('field-help', typeof error === 'string' && error && 'err')}>{note}</span>
    </div>
  )
}

/**
 * A dropdown: the list opens right under the field (above it when there's no room), never as the
 * system's pop-up in the middle of the screen. Arrow keys, Home/End, Enter, Esc; Back closes it on a phone.
 */
/** An option; [note] is a short muted word at its end ("Added"). */
export interface SelectOption<T extends string> { value: T; label: string; note?: string }

export function Select<T extends string>({ value, onChange, options, disabled, label, ariaLabel, placeholder }: {
  value: T; onChange: (v: T) => void; options: SelectOption<T>[]; disabled?: boolean; label?: string; ariaLabel?: string
  /** Shown, muted, while [value] is none of the options. */
  placeholder?: string
}) {
  const [open, setOpen] = useState(false)
  const btn = useRef<HTMLButtonElement>(null)
  const id = useId()
  const cur = options.find((o) => o.value === value)
  return (
    <>
      <button ref={btn} type="button" className="select-btn outlined sel-native" disabled={disabled} aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? id : undefined} aria-label={ariaLabel ? `${ariaLabel}, ${cur?.label ?? ''}` : undefined}
        onClick={() => setOpen(!open)}
        onKeyDown={(e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setOpen(true) } }}>
        {label && <span className="c-muted">{label}</span>}
        <span className={cx('sel-value', !cur && placeholder && 'c-muted')}>{cur?.label ?? placeholder ?? ''}</span>
        <Icon name="chevDown" />
      </button>
      {open && <SelectList id={id} anchor={btn} options={options} value={value} label={ariaLabel ?? label}
        onPick={(v) => { setOpen(false); btn.current?.focus({ preventScroll: true }); if (v !== value) onChange(v) }}
        onClose={() => setOpen(false)} />}
    </>
  )
}

function SelectList<T extends string>({ id, anchor, options, value, label, onPick, onClose }: {
  id: string; anchor: RefObject<HTMLButtonElement | null>; options: SelectOption<T>[]; value: T; label?: string; onPick: (v: T) => void; onClose: () => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<CSSProperties>({ visibility: 'hidden' })
  const [active, setActive] = useState(Math.max(0, options.findIndex((o) => o.value === value)))
  useBackCloses(onClose)
  useLayoutEffect(() => {
    const place = () => {
      const a = anchor.current?.getBoundingClientRect()
      const el = box.current
      if (!a || !el) return
      const gap = 4, edge = 8
      const h = Math.min(el.scrollHeight, 360)
      const below = window.innerHeight - a.bottom - gap - edge
      const up = below < h && a.top - gap - edge > below
      const width = Math.max(a.width, 160)
      const left = Math.min(Math.max(edge, a.left), window.innerWidth - width - edge)
      setPos(up ? { left, minWidth: width, bottom: window.innerHeight - a.top + gap, maxHeight: Math.min(360, a.top - gap - edge) }
        : { left, minWidth: width, top: a.bottom + gap, maxHeight: Math.min(360, below) })
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => { window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true) }
  }, [anchor])
  useEffect(() => {
    const outside = (e: PointerEvent) => { const t = e.target as Node; if (!box.current?.contains(t) && !anchor.current?.contains(t)) onClose() }
    document.addEventListener('pointerdown', outside, true)
    return () => document.removeEventListener('pointerdown', outside, true)
  }, [anchor, onClose])
  useEffect(() => { box.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.focus({ preventScroll: false }) }, [active])
  const keys = (e: React.KeyboardEvent) => {
    const n = options.length
    if (e.key === 'ArrowDown') setActive((i) => (i + 1) % n)
    else if (e.key === 'ArrowUp') setActive((i) => (i - 1 + n) % n)
    else if (e.key === 'Home') setActive(0)
    else if (e.key === 'End') setActive(n - 1)
    else if (e.key === 'Escape') { onClose(); anchor.current?.focus() }
    else if (e.key === 'Tab') { onClose(); return }
    else return
    e.preventDefault()
    e.stopPropagation()
  }
  return createPortal(
    <div ref={box} id={id} className="menu sel-list" role="listbox" aria-label={label} style={pos} onKeyDown={keys}>
      {options.map((o, i) => (
        <button key={o.value} type="button" role="option" aria-selected={o.value === value} data-i={i} tabIndex={i === active ? 0 : -1}
          className={cx('menu-item', o.value === value && 'on')} onClick={() => onPick(o.value)}>
          <span className="grow">{o.label}</span>
          {o.note && <span className="t-bs c-muted">{o.note}</span>}
          {o.value === value && <Icon name="check" />}
        </button>
      ))}
    </div>,
    document.body,
  )
}

export function useEsc(fn: () => void, active = true) {
  useEffect(() => {
    if (!active) return
    const h = (e: KeyboardEvent) => e.key === 'Escape' && fn()
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [fn, active])
}

const PHONE_QUERY = '(max-width: 860px)'
/** True on phone-sized screens, where the layout is built for a phone (not a narrow computer page). */
export function useNarrow(query = PHONE_QUERY): boolean {
  const [on, setOn] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches)
  useEffect(() => {
    const m = window.matchMedia(query)
    const h = () => setOn(m.matches)
    m.addEventListener('change', h)
    return () => m.removeEventListener('change', h)
  }, [query])
  return on
}

/** The page's scrolling area (the shell's <main>). */
const scroller = () => document.querySelector<HTMLElement>('.main')

/**
 * Computers: everything under a page's toolbar, on the window's content sheet. The toolbar never
 * scrolls; this does. [split] makes it two panes side by side (SplitList, SplitDetail) that scroll on
 * their own. Phones: only the children, because there the page itself scrolls.
 */
export function PageBody({ children, split, className }: { children: ReactNode; split?: boolean; className?: string }) {
  if (useNarrow()) return <>{children}</>
  return <div className={cx('pg-body', split && 'split', className)}>{children}</div>
}

/**
 * Computers: the detail half of a split page. Its header (what this is, and what you can do with it)
 * stays while the content under it scrolls. [title] may be a field (a profile's name is edited in place).
 */
export function Pane({ title, sub, lead, actions, tabs, children, className }: {
  title?: ReactNode; sub?: ReactNode; lead?: ReactNode; actions?: ReactNode
  /** A row of tabs under the head; it stays while the pane scrolls. */
  tabs?: ReactNode; children: ReactNode; className?: string
}) {
  return (
    <section className={cx('split-detail', className)}>
      {title != null && (
        <header className="pane-head">
          {lead}
          <div className="pane-title">{typeof title === 'string' ? <h2>{title}</h2> : title}{sub && <span className="pane-sub ellipsis">{sub}</span>}</div>
          {actions && <div className="pane-actions">{actions}</div>}
        </header>
      )}
      {tabs}
      <div className="pane-body"><div className="pane-in">{children}</div></div>
    </section>
  )
}

/** True once the page has scrolled more than [past] px (the top bar changes colour). */
function useScrolled(past = 4): boolean {
  const [on, setOn] = useState(false)
  useEffect(() => {
    const el = scroller()
    if (!el) return
    const h = () => setOn(el.scrollTop > past)
    h()
    el.addEventListener('scroll', h, { passive: true })
    return () => el.removeEventListener('scroll', h)
  }, [past])
  return on
}

/**
 * Back for a page: the previous page when it's one of this app's, otherwise [parent] (a page
 * opened from a link or the Android app has no in-app page before it).
 */
export function useBack(parent: string): () => void {
  const nav = useNavigate()
  return useCallback(() => {
    if ((window.history.state?.idx ?? 0) > 0) nav(-1)
    else nav(parent, { replace: true })
  }, [nav, parent])
}

/** The address whose top bar last took focus: a bar that mounts again on the same page (after loading) leaves focus alone. */
let focusedFor: string | null = null
/**
 * The page's top app bar on phones: Back on sub-pages, the title, up to 3 actions, and an optional
 * toolbar under it for controls that must never move. It sets the document title and, after a
 * navigation, moves focus to the title.
 * [titleMenu] makes the title a button that opens a menu or sheet. [docTitle] names the page when
 * [title] isn't plain text.
 */
export function TopBar({ title, back, actions, titleMenu, toolbar, docTitle }: {
  title: ReactNode; back?: () => void; actions?: ReactNode; titleMenu?: () => void; toolbar?: ReactNode; docTitle?: string
}) {
  const scrolled = useScrolled()
  const h1 = useRef<HTMLHeadingElement>(null)
  const name = docTitle ?? (typeof title === 'string' ? title : '')
  useEffect(() => { if (name) document.title = `${name} · Gatekeeper` }, [name])
  useEffect(() => {
    // The first page of a visit, or the same page again: not a navigation.
    const first = focusedFor === null
    const here = location.pathname + location.search
    if (focusedFor === here) return
    focusedFor = here
    if (first) return
    const a = document.activeElement
    // Leave focus where the page put it (a field it opened ready to type in, a sheet).
    if (a && (a.matches('input, textarea, select') || a.closest('[role="dialog"], [role="alertdialog"]'))) return
    h1.current?.focus({ preventScroll: true })
  }, [])
  return (
    <header className={cx('topbar', back && 'sub', scrolled && 'scrolled')}>
      <div className="tb-row">
        {back && <IBtn className="tb-lead" icon="back" label="Back" onClick={back} />}
        <h1 className="tb-title" ref={h1} tabIndex={-1}>
          {titleMenu ? (
            <button type="button" className="tb-title-btn state" onClick={titleMenu} aria-haspopup="dialog">
              <span>{title}</span><Icon name="chevDown" />
            </button>
          ) : title}
        </h1>
        {actions && <div className="tb-actions">{actions}</div>}
      </div>
      {toolbar && <div className="tb-toolbar">{toolbar}</div>}
    </header>
  )
}

/** A grouped list: rows joined with 2 px gaps, rounded as one. */
export function ListGroup({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('lgroup', className)}>{children}</div>
}

/**
 * One list row (M3 list item). The whole row is the target: [href] or [onClick]. [lead] is a bare
 * 24 px icon, or with [box] sits in a 40 px tile (don't mix the two in one group). The trailing
 * slot is [meta] text, then [trail]: 'chev' for a chevron, or a control (a Switch) that keeps its
 * own taps. A switch-only row passes the same toggle as [onClick].
 */
export function ListRow({ lead, box, title, sub, meta, trail, onClick, href, danger, disabled, className }: {
  lead?: ReactNode; box?: boolean; title: ReactNode; sub?: ReactNode; meta?: ReactNode; trail?: 'chev' | ReactNode
  onClick?: () => void; href?: string; danger?: boolean; disabled?: boolean; className?: string
}) {
  const body = (
    <>
      {lead && <span className={cx('lrow-lead', box && 'box')}>{lead}</span>}
      <span className="lrow-text">
        <span className="lrow-title">{title}</span>
        {sub && <span className="lrow-sub">{sub}</span>}
      </span>
    </>
  )
  return (
    <div className={cx('lrow', sub != null && 'two', danger && 'danger', disabled && 'disabled', className)}>
      {href ? <Link className="lrow-main" to={href}>{body}</Link>
        : onClick ? <button type="button" className="lrow-main" onClick={onClick} disabled={disabled}>{body}</button>
          : <div className="lrow-main">{body}</div>}
      {meta != null && <span className="lrow-meta">{meta}</span>}
      {trail === 'chev' ? <Icon name="chevRight" className="lrow-chev" /> : trail != null && <span className="lrow-trail">{trail}</span>}
    </div>
  )
}

/** A section's header, outside its group, with an optional trailing text button. */
export function SectionHeader({ title, action }: { title: ReactNode; action?: ReactNode }) {
  return <div className="sec-head"><h2>{title}</h2>{action}</div>
}

/** A card: one padding everywhere; a header row (title + actions) when given. */
export function Card({ title, actions, children, className }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx('card kit', className)}>
      {(title != null || actions) && <div className="card-row">{title != null && <h2 className="card-title">{title}</h2>}{actions}</div>}
      {children}
    </section>
  )
}

/** A status that changes what works (blocking off, Strict Mode unlocked), with its one action. */
export function Banner({ tone, icon, title, line, action }: {
  tone: 'error' | 'active' | 'info'; icon: IconName; title: ReactNode; line?: ReactNode; action: { label: string; run: () => void }
}) {
  return (
    <div className={cx('banner', tone)}>
      <Icon name={icon} />
      <span className="b-text"><span className="b-title">{title}</span>{line && <span className="b-line">{line}</span>}</span>
      <Btn kind="tonal" onClick={action.run}>{action.label}</Btn>
    </div>
  )
}

/** Off / On / Locked and similar: a label, never a button. */
export function Badge({ tone = 'off', icon, children }: { tone?: 'off' | 'on' | 'locked'; icon?: IconName; children: ReactNode }) {
  return <span className={cx('st-badge', tone)}>{icon && <Icon name={icon} />}{children}</span>
}

/** How much of something is used: a bar with its value written beside the label. */
export function Meter({ value, max, label, valueText, sub }: { value: number; max: number; label: ReactNode; valueText: string; sub?: ReactNode }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0
  return (
    <div className={cx('meter', max > 0 && value >= max && 'over')}>
      <div className="meter-head"><span>{label}</span><span className="t-num">{valueText}</span></div>
      <div className="meter-track" role="meter" aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(value, max)} aria-valuetext={valueText}>
        <i style={{ width: `${pct}%` }} />
      </div>
      {sub && <span className="meter-sub">{sub}</span>}
    </div>
  )
}

/**
 * The page's main create action on phones (an extended FAB above the navigation bar). It shrinks
 * to its icon while the page scrolls down and grows back on the way up.
 */
/** [why] disables it and says why (Strict Mode). */
export function Fab({ icon, label, onClick, why }: { icon: IconName; label: string; onClick: () => void; why?: string }) {
  const [small, setSmall] = useState(false)
  useEffect(() => {
    const el = scroller()
    if (!el) return
    let last = el.scrollTop
    const h = () => {
      const y = el.scrollTop
      if (y < FAB_COLLAPSE_AFTER || y < last) setSmall(false)
      else if (y > last) setSmall(true)
      last = y
    }
    el.addEventListener('scroll', h, { passive: true })
    return () => el.removeEventListener('scroll', h)
  }, [])
  return createPortal(
    <button type="button" className={cx('fab state', small && 'collapsed')} onClick={onClick} aria-label={label} disabled={!!why} title={why} aria-description={why}>
      <Icon name={why ? 'lock' : icon} /><span className="fab-label" aria-hidden>{label}</span>
    </button>,
    document.body,
  )
}
const FAB_COLLAPSE_AFTER = 48

/**
 * A loading placeholder with the loaded component's boxes and heights, so nothing moves when the
 * data arrives. A list shows [rows] rows, or as many as it had last time ([remember], see
 * rememberCount), else 3.
 */
export function Skeleton({ variant, rows, remember, oneLine, height }: {
  variant: 'hero' | 'list' | 'chart' | 'box'; rows?: number; remember?: string; oneLine?: boolean; height?: string
}) {
  // 'box': one block of a page's own height, written with tokens, for sections that aren't on the kit's rows yet.
  if (variant === 'box') return <div className="skeleton skel box" style={{ height }} aria-hidden />
  if (variant !== 'list') return <div className={cx('skeleton skel', variant)} aria-hidden />
  const n = rows ?? readCount(remember) ?? 3
  return (
    <div className={cx('skel-list', oneLine && 'one')} aria-hidden>
      {Array.from({ length: n }, (_, i) => <div key={i} className="skeleton" />)}
    </div>
  )
}
const COUNT_KEY = 'gk-count:'
/** How many rows a list had last time (up to 12), or [fallback]. */
export function lastCount(key: string, fallback: number): number {
  return readCount(key) ?? fallback
}
function readCount(key?: string, max = 12): number | null {
  if (!key) return null
  try {
    const n = Number(localStorage.getItem(COUNT_KEY + key))
    return Number.isInteger(n) && n > 0 ? Math.min(n, max) : null
  } catch {
    return null // storage blocked: the default count
  }
}
/** The height in px a list had last time, for lists whose rows wrap differently from one another (null the first time). */
export function lastHeight(key: string): number | null {
  return readCount('px:' + key, 4000)
}
/** Remembers a list's height for its next skeleton. */
export function rememberHeight(key: string, px: number) {
  rememberCount('px:' + key, Math.min(Math.round(px), 4000))
}
/** Remembers how many rows a list had, for its next skeleton. */
export function rememberCount(key: string, n: number) {
  try { localStorage.setItem(COUNT_KEY + key, String(n)) } catch { /* storage blocked: the default count */ }
}

let sheetIds = 0
const openSheets = new Set<number>()
/**
 * On a phone, the system Back button closes an open sheet instead of leaving the page: the sheet
 * adds a history entry (same address) and closes when it's popped. While the sheet shows a second
 * view ([onBack] set), Back returns to the first view and the sheet stays open.
 */
export function useBackCloses(onClose: () => void, onBack?: () => void) {
  const close = useRef(onClose)
  close.current = onClose
  const back = useRef(onBack)
  back.current = onBack
  useEffect(() => {
    if (!window.matchMedia(PHONE_QUERY).matches) return
    const id = ++sheetIds
    // A sheet opened in place of one that just closed takes over its history entry.
    const cur = history.state?.gkSheet
    if (cur && !openSheets.has(cur)) history.replaceState({ ...history.state, gkSheet: id }, '')
    else history.pushState({ ...(history.state ?? {}), gkSheet: id }, '')
    openSheets.add(id)
    let popped = false
    const pop = () => {
      // A sheet on top of this one closing pops back to this sheet's own entry: stay open then.
      if ((history.state?.gkSheet ?? 0) >= id) return
      if (back.current) {
        back.current()
        history.pushState({ ...(history.state ?? {}), gkSheet: id }, '')
        return
      }
      popped = true
      close.current()
    }
    window.addEventListener('popstate', pop)
    return () => {
      openSheets.delete(id)
      window.removeEventListener('popstate', pop)
      // Closed by a button or by opening another sheet in its place: drop this sheet's history entry,
      // unless a new sheet (or a page) has already been pushed on top, which would be popped instead.
      if (!popped) window.setTimeout(() => { if (history.state?.gkSheet === id) history.back() }, 0)
    }
  }, [])
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
const modals: HTMLElement[] = []
/**
 * A modal's focus: it moves in on open ([initial], else the title, unless something inside already
 * took it), Tab stays inside, the page behind is inert, and focus returns to the opener on close.
 */
function useModalFocus(box: RefObject<HTMLElement | null>, title: RefObject<HTMLElement | null>, initial?: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = box.current
    if (!el) return
    const opener = document.activeElement as HTMLElement | null
    modals.push(el)
    document.getElementById('root')?.setAttribute('inert', '')
    if (!el.contains(document.activeElement)) (initial?.current ?? title.current)?.focus({ preventScroll: true })
    const trap = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || modals[modals.length - 1] !== el) return
      const all = [...el.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((x) => x.offsetParent !== null || x === document.activeElement)
      if (!all.length) { e.preventDefault(); return }
      const first = all[0], last = all[all.length - 1]
      const inside = el.contains(document.activeElement)
      if (e.shiftKey && (!inside || document.activeElement === first || document.activeElement === title.current)) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && (!inside || document.activeElement === last)) { e.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', trap, true)
    return () => {
      document.removeEventListener('keydown', trap, true)
      modals.splice(modals.indexOf(el), 1)
      if (!modals.length) document.getElementById('root')?.removeAttribute('inert')
      // After the click that closed it has finished with focus (a tap on the scrim would otherwise drop focus to the page).
      window.setTimeout(() => { if (!modals.length && opener?.isConnected) opener.focus({ preventScroll: true }) })
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
}

let sheetsOpen = 0
/**
 * A dialog on a computer, a bottom sheet on a phone (drag the handle down, tap outside or press Back
 * to close). [close] adds an ✕ in the title row (on phones only for [full]-height sheets).
 * One level only: for a second step, show it in the same sheet ([view] names the step, [onBack]
 * puts a back arrow in the title row and makes Back return to the first step).
 * Focus starts on the title (or [initialFocus]), stays inside, and returns to the opener.
 */
/**
 * A sheet's header slot: content portalled into it (a selection bar) takes the title row's place,
 * the same height, so nothing under it moves. Empty (and hidden) otherwise.
 */
export const SheetHeadSlot = createContext<HTMLElement | null>(null)
/** True inside a dialog or sheet: pickers there open as dropdowns, never as a second sheet. */
export const InSheet = createContext(false)

export function Dialog({ title, onClose, children, actions, width = 520, close, closeAbove, className, onBack, view, initialFocus, full }: {
  title: ReactNode; onClose: () => void; children: ReactNode; actions?: ReactNode; width?: number; close?: boolean; className?: string
  /** Phones: the close button floats above the sheet, centred, where the thumb taps to leave anyway (computers: in the title). */
  closeAbove?: boolean
  onBack?: () => void; view?: string; initialFocus?: RefObject<HTMLElement | null>; full?: boolean
}) {
  useEsc(onBack ?? onClose)
  useBackCloses(onClose, onBack)
  const narrow = useNarrow()
  const titleId = useId()
  const box = useRef<HTMLDivElement>(null)
  const head = useRef<HTMLHeadingElement>(null)
  useModalFocus(box, head, initialFocus)
  useEffect(() => {
    // Phones show one sheet at a time: a second step replaces the content ([view]), it doesn't stack.
    if (++sheetsOpen > 1 && narrow && import.meta.env.DEV) console.error('Dialog: a second sheet opened over another one; use [view] instead.')
    return () => { sheetsOpen-- }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const shown = useRef(view)
  const step = view !== shown.current ? (onBack ? 'view-push' : 'view-pop') : ''
  useEffect(() => { shown.current = view }, [view])
  // A second view keeps the first one's height, so the sheet doesn't jump between steps.
  const body = useRef<HTMLDivElement>(null)
  const [firstHeight, setFirstHeight] = useState<number | null>(null)
  useLayoutEffect(() => { if (view !== undefined && body.current) setFirstHeight(body.current.offsetHeight) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // Focus follows the step: into the sheet's title on a second view, back to the row that opened it on return.
  const opener = useRef<string | null>(null)
  const firstView = useRef(true)
  useEffect(() => {
    if (firstView.current) { firstView.current = false; return }
    const row = !onBack && opener.current ? [...(body.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])].find((e) => e.innerText.trim() === opener.current) : undefined
    ;(row ?? head.current)?.focus({ preventScroll: true })
  }, [view]) // eslint-disable-line react-hooks/exhaustive-deps
  // Scrolled content shows a hairline under the title (phones: only the content scrolls).
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => setScrolled(false), [view])
  const [slot, setSlot] = useState<HTMLDivElement | null>(null)
  const [dy, setDy] = useState(0)
  const start = useRef<number | null>(null)
  const drag = {
    onPointerDown: (e: React.PointerEvent) => { start.current = e.clientY; (e.target as HTMLElement).setPointerCapture?.(e.pointerId) },
    onPointerMove: (e: React.PointerEvent) => { if (start.current != null) setDy(Math.max(0, e.clientY - start.current)) },
    onPointerUp: () => { if (start.current != null && dy > DRAG_CLOSE) onClose(); start.current = null; setDy(0) },
    onPointerCancel: () => { start.current = null; setDy(0) },
  }
  return createPortal(
    <div className="scrim sheet-scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} className={cx('dialog', full && 'full', scrolled && 'scrolled', closeAbove && narrow && 'close-above', className)} role="dialog" aria-modal aria-labelledby={titleId}
        style={{ ...(narrow ? {} : { width, maxWidth: 'calc(100vw - 32px)' }), transform: dy ? `translateY(${dy}px)` : undefined }}>
        {closeAbove && narrow && <IBtn className="sheet-x-above" icon="close" label="Close" onClick={onClose} />}
        <div className="sheet-handle" {...drag}><i /></div>
        <div className="dialog-title">
          {onBack && <IBtn icon="back" label="Back" onClick={onBack} />}
          <h2 className="t-hs grow" id={titleId} ref={head} tabIndex={-1}>{title}</h2>
          {(close || (closeAbove && !narrow)) && <IBtn className="sheet-x" icon="close" label="Close" onClick={onClose} />}
          <div className="dialog-slot" ref={setSlot} />
        </div>
        <div key={view} ref={body} className={cx('col gap-12 dialog-body', step)} style={firstHeight && view !== undefined ? { minHeight: firstHeight } : undefined}
          onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 0)}
          onClickCapture={(e) => { if (!onBack) opener.current = (e.target as HTMLElement).closest<HTMLElement>(FOCUSABLE)?.innerText.trim() ?? null }}>
          <InSheet.Provider value={true}><SheetHeadSlot.Provider value={slot}>{children}</SheetHeadSlot.Provider></InSheet.Provider>
        </div>
        {actions && <div className="dialog-actions"><span className="spacer" />{actions}</div>}
      </div>
    </div>,
    document.body,
  )
}
const DRAG_CLOSE = 90

/**
 * Asks before a destructive or irreversible action, naming what's lost: a centred dialog on every
 * width. [alt] offers the safe alternative ("Turn off instead").
 */
export function Confirm({ title, body, confirm, danger, alt, onConfirm, onClose }: {
  title: ReactNode; body: ReactNode; confirm: string; danger?: boolean; alt?: { label: string; run: () => void }
  onConfirm: () => void; onClose: () => void
}) {
  useEsc(onClose)
  useBackCloses(onClose)
  const titleId = useId()
  const bodyId = useId()
  const box = useRef<HTMLDivElement>(null)
  const head = useRef<HTMLHeadingElement>(null)
  useModalFocus(box, head)
  return createPortal(
    <div className="scrim confirm-scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} className="confirm" role="alertdialog" aria-modal aria-labelledby={titleId} aria-describedby={bodyId}>
        <h2 id={titleId} ref={head} tabIndex={-1}>{title}</h2>
        <p id={bodyId}>{body}</p>
        <div className={cx('confirm-actions', alt && 'stacked')}>
          {alt && <Btn kind="text" onClick={() => { onClose(); alt.run() }}>{alt.label}</Btn>}
          <Btn kind="text" onClick={onClose}>Cancel</Btn>
          <Btn kind="text" className={cx(danger && 'danger')} onClick={() => { onClose(); onConfirm() }}>{confirm}</Btn>
        </div>
      </div>
    </div>,
    document.body,
  )
}

export interface Snack { id: number; msg: string; action?: { label: string; run: () => void } }
/**
 * The one live region for snackbars, always mounted (outside the page, so it stays usable over a
 * sheet). Undo or any action dismisses it.
 */
export function SnackbarHost({ snack, onDismiss }: { snack: Snack | null; onDismiss: () => void }) {
  return createPortal(
    <div className="snack-region" role="status" aria-live="polite">
      {snack && (
        <div key={snack.id} className="snackbar">
          <span className="msg">{snack.msg}</span>
          {snack.action && <Btn kind="text" onClick={() => { onDismiss(); snack.action!.run() }}>{snack.action.label}</Btn>}
        </div>
      )}
    </div>,
    document.body,
  )
}

export function Empty({ icon, title, body, action }: { icon: IconName; title: string; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <Icon name={icon} />
      <div className="t-tm" style={{ color: 'var(--on-surface)' }}>{title}</div>
      {body && <div className="t-bm" style={{ maxWidth: 440 }}>{body}</div>}
      {action}
    </div>
  )
}

/** Global tooltip: anything with data-tip gets an M3 plain tooltip on mouse hover (never on touch) or keyboard focus. */
export function TooltipLayer() {
  const [tip, setTip] = useState<{ text: string; r: DOMRect; side: boolean } | null>(null)
  useEffect(() => {
    let t: number | undefined
    // Once one tooltip has shown, the next is immediate: you're reading along a toolbar, not waiting at each button.
    let warm = 0
    const show = (el: HTMLElement | null, wait: number) => {
      window.clearTimeout(t)
      // A sidebar item says its name only while the sidebar is folded to icons.
      const side = el?.dataset.tipRail !== undefined
      const text = el?.dataset.tip ?? (side && el!.offsetWidth < 72 ? el!.dataset.tipRail : undefined)
      if (!el || !text) { setTip((was) => { if (was) warm = Date.now(); return null }); return }
      t = window.setTimeout(() => setTip({ text, r: el.getBoundingClientRect(), side }), Date.now() - warm < 400 ? 60 : wait)
    }
    const at = (x: EventTarget | null) => (x as HTMLElement | null)?.closest?.('[data-tip], [data-tip-rail]') as HTMLElement | null
    const over = (e: PointerEvent) => show(e.pointerType === 'touch' ? null : at(e.target), 350)
    // The keyboard gets the same words: a control reached with Tab says its name and its key.
    // By keyboard too, on a computer. A phone moves focus itself, with nobody pointing.
    const focus = (e: FocusEvent) => { if (!matchMedia(PHONE_QUERY).matches && (e.target as HTMLElement).matches?.(':focus-visible')) show(at(e.target), 600) }
    const out = () => { window.clearTimeout(t); setTip(null) }
    document.addEventListener('pointerover', over)
    document.addEventListener('focusin', focus)
    document.addEventListener('pointerdown', out)
    document.addEventListener('keydown', out)
    window.addEventListener('scroll', out, true)
    return () => {
      window.clearTimeout(t)
      document.removeEventListener('pointerover', over); document.removeEventListener('focusin', focus)
      document.removeEventListener('pointerdown', out); document.removeEventListener('keydown', out); window.removeEventListener('scroll', out, true)
    }
  }, [])
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ left: 0, top: 0 })
  useLayoutEffect(() => {
    if (!tip || !ref.current) return
    const { offsetWidth: w, offsetHeight: h } = ref.current
    const { r } = tip
    if (tip.side) { setPos({ left: r.right + 6, top: r.top + (r.height - h) / 2 }); return }
    const below = r.bottom + 6
    setPos({ left: Math.max(8, Math.min(r.left + r.width / 2 - w / 2, window.innerWidth - w - 8)), top: below + h > window.innerHeight - 4 ? r.top - h - 6 : below })
  }, [tip])
  if (!tip) return null
  // "New profile (N)": the key in its own cap.
  const m = /^(.*) \(([^)]{1,8})\)$/.exec(tip.text)
  return createPortal(<div ref={ref} className="tooltip" role="tooltip" style={pos}>{m ? <>{m[1]}<kbd>{m[2]}</kbd></> : tip.text}</div>, document.body)
}

/** 0–5 stars. */
export function Stars({ n, size = 18, label = true }: { n: number | null; size?: number; label?: boolean }) {
  if (n == null) return <span className="t-bs c-faint">No data</span>
  return (
    <span className="stars" aria-label={label ? `${n} of 5 stars` : undefined} title={`${n} of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => <Icon key={i} name={i <= n ? 'star' : 'starO'} size={size} className={i <= n ? 'on' : ''} />)}
    </span>
  )
}
