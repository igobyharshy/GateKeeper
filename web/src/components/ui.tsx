import { useEffect, type ReactNode } from 'react'
import type { CategoryKind } from '../../../shared/model'

export function Icon({ name, className = '', style }: { name: string; className?: string; style?: React.CSSProperties }) {
  return <span className={`icon ${className}`} style={style} aria-hidden>{name}</span>
}

export function Stars({ n, small }: { n: number; small?: boolean }) {
  return (
    <span className={`stars ${small ? 'sm' : ''}`} aria-label={`${n} of 3 stars`}>
      {[0, 1, 2].map((i) => <Icon key={i} name="star" className={i < n ? '' : 'off'} />)}
    </span>
  )
}

export function Switch({ checked, onChange, disabled }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className="switch" onClick={(e) => e.stopPropagation()}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="track" />
      <span className="thumb"><Icon name="check" /></span>
    </label>
  )
}

export function Item({
  icon, iconClass = 'c-high', headline, supporting, trail, onClick, selected, leading,
}: {
  icon?: string
  iconClass?: string
  headline: ReactNode
  supporting?: ReactNode
  trail?: ReactNode
  onClick?: () => void
  selected?: boolean
  leading?: ReactNode
}) {
  return (
    <div className={`item ${onClick ? 'clickable' : ''} ${selected ? 'selected' : ''}`} onClick={onClick} role={onClick ? 'button' : undefined}>
      {leading ?? (icon ? <span className={`circle ${iconClass}`}><Icon name={icon} /></span> : null)}
      <div className="text">
        <span className="headline">{headline}</span>
        {supporting ? <span className="supporting">{supporting}</span> : null}
      </div>
      {trail}
    </div>
  )
}

export function Dialog({ title, onClose, children, actions }: { title: string; onClose: () => void; children: ReactNode; actions?: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])
  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog" role="dialog" aria-label={title}>
        <h2>{title}</h2>
        {children}
        {actions ? <div className="actions">{actions}</div> : null}
      </div>
    </div>
  )
}

export const KIND_LABEL: Record<CategoryKind, string> = {
  productive: 'Productive',
  neutral: 'Pseudo productive',
  distracting: 'Brain rotting',
}

export const KIND_COLOR: Record<CategoryKind, string> = {
  productive: 'var(--productive)',
  neutral: 'var(--neutral)',
  distracting: 'var(--distracting)',
}

export function KindChip({ kind }: { kind: CategoryKind }) {
  return <span className={`status-chip kind-${kind}`}>{KIND_LABEL[kind]}</span>
}

const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

export function DayCircles({ days, onChange, disabled }: { days: boolean[]; onChange: (d: boolean[]) => void; disabled?: boolean }) {
  return (
    <div className="days">
      {DAY_LETTERS.map((l, i) => (
        <button
          key={i}
          type="button"
          disabled={disabled}
          className={`day ${days[i] ? 'on' : ''}`}
          onClick={() => {
            const next = days.map((d, j) => (j === i ? !d : d))
            if (next.some(Boolean)) onChange(next)
          }}
        >
          {l}
        </button>
      ))}
    </div>
  )
}

/** <input type=time> in minutes after midnight. */
export function TimeField({ label, minutes, onChange, disabled }: { label: string; minutes: number; onChange: (m: number) => void; disabled?: boolean }) {
  const v = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
  return (
    <div className="field">
      <label>{label}</label>
      <input
        className="input"
        type="time"
        value={v}
        disabled={disabled}
        onChange={(e) => {
          const [h, m] = e.target.value.split(':').map(Number)
          if (!Number.isNaN(h)) onChange(h * 60 + (m || 0))
        }}
      />
    </div>
  )
}

export function clock12(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24
  const m = minutes % 60
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

/** Expressive "cookie" shapes used with clip-path: url(#cookie9) / url(#cookie12). */
function cookiePath(lobes: number, depth: number): string {
  const pts: string[] = []
  const n = 360
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * Math.PI * 2
    const r = 0.5 - depth + depth * Math.cos(lobes * t)
    const x = 0.5 + r * Math.cos(t - Math.PI / 2)
    const y = 0.5 + r * Math.sin(t - Math.PI / 2)
    pts.push(`${x.toFixed(4)},${y.toFixed(4)}`)
  }
  return `M${pts.join('L')}Z`
}

export function ShapeDefs() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden>
      <defs>
        <clipPath id="cookie9" clipPathUnits="objectBoundingBox"><path d={cookiePath(9, 0.04)} /></clipPath>
        <clipPath id="cookie12" clipPathUnits="objectBoundingBox"><path d={cookiePath(12, 0.03)} /></clipPath>
      </defs>
    </svg>
  )
}

export function Cookie({ size, icon, bg, fg, lobes = 9, iconSize }: { size: number; icon: string; bg: string; fg: string; lobes?: 9 | 12; iconSize?: number }) {
  return (
    <div className="cookie" style={{ width: size, height: size, background: bg, color: fg, clipPath: `url(#cookie${lobes})` }}>
      <Icon name={icon} style={{ fontSize: iconSize ?? size * 0.36 }} />
    </div>
  )
}

export function Empty({ icon, title, body, children }: { icon: string; title: string; body: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <div className="blob"><Icon name={icon} /></div>
      <div className="headline-s">{title}</div>
      <div className="body-m muted">{body}</div>
      {children}
    </div>
  )
}

export function Snackbar({ message }: { message: string | null }) {
  return message ? <div className="snackbar body-m" role="status">{message}</div> : null
}
