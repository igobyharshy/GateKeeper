// Parts of the Partners pages that more than one screen uses.
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { Scope } from '../../lens'
import { LEVELS, inviteLink, type Level } from '../../share'
import { RadioRow, RadioRows, TickRow } from '../../blocking/DeskForm'
import { Icon, type IconName } from '../../ui/Icon'
import { haptic } from '../../ui/haptic'
import { Btn, Switch, cx, useBackCloses, useEsc, useNarrow } from '../../ui/kit'
import { A, type LevelCopy } from './copy'
import { initial, levelKey } from './model'
import { canShare, copyLink, sendLink, type SendResult } from './send'

export function Avatar({ name, big, wait }: { name?: string; big?: boolean; wait?: boolean }) {
  return <span className={cx('pp-av', big && 'big', wait && 'wait')} aria-hidden>{wait || !name ? <Icon name="link" /> : initial(name)}</span>
}

const PART_ORDER: (keyof Scope)[] = ['apps', 'titles', 'addresses', 'categories', 'timeline', 'devices']
const NEEDS_APPS: (keyof Scope)[] = ['titles', 'addresses']

/** "Category names, timeline, device names": the parts that are on (first three, then +n). */
function partsLine(v: Scope, copy: LevelCopy): string {
  const on = PART_ORDER.filter((k) => v[k] && (!NEEDS_APPS.includes(k) || v.apps)).map((k, i) => (i ? copy.parts[k].toLowerCase() : copy.parts[k]))
  if (!on.length) return copy.levels.score[0]
  return on.slice(0, 3).join(', ') + (on.length > 3 ? ` +${on.length - 3}` : '')
}

interface LevelProps { value: Scope; onChange: (s: Scope) => void; label: string }
/** One part turned on or off. Titles and addresses belong to apps, so they go with it. */
const withPart = (value: Scope, k: keyof Scope, on: boolean): Scope => ({ ...value, [k]: on, ...(k === 'apps' && !on ? { titles: false, addresses: false } : {}) })

/** What someone sees: a level, or each part. Saves as you pick (the caller saves). */
export const LevelPicker = (p: LevelProps) => (useNarrow() ? <LevelPhone {...p} /> : <LevelDesk {...p} />)

/** On a computer the six parts are always in sight, so a level shows what's in it, and ticking one is "Some parts". */
function LevelDesk({ value, onChange, label }: LevelProps) {
  const copy = A.levels
  const level = levelKey(value)
  const parts = useRef<HTMLDivElement>(null)
  return (
    <div className="level-desk">
      <RadioRows label={label}>
        {(Object.keys(copy.levels) as Level[]).map((l) => <RadioRow key={l} on={level === l} title={copy.levels[l][0]} line={copy.levels[l][1]} onPick={() => onChange(LEVELS[l])} />)}
        <RadioRow on={level === 'custom'} title={copy.custom[0]} line={copy.pickBelow} onPick={() => parts.current?.querySelector<HTMLElement>('[role=checkbox]')?.focus()} />
      </RadioRows>
      <div className="ticks level-parts" role="group" aria-label={copy.pickParts} ref={parts}>
        {PART_ORDER.map((k) => {
          const off = NEEDS_APPS.includes(k) && !value.apps
          return <TickRow key={k} on={value[k] && !off} label={copy.parts[k]} disabled={off} why={off ? copy.needsApps : undefined} onChange={(on) => onChange(withPart(value, k, on))} />
        })}
      </div>
    </div>
  )
}

