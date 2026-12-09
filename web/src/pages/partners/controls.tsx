// Parts of the phone Partners pages that more than one screen uses.
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { Scope } from '../../lens'
import { LEVELS, inviteLink, type Level } from '../../share'
import { Icon, type IconName } from '../../ui/Icon'
import { haptic } from '../../ui/haptic'
import { Btn, Switch, cx, useBackCloses, useEsc } from '../../ui/kit'
import { A, type LevelCopy } from './copy'
import { initial, levelKey } from './model'

export function Avatar({ name, big, wait }: { name?: string; big?: boolean; wait?: boolean }) {
  return <span className={cx('pp-av', big && 'big', wait && 'wait')} aria-hidden>{wait || !name ? <Icon name="link" /> : initial(name)}</span>
}

const PART_ORDER: (keyof Scope)[] = ['apps', 'titles', 'addresses', 'categories', 'timeline', 'devices']
const NEEDS_APPS: (keyof Scope)[] = ['titles', 'addresses']

/** "Category names, timeline, device names": the parts that are on (first three, then +n). */
function partsLine(v: Scope, copy: LevelCopy): string {
  const on = PART_ORDER.filter((k) => v[k] && (!NEEDS_APPS.includes(k) || v.apps)).map((k, i) => (i ? copy.parts[k].toLowerCase() : copy.parts[k]))
  if (!on.length) return copy.nothing
  return on.slice(0, 3).join(', ') + (on.length > 3 ? ` +${on.length - 3}` : '')
}

/** Three radio rows that say what's in them; "Pick each part" opens the switches in place. Saves as you tap (the caller saves). */
export function LevelPicker({ value, onChange, label }: { value: Scope; onChange: (s: Scope) => void; label: string }) {
  const copy = A.levels
  const level = levelKey(value)
  const [parts, setParts] = useState(level === 'custom')
  const pickLevel = (l: Level) => { haptic('tick'); onChange(LEVELS[l]) }
  const setPart = (k: keyof Scope, on: boolean) => {
    haptic('tick')
    const next = { ...value, [k]: on }
    if (k === 'apps' && !on) { next.titles = false; next.addresses = false }
    onChange(next)
  }
  return (
    <div className="col gap-8">
      <div className="pp-levels" role="radiogroup" aria-label={label}>
        {(Object.keys(copy.levels) as Level[]).map((l) => (
          <button key={l} type="button" role="radio" aria-checked={level === l} className="pp-level" onClick={() => pickLevel(l)}>
            <span className="radio" aria-hidden />
            <span className="pp-row-text"><span className="pp-row-title">{copy.levels[l][0]}</span><span className="pp-row-sub">{copy.levels[l][1]}</span></span>
          </button>
        ))}
        {level === 'custom' && (
          <button type="button" role="radio" aria-checked className="pp-level" onClick={() => setParts(true)}>
            <span className="radio" aria-hidden />
            <span className="pp-row-text"><span className="pp-row-title">{copy.custom[0]}</span><span className="pp-row-sub pp-clamp1">{partsLine(value, copy)}</span></span>
          </button>
        )}
      </div>
      <button type="button" className="pp-level pp-disclose" aria-expanded={parts} onClick={() => setParts(!parts)}>
        <span className="pp-row-text"><span className="pp-row-title">{copy.pickParts}</span></span>
        <Icon name={parts ? 'chevUp' : 'chevDown'} className="c-muted" />
      </button>
      {parts && (
        <div className="pp-parts pp-enter">
          {PART_ORDER.map((k) => {
            const off = NEEDS_APPS.includes(k) && !value.apps
            return (
              <label key={k} className={cx('pp-part', NEEDS_APPS.includes(k) && 'sub', off && 'off')}>
                <span className="t-bl">{copy.parts[k]}</span>
                <Switch on={value[k] && !off} disabled={off} label={copy.parts[k]} onChange={(on) => setPart(k, on)} />
              </label>
            )
          })}
        </div>
      )}
    </div>
  )
}

/** What a link box shows: being made, ready, or not made. */
export type LinkState = { status: 'making' } | { status: 'error'; message: string } | { status: 'ready'; code: string }

