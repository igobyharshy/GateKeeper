// The bottom sheets of the phone Partners list: make a link to share your days, make one to ask
// to see someone's, type a code, and look at a link that nobody has opened yet.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Scope } from '../../lens'
import { LEVELS, shareApi } from '../../share'
import { FormRow } from '../../blocking/DeskForm'
import { Icon } from '../../ui/Icon'
import { Btn, Dialog, Field, cx, useNarrow } from '../../ui/kit'
import { CopyNote, LevelPicker, LinkBox, SendButtons, useLinkActions, type LinkState } from './controls'
import { A } from './copy'
import { refreshShares, useScopeSaver } from './data'
import { CODE_LENGTH, daysLeft, friendlyError, levelKey, parseCode, peekFailure, when, type PeekResult, type Waiting } from './model'
import type { SendResult } from './send'

const noop = () => undefined

/** What holds a sheet's content: a bottom sheet on a phone (the default), the side pane on a computer (PartnersDesktop). */
export type Frame = (p: { title: string; onClose: () => void; actions?: ReactNode; children: ReactNode; full?: boolean; close?: boolean; className?: string }) => ReactNode
const SheetFrame: Frame = (p) => <Dialog {...p} />

/** One part of a sheet: a small heading over it on a phone (none when it's [plain]), a form row in the pane on a computer. */
function Part({ label, plain, children }: { label: string; plain?: boolean; children: ReactNode }) {
  if (!useNarrow()) return <FormRow label={label}>{children}</FormRow>
  return <>{!plain && <h3 className="pp-sub-head">{label}</h3>}{children}</>
}

/** What was made and whether anyone has the link yet. Closing a link nobody got removes it. */
function useDraftLink(kind: 'give' | 'ask') {
  const [state, setState] = useState<LinkState>({ status: 'making' })
  const id = useRef<string | null>(null)
  const inFlight = useRef(false)
  const closed = useRef(false)
  const sent = useRef(false)

  const make = useCallback(async () => {
    // One request at a time: a second mount or a double tap never makes a second link.
    if (inFlight.current) return
    inFlight.current = true
    setState({ status: 'making' })
    try {
      const made = await shareApi.invite(kind, kind === 'give' ? LEVELS.categories : undefined)
      if (closed.current && !sent.current) { void shareApi.end(made.id).catch(noop); return }
      id.current = made.id
      setState({ status: 'ready', code: made.code })
    } catch (e) {
      setState({ status: 'error', message: friendlyError(e, A.errors.makeLink) })
    } finally {
      inFlight.current = false
    }
  }, [kind])
  useEffect(() => { void make() }, [make])

  /** The link is out in the world: keep it, and show it under "Not opened yet". */
  const markSent = () => { sent.current = true; void refreshShares() }
  /** Closed: remove the link unless it was sent (best effort; if it fails the link waits under "Not opened yet" and can be cancelled there). Safe to call twice. */
  const discard = useCallback(() => {
    closed.current = true
    const link = id.current
    id.current = null
    if (link && !sent.current) void shareApi.end(link).catch(noop)
  }, [])
  // The sheet can go without being closed (the window was widened, the page changed): the link goes with it.
  useEffect(() => {
    closed.current = false
    return discard
  }, [discard])
  return { state, id, make, markSent, discard }
}

/** What to do with the result of Copy or Send link on a link that is being made here. */
const keepSent = (draft: { markSent: () => void }, onShared: () => void) => (result: SendResult) => {
  if (result === 'copied' || result === 'shared') draft.markSent()
  if (result === 'shared') onShared()
}

/** Share my days: the link is made as the sheet opens, and what they see saves as you tap. */
export function ShareSheet({ onClose, frame: F = SheetFrame }: { onClose: () => void; frame?: Frame }) {
  const draft = useDraftLink('give')
  const { status } = draft.state
  const code = draft.state.status === 'ready' ? draft.state.code : null
  const [scope, setScope] = useScopeSaver(LEVELS.categories, async (s: Scope) => { if (draft.id.current) await shareApi.setScope(draft.id.current, s) })
  const actions = useLinkActions(A.link.shareMessage, code)
  const dismiss = () => { draft.discard(); onClose() }
  return (
    // Opens at its full height, so picking parts never makes it jump.
    <F title={A.link.shareTitle} full close className="pp-sheet" onClose={dismiss}
      actions={<SendButtons actions={actions} disabled={status !== 'ready'} onResult={keepSent(draft, onClose)} />}>
      <Part label={A.link.link} plain><LinkBox state={draft.state} onRetry={() => void draft.make()} copyFailed={actions.copyFailed} /></Part>
      {status !== 'error' && (
        <Part label={A.link.whatTheySee}>
          <div className={cx(status === 'making' && 'pp-off')} inert={status === 'making'}>
            <LevelPicker value={scope} onChange={setScope} label={A.link.whatTheySee} />
          </div>
          <p className="t-bm pp-note pp-disclosure">{A.disclosure.mine(scope)}</p>
        </Part>
      )}
    </F>
  )
}