/** Three radio rows that say what's in them; "Pick each part" opens the switches in place. */
function LevelPhone({ value, onChange, label }: LevelProps) {
  const copy = A.levels
  const level = levelKey(value)
  const [parts, setParts] = useState(level === 'custom')
  const pickLevel = (l: Level) => { haptic('tick'); onChange(LEVELS[l]) }
  const levels = Object.keys(copy.levels) as Level[]
  // One tab stop for the group, arrows move and choose (the radio group pattern).
  const arrow = (e: KeyboardEvent<HTMLButtonElement>, from: number) => {
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]
    if (!step) return
    e.preventDefault()
    const radios = [...e.currentTarget.parentElement!.querySelectorAll<HTMLButtonElement>('[role="radio"]')]
    const to = (from + step + radios.length) % radios.length
    radios[to].focus()
    if (to < levels.length) pickLevel(levels[to])
  }
  const setPart = (k: keyof Scope, on: boolean) => {
    haptic('tick')
    onChange(withPart(value, k, on))
  }
  return (
    <div className="col gap-8">
      <div className="pp-levels" role="radiogroup" aria-label={label}>
        {levels.map((l, i) => (
          <button key={l} type="button" role="radio" aria-checked={level === l} tabIndex={level === l ? 0 : -1} className="pp-level" onClick={() => pickLevel(l)} onKeyDown={(e) => arrow(e, i)}>
            <span className="radio" aria-hidden />
            <span className="pp-row-text"><span className="pp-row-title">{copy.levels[l][0]}</span><span className="pp-row-sub">{copy.levels[l][1]}</span></span>
          </button>
        ))}
        {level === 'custom' && (
          <button type="button" role="radio" aria-checked tabIndex={0} className="pp-level" onClick={() => setParts(true)} onKeyDown={(e) => arrow(e, levels.length)}>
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

/** What a partner asks for, with an icon that tells the open-ended ask from a timed one. */
export function AskLine({ ask }: { ask: { action: 'unlock' | 'off'; minutes: number | null } }) {
  const open = ask.action === 'off'
  return <span className="pp-row-sub pp-ask-line"><Icon name={open ? 'lockOpen' : 'timer'} /><span>{open ? A.ask.off : A.ask.unlock(ask.minutes)}</span></span>
}

/** What a link box shows: being made, ready, or not made. */
export type LinkState = { status: 'making' } | { status: 'error'; message: string } | { status: 'ready'; code: string }

/** The link to send: the code big enough to read out. The same size whatever it shows, so nothing moves when it arrives. [copyFailed] swaps the caption for the error, in the same place. */
export function LinkBox({ state, onRetry, copyFailed }: { state: LinkState; onRetry: () => void; copyFailed?: boolean }) {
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
      {copyFailed ? <span className="t-bs c-error" role="alert">{A.errors.copy}</span> : <span className="t-bs c-muted">{A.link.expires}</span>}
    </div>
  )
}

/**
 * A menu that opens where you tapped: above [at] (or below it when there's no room above). Closes
 * on a tap outside, Escape or the phone's Back; arrow keys move; focus goes in and comes back to [returnFocusTo].
 */
export function PopMenu({ at, label, onClose, returnFocusTo, children }: { at: DOMRect; label: string; onClose: () => void; returnFocusTo: () => HTMLElement | null; children: ReactNode }) {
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
    box.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
    // However it closed (a tap outside, Escape, Back, a choice), focus goes back to what opened it.
    return () => returnFocusTo()?.focus?.()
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
    <div className="pp-menu-scrim" onMouseDown={(e) => { if (e.target !== e.currentTarget) return; e.preventDefault(); onClose() }}>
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

/** Rows that stand in for the list while it loads: a person's row (avatar, two lines), the same height, so nothing moves. */
export function SkeletonRows({ n = 3 }: { n?: number }) {
  return (
    <div className="pp-list" aria-busy>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="pp-row two">
          <span className="skeleton pp-av" />
          <span className="pp-row-text pp-skel-text"><span className="skeleton pp-skel-bar" /><span className="skeleton pp-skel-bar short" /></span>
        </div>
      ))}
    </div>
  )
}

// Copy and Send link ---------------------------------------------------------------------------------

const COPIED_MS = 2000
const COPY_FAILED_MS = 4000

/** A flag that turns on for [ms] and then off again; turning it on again restarts the time. */
function useFlash(ms: number): [boolean, () => void] {
  const [on, setOn] = useState(false)
  const timer = useRef<number>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  return [on, () => { setOn(true); window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setOn(false), ms) }]
}