/** The link to send: the code big enough to read out. The same size whatever it shows, so nothing moves when it arrives. */
export function LinkBox({ state, onRetry }: { state: LinkState; onRetry: () => void }) {
  if (state.status === 'making') return <div className="pp-link skeleton" aria-busy aria-label={A.link.code} />
  if (state.status === 'error') {
    return (
      <div className="pp-link" role="alert">
        <span className="pp-row-title">{A.errors.makeLinkTitle}</span>
        <span className="t-bm c-muted">{state.message}</span>
        <Btn kind="tonal" icon="refresh" onClick={onRetry}>{A.load.retry}</Btn>
      </div>
    )
  }
  return (
    <div className="pp-link">
      <span className="t-ls c-muted">{A.link.code}</span>
      <span className="pp-code" aria-hidden>{state.code}</span><span className="pp-sr">{state.code.split('').join(' ')}</span>
      <span className="t-bm">{inviteLink(state.code).replace(/^https?:\/\//, '')}</span>
      <span className="t-bs c-muted">{A.link.expires}</span>
    </div>
  )
}

/**
 * A menu that opens where you tapped: above [at] (or below it when there's no room above). Closes
 * on a tap outside, Escape or the phone's Back; arrow keys move; focus goes in and comes back.
 */
export function PopMenu({ at, label, onClose, children }: { at: DOMRect; label: string; onClose: () => void; children: ReactNode }) {
  useEsc(onClose)
  useBackCloses(onClose)
  const box = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null)
  useLayoutEffect(() => {
    const h = box.current?.offsetHeight ?? 0
    const above = at.top - h - 4
    setPos({ top: above >= 8 ? above : at.bottom + 4, right: Math.max(8, window.innerWidth - at.right) })
  }, [at])
  // Focus moves in once the menu is placed, and goes back where it was on close.
  useEffect(() => {
    if (!pos) return
    const back = document.activeElement as HTMLElement | null
    box.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
    return () => back?.focus?.()
  }, [pos === null]) // eslint-disable-line react-hooks/exhaustive-deps
  const keys = (e: KeyboardEvent) => {
    const items = [...(box.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])]
    const i = items.indexOf(document.activeElement as HTMLElement)
    const go = (n: number) => { e.preventDefault(); items[(n + items.length) % items.length]?.focus() }
    if (e.key === 'ArrowDown') go(i + 1)
    else if (e.key === 'ArrowUp') go(i - 1)
    else if (e.key === 'Home') go(0)
    else if (e.key === 'End') go(items.length - 1)
    else if (e.key === 'Tab') { e.preventDefault(); onClose() }
  }
  return createPortal(
    <div className="pp-menu-scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} onKeyDown={keys} className="menu pp-menu" role="menu" aria-label={label} style={pos ? { top: pos.top, right: pos.right } : { visibility: 'hidden' }}>
        {children}
      </div>
    </div>,
    document.body,
  )
}

/** A centred message with an icon: the first thing on an empty page, or a link that doesn't work. */
export function Hello({ icon, title, line, children }: { icon: IconName; title?: string; line: string; children?: ReactNode }) {
  return (
    <div className="pp-hello pp-enter">
      <span className="pp-hello-icon" aria-hidden><Icon name={icon} /></span>
      {title && <h2 className="pp-hello-title">{title}</h2>}
      <p className="t-bm c-muted">{line}</p>
      {children}
    </div>
  )
}

/** The page couldn't load. Try again shows the skeleton while it runs ([retrying]). */
export function LoadError({ onRetry, disabled }: { onRetry: () => void; disabled?: boolean }) {
  return (
    <section className="pp-card pp-error" role="alert">
      <div className="pp-card-head"><Icon name="cloudOff" /><span className="pp-row-text"><span className="pp-row-title">{A.load.failed}</span><span className="pp-row-sub">{A.load.failedLine}</span></span></div>
      <div className="pp-card-actions"><Btn kind="tonal" icon="refresh" disabled={disabled} onClick={onRetry}>{A.load.retry}</Btn></div>
    </section>
  )
}

/** Rows that stand in for the list while it loads: the height of a person's row, so nothing moves. */
export function SkeletonRows({ n = 3 }: { n?: number }) {
  return <div className="pp-list" aria-busy>{Array.from({ length: n }, (_, i) => <div key={i} className="skeleton pp-skel" />)}</div>
}
