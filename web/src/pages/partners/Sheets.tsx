// The bottom sheets of the phone Partners list: make a link to share your days, make one to ask
// to see someone's, type a code, and look at a link that nobody has opened yet.
import { useCallback, useEffect, useRef, useState } from 'react'
import { useStore } from '../../store'
import type { Scope } from '../../lens'
import { LEVELS, inviteLink, shareApi } from '../../share'
import { Icon } from '../../ui/Icon'
import { Btn, Dialog, Field, cx } from '../../ui/kit'
import { LevelPicker, LinkBox, type LinkState } from './controls'
import { A } from './copy'
import { refreshShares, useScopeSaver } from './data'
import { CODE_LENGTH, daysLeft, friendlyError, levelKey, parseCode, peekFailure, when, type PeekResult, type Waiting } from './model'
import { copyText, sendLink } from './send'

const noop = () => undefined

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
  /** Closed: remove the link unless it was sent (best effort; if it fails the link waits under "Not opened yet" and can be cancelled there). */
  const discard = () => {
    closed.current = true
    if (id.current && !sent.current) void shareApi.end(id.current).catch(noop)
  }
  return { state, id, make, markSent, discard }
}

/** Copy and Send link for a ready link. Resolves true when the link has gone somewhere (so the caller may keep it). */
function useLinkActions(message: string, code: string | null) {
  const { toast } = useStore()
  const copy = async (): Promise<boolean> => {
    if (!code) return false
    if (await copyText(inviteLink(code))) { toast(A.link.copied); return true }
    toast(A.errors.copy)
    return false
  }
  const send = async (): Promise<boolean> => {
    if (!code) return false
    const result = await sendLink(message, inviteLink(code))
    if (result === 'copied') toast(A.link.copied)
    if (result === 'failed') toast(A.errors.copy)
    return result === 'shared' || result === 'copied'
  }
  return { copy, send }
}

function SendButtons({ copy, send, disabled }: { copy: () => void; send: () => void; disabled: boolean }) {
  return (
    <div className="pp-send">
      <Btn kind="tonal" icon="copy" disabled={disabled} onClick={copy}>{A.link.copy}</Btn>
      <Btn icon="share" disabled={disabled} onClick={send}>{A.link.send}</Btn>
    </div>
  )
}

/** Share my days: the link is made as the sheet opens, and what they see saves as you tap. */
export function ShareSheet({ onClose }: { onClose: () => void }) {
  const draft = useDraftLink('give')
  const ready = draft.state.status === 'ready'
  const code = draft.state.status === 'ready' ? draft.state.code : null
  const [scope, setScope] = useScopeSaver(LEVELS.categories, (s: Scope) => shareApi.setScope(draft.id.current!, s))
  const { copy, send } = useLinkActions(A.link.shareMessage, code)
  const dismiss = () => { draft.discard(); onClose() }
  return (
    // Opens at its full height, so picking parts never makes it jump.
    <Dialog title={A.link.shareTitle} full close className="pp-sheet" onClose={dismiss}
      actions={<SendButtons disabled={!ready}
        copy={() => void copy().then((ok) => ok && draft.markSent())}
        send={() => void send().then((ok) => { if (ok) { draft.markSent(); onClose() } })} />}>
      <LinkBox state={draft.state} onRetry={() => void draft.make()} />
      <h3 className="pp-sub-head">{A.link.whatTheySee}</h3>
      <div className={cx(!ready && 'pp-off')} inert={!ready}>
        <LevelPicker value={scope} onChange={setScope} label={A.link.whatTheySee} />
      </div>
      <p className="t-bm c-muted pp-note">{A.link.includes}</p>
    </Dialog>
  )
}

/** Ask to see their days: they choose what you see when they open the link. */
export function AskSheet({ onClose }: { onClose: () => void }) {
  const draft = useDraftLink('ask')
  const ready = draft.state.status === 'ready'
  const { copy, send } = useLinkActions(A.link.askMessage, draft.state.status === 'ready' ? draft.state.code : null)
  const dismiss = () => { draft.discard(); onClose() }
  return (
    <Dialog title={A.link.askTitle} className="pp-sheet" onClose={dismiss}
      actions={<SendButtons disabled={!ready}
        copy={() => void copy().then((ok) => ok && draft.markSent())}
        send={() => void send().then((ok) => { if (ok) { draft.markSent(); onClose() } })} />}>
      <p className="t-bm c-muted pp-note">{A.link.askIncludes}</p>
      <LinkBox state={draft.state} onRetry={() => void draft.make()} />
    </Dialog>
  )
}

type CodeState = 'idle' | 'checking' | 'wrong' | 'own' | 'network'

/** A code or a pasted link: checked as soon as it is complete, no Continue. */
export function CodeSheet({ own, onFound, onClose }: { own: Waiting[]; onFound: (code: string, info: PeekResult) => void; onClose: () => void }) {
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
  const actions = useLinkActions(mine?.dir === 'ask' ? A.link.askMessage : A.link.shareMessage, mine?.code ?? null)
  const message = { idle: A.code.hint, checking: A.code.checking, wrong: A.code.wrong, own: A.code.own, network: A.errors.checkCode }[state]
  return (
    <Dialog title={A.code.title} className="pp-sheet" onClose={onClose}>
      <div className="col gap-8 pp-code-entry" ref={wrap}>
        <Field label={A.code.field} value={typed} onChange={setTyped} mono error={state === 'wrong'} />
        <span className={cx('t-bs pp-field-help', state === 'wrong' ? 'c-error' : 'c-muted')} aria-live="polite">{message}</span>
        {state === 'network' && <Btn kind="tonal" icon="refresh" onClick={() => setAttempt((n) => n + 1)}>{A.load.retry}</Btn>}
        {state === 'own' && mine && (
          <div className="pp-enter"><SendButtons disabled={false} copy={() => void actions.copy()} send={() => void actions.send()} /></div>
        )}
      </div>
    </Dialog>
  )
}

/** A link of mine nobody has opened: copy or send it again, or cancel it. */
export function WaitingSheet({ w, onClose, onCancel }: { w: Waiting; onClose: () => void; onCancel: (w: Waiting) => void }) {
  const { copy, send } = useLinkActions(w.dir === 'share' ? A.link.shareMessage : A.link.askMessage, w.code)
  const line = A.waiting.line(when(w.at), daysLeft(w.at)) + (w.scope ? ` · ${A.waiting.shares(levelKey(w.scope)).toLowerCase()}` : '')
  return (
    <Dialog title={w.dir === 'share' ? A.waiting.share : A.waiting.ask} className="pp-sheet" onClose={onClose}
      actions={<SendButtons disabled={false} copy={() => void copy()} send={() => void send().then((ok) => ok && onClose())} />}>
      <p className="t-bm c-muted pp-note">{line}</p>
      <LinkBox state={{ status: 'ready', code: w.code }} onRetry={noop} />
      <div className="pp-list"><div className="pp-row one danger"><button type="button" className="pp-row-main" onClick={() => onCancel(w)}>
        <span className="pp-row-lead"><Icon name="close" /></span><span className="pp-row-title">{A.waiting.cancel}</span></button></div></div>
    </Dialog>
  )
}