export interface LinkActions {
  /** A share sheet can open here. Decided once, when the sheet or page opens. */
  shareable: boolean
  /** The link was just copied (button says Copied for a moment). */
  copied: boolean
  /** Copying just failed (the caption says so for a moment). */
  copyFailed: boolean
  copy: () => Promise<SendResult>
  send: () => Promise<SendResult>
}

/**
 * Copy and Send link for a link of mine. Copy copies the link alone and shows Copied on the button;
 * a share that falls back to copying does the same. Nothing here uses a snackbar: it would cover the code.
 */
export function useLinkActions(message: string, code: string | null): LinkActions {
  const [shareable] = useState(canShare)
  const [copied, flashCopied] = useFlash(COPIED_MS)
  const [copyFailed, flashFailed] = useFlash(COPY_FAILED_MS)
  const settle = (result: SendResult): SendResult => {
    if (result === 'copied') flashCopied()
    if (result === 'failed') flashFailed()
    return result
  }
  return {
    shareable, copied, copyFailed,
    copy: async () => (code ? settle((await copyLink(inviteLink(code))) ? 'copied' : 'failed') : 'failed'),
    send: async () => (code ? settle(await sendLink(message, inviteLink(code))) : 'failed'),
  }
}

/**
 * Where a link can be shared: Copy and Send link, or, where nothing can share, one Copy link. Never a
 * button that promises more than it does. [onResult] hears what happened (copied, shared, cancelled, failed).
 */
export function SendButtons({ actions, disabled, onResult }: { actions: LinkActions; disabled?: boolean; onResult?: (r: SendResult) => void }) {
  const done = (p: Promise<SendResult>) => void p.then((r) => onResult?.(r))
  const label = actions.shareable ? A.link.copy : A.link.copyOnly
  return (
    <div className="pp-send">
      <Btn kind={actions.shareable ? 'tonal' : 'filled'} icon={actions.copied ? 'check' : 'copy'} disabled={disabled} onClick={() => done(actions.copy())}>
        {/* Both labels take the room, so the button keeps its width when it says Copied. */}
        <span className="pp-swap"><span className={cx(actions.copied && 'off')}>{label}</span><span className={cx(!actions.copied && 'off')}>{A.link.copiedShort}</span></span>
      </Btn>
      {actions.shareable && <Btn icon="share" disabled={disabled} onClick={() => done(actions.send())}>{A.link.send}</Btn>}
      <span className="pp-sr" role="status">{actions.copied ? A.link.copied : ''}</span>
    </div>
  )
}

/** The error under a link when it couldn't be copied; the line is always there, so nothing moves. */
export function CopyNote({ failed }: { failed: boolean }) {
  return <span className="t-bs c-error pp-copy-note" role="alert">{failed ? A.errors.copy : ''}</span>
}

/** The person page while it loads: the same parts, in the same places, as the loaded page. */
export function PersonSkeleton() {
  return (
    <div className="pp-page col" aria-busy>
      <div className="pp-person-head">
        <span className="skeleton pp-av big" />
        <span className="pp-row-text pp-skel-text"><span className="skeleton pp-skel-bar" /><span className="skeleton pp-skel-bar short" /></span>
      </div>
      <div className="skeleton pp-skel-day" />
      <div className="pp-list">{[0, 1, 2].map((i) => <div key={i} className="skeleton pp-skel" />)}</div>
    </div>
  )
}

/** The incoming link while it loads: the title, a line and the choices, where they will be. */
export function JoinSkeleton() {
  return (
    <>
      <div className="pp-person-head">
        <span className="skeleton pp-av big" />
        <span className="pp-row-text pp-skel-text"><span className="skeleton pp-skel-bar" /><span className="skeleton pp-skel-bar short" /></span>
      </div>
      <div className="skeleton pp-skel-line" />
      <div className="pp-list">{[0, 1, 2].map((i) => <div key={i} className="skeleton pp-skel" />)}</div>
    </>
  )
}
