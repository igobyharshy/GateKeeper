// Small component kit in Ontrack's design language (see styles/base.css).
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Icon, type IconName } from './Icon'

export const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ')

type BtnKind = 'filled' | 'tonal' | 'outlined' | 'text' | 'error' | 'error-text'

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

export function Chip({ children, icon, sel, onClick, title }: { children: ReactNode; icon?: IconName; sel?: boolean; onClick?: () => void; title?: string }) {
  return (
    <button type="button" title={title} className={cx('chip state', sel && 'sel', icon && 'has-lead')} onClick={onClick} aria-pressed={sel}>
      {sel ? <Icon name="check" /> : icon && <Icon name={icon} />}
      {children}
    </button>
  )
}

export function Tag({ children, icon, kind, style, title }: { children: ReactNode; icon?: IconName; kind?: 'warn' | 'err' | 'ok' | 'pc' | 'ter'; style?: CSSProperties; title?: string }) {
  return (
    <span className={cx('tag', kind, icon && 'has-lead')} style={style} title={title}>
      {icon && <Icon name={icon} />}
      {children}
    </span>
  )
}

export function Switch({ on, onChange, label, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled}
      className={cx('switch', on && 'on')} onClick={(e) => { e.stopPropagation(); onChange(!on) }} style={disabled ? { opacity: 0.38 } : undefined}>
      <span className="thumb">{on && <Icon name="check" />}</span>
    </button>
  )
}

export function Seg<T extends string>({ items, value, onChange }: { items: { value: T; label?: string; icon?: IconName }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="seg" role="radiogroup">
      {items.map((it) => (
        <button key={it.value} type="button" role="radio" aria-checked={value === it.value} className={cx('state', value === it.value && 'on')} onClick={() => onChange(it.value)}>
          {value === it.value ? <Icon name="check" /> : it.icon && <Icon name={it.icon} />}
          {it.label}
        </button>
      ))}
    </div>
  )
}

export function Tabs<T extends string>({ items, value, onChange }: { items: { value: T; label: ReactNode }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="tabs" role="tablist">
      {items.map((it) => (
        <button key={it.value} type="button" role="tab" aria-selected={value === it.value} className={cx('tab state', value === it.value && 'on')} onClick={() => onChange(it.value)}>
          {it.label}
        </button>
      ))}
    </div>
  )
}

export function Field({ label, value, onChange, placeholder, type = 'text', sm, error, autoFocus, onKeyDown, onBlur, style, disabled, inputMode, mono }: {
  label?: string; value: string; onChange: (v: string) => void; placeholder?: string; type?: string; sm?: boolean; error?: boolean
  autoFocus?: boolean; onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void; onBlur?: () => void; style?: CSSProperties
  disabled?: boolean; inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode']; mono?: boolean
}) {
  return (
    <div className={cx('field', sm && 'sm', error && 'err')} style={{ ...(disabled ? { opacity: 0.6 } : {}), ...style }}>
      {label && <label>{label}</label>}
      <input type={type} value={value} placeholder={placeholder} autoFocus={autoFocus} disabled={disabled} inputMode={inputMode}
        className={mono ? 'mono' : undefined} onChange={(e) => onChange(e.target.value)} onKeyDown={onKeyDown} onBlur={onBlur} />
    </div>
  )
}

export function Select<T extends string>({ value, onChange, options, disabled, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; disabled?: boolean; label?: string }) {
  return (
    <label className="select-btn outlined sel-native">
      {label && <span className="c-muted">{label}</span>}
      <select value={value} disabled={disabled} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <Icon name="chevDown" />
    </label>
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

export function Dialog({ title, onClose, children, actions, width = 520 }: { title: ReactNode; onClose: () => void; children: ReactNode; actions?: ReactNode; width?: number }) {
  useEsc(onClose)
  return createPortal(
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog" role="dialog" aria-modal style={{ width, maxWidth: 'calc(100vw - 32px)' }}>
        <div className="t-hs">{title}</div>
        <div className="col gap-12">{children}</div>
        {actions && <div className="dialog-actions"><span className="spacer" />{actions}</div>}
      </div>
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

/** Global tooltip: anything with data-tip gets an M3 plain tooltip on hover. */
export function TooltipLayer() {
  const [tip, setTip] = useState<{ text: string; x: number; y: number } | null>(null)
  useEffect(() => {
    let t: number | undefined
    const over = (e: PointerEvent) => {
      const el = (e.target as HTMLElement).closest?.('[data-tip]') as HTMLElement | null
      window.clearTimeout(t)
      if (!el) { setTip(null); return }
      t = window.setTimeout(() => {
        const r = el.getBoundingClientRect()
        setTip({ text: el.dataset.tip!, x: r.left + r.width / 2, y: r.bottom + 6 })
      }, 350)
    }
    const out = () => { window.clearTimeout(t); setTip(null) }
    document.addEventListener('pointerover', over)
    document.addEventListener('pointerdown', out)
    window.addEventListener('scroll', out, true)
    return () => { document.removeEventListener('pointerover', over); document.removeEventListener('pointerdown', out); window.removeEventListener('scroll', out, true) }
  }, [])
  const ref = useRef<HTMLDivElement>(null)
  const [left, setLeft] = useState(0)
  useLayoutEffect(() => {
    if (!tip || !ref.current) return
    const w = ref.current.offsetWidth
    setLeft(Math.max(8, Math.min(tip.x - w / 2, window.innerWidth - w - 8)))
  }, [tip])
  if (!tip) return null
  return createPortal(<div ref={ref} className="tooltip" style={{ left, top: Math.min(tip.y, window.innerHeight - 32) }}>{tip.text}</div>, document.body)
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

/** Thin progress ring. */
export function Ring({ pct, size = 56, stroke = 6, color = 'var(--primary)', track = 'var(--surface-high)', children }: {
  pct: number; size?: number; stroke?: number; color?: string; track?: string; children?: ReactNode
}) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  return (
    <div style={{ position: 'relative', width: size, height: size, display: 'grid', placeItems: 'center', flex: 'none' }}>
      <svg width={size} height={size} style={{ position: 'absolute', inset: 0, transform: 'rotate(-90deg)' }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - Math.max(0, Math.min(1, pct)))} style={{ transition: 'stroke-dashoffset 400ms var(--ease)' }} />
      </svg>
      {children}
    </div>
  )
}