/** Ask to see their days: they choose what you see when they open the link. */
export function AskSheet({ onClose, frame: F = SheetFrame }: { onClose: () => void; frame?: Frame }) {
  const draft = useDraftLink('ask')
  const actions = useLinkActions(A.link.askMessage, draft.state.status === 'ready' ? draft.state.code : null)
  const dismiss = () => { draft.discard(); onClose() }
  return (
    <F title={A.link.askTitle} close className="pp-sheet" onClose={dismiss}
      actions={<SendButtons actions={actions} disabled={draft.state.status !== 'ready'} onResult={keepSent(draft, onClose)} />}>
      <p className="t-bm pp-note">{A.link.askIncludes}</p>
      <Part label={A.link.link} plain><LinkBox state={draft.state} onRetry={() => void draft.make()} copyFailed={actions.copyFailed} /></Part>
    </F>
  )
}

type CodeState = 'idle' | 'checking' | 'wrong' | 'own' | 'network'

/** A code or a pasted link: checked as soon as it is complete, no Continue. */
export function CodeSheet({ own, onFound, onClose, frame: F = SheetFrame }: { own: Waiting[]; onFound: (code: string, info: PeekResult) => void; onClose: () => void; frame?: Frame }) {
  const narrow = useNarrow()
  const [typed, setTyped] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<CodeState>('idle')
  const wrap = useRef<HTMLDivElement>(null)
  const code = parseCode(typed)
  const mine = own.find((w) => w.code === code)
  const found = useRef(onFound)
  found.current = onFound
  // The keyboard opens at once: after the sheet has moved focus to its title.
  useEffect(() => { const t = window.setTimeout(() => wrap.current?.querySelector('input')?.focus(), 60); return () => window.clearTimeout(t) }, [])
  useEffect(() => {
    if (code.length < CODE_LENGTH) { setState('idle'); return }
    let current = true
    setState('checking')
    shareApi.peek(code).then(
      (info) => { if (!current) return; if (info.mine) setState('own'); else found.current(code, info) },
      (e) => { if (current) setState(peekFailure(e) === 'dead' ? 'wrong' : 'network') },
    )
    return () => { current = false }
  }, [code, attempt])
  // The code is known from what was typed, even if the list doesn't have the link (it can be older than the list shows).
  const actions = useLinkActions(mine?.dir === 'ask' ? A.link.askMessage : A.link.shareMessage, code)
  const message = { idle: A.code.hint, checking: A.code.checking, wrong: A.code.wrong, own: A.code.own, network: A.errors.checkCode }[state]
  return (
    <F title={A.code.title} close className="pp-sheet" onClose={onClose}>
      <Part label={A.code.field} plain>
      <div className="col gap-8 pp-code-entry" ref={wrap}>
        <Field label={narrow ? A.code.field : undefined} aria-label={A.code.field} value={typed} onChange={setTyped} mono error={state === 'wrong'} />
        <span className={cx('t-bs pp-field-help', state === 'wrong' ? 'c-error' : 'c-muted')} aria-live="polite">{message}</span>
        {/* The room for what a result adds (Try again, or Copy and Send link) is there from the start: nothing moves. */}
        <div className="pp-code-result">
          {state === 'network' && <Btn kind="tonal" icon="refresh" onClick={() => setAttempt((n) => n + 1)}>{A.load.retry}</Btn>}
          {state === 'own' && <SendButtons actions={actions} />}
        </div>
        <CopyNote failed={state === 'own' && actions.copyFailed} />
      </div>
      </Part>
    </F>
  )
}

/** A link of mine nobody has opened: copy or send it again, or cancel it. */
export function WaitingSheet({ w, onClose, onCancel, frame: F = SheetFrame }: { w: Waiting; onClose: () => void; onCancel: (w: Waiting) => void; frame?: Frame }) {
  const narrow = useNarrow()
  const actions = useLinkActions(w.dir === 'share' ? A.link.shareMessage : A.link.askMessage, w.code)
  const line = A.waiting.line(when(w.at), daysLeft(w.at)) + (w.scope ? ` · ${A.waiting.shares(levelKey(w.scope)).toLowerCase()}` : '')
  return (
    <F title={w.dir === 'share' ? A.waiting.share : A.waiting.ask} close className="pp-sheet" onClose={onClose}
      actions={<><SendButtons actions={actions} onResult={(r) => r === 'shared' && onClose()} />{!narrow && <Btn kind="outlined" className="danger" onClick={() => onCancel(w)}>{A.waiting.cancel}</Btn>}</>}>
      <p className="t-bm c-muted pp-note">{line}</p>
      <Part label={A.link.link} plain><LinkBox state={{ status: 'ready', code: w.code }} onRetry={noop} copyFailed={actions.copyFailed} /></Part>
      {narrow && <div className="pp-list"><div className="pp-row one danger"><button type="button" className="pp-row-main" onClick={() => onCancel(w)}>
        <span className="pp-row-lead"><Icon name="close" /></span><span className="pp-row-title">{A.waiting.cancel}</span></button></div></div>}
    </F>
  )
}
