// /join/:code on a phone: what the link is, and accept or not now. Accepting is the consent.
import { useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { LEVELS, fullScope, shareApi } from '../../share'
import { useStore } from '../../store'
import { Icon } from '../../ui/Icon'
import { Btn, PageBody, TopBar, useBack, useNarrow } from '../../ui/kit'
import { haptic } from '../../ui/haptic'
import { Avatar, CopyNote, Hello, JoinSkeleton, LevelPicker, SendButtons, useLinkActions } from './controls'
import { A } from './copy'
import { refreshShares, usePartnerData } from './data'
import { friendlyError, levelKey, peekFailure, type PeekResult } from './model'

type Peek = { status: 'loading' } | { status: 'ok'; info: PeekResult } | { status: 'dead' } | { status: 'network' }

/** The link's details when the code sheet already looked it up (router state), else asked for here. */
function usePeek(code: string): [Peek, () => void, boolean] {
  const passed = (useLocation().state as { code?: string; info?: PeekResult } | null)
  const given = passed?.code === code ? passed.info : undefined
  const [peek, setPeek] = useState<Peek>(given ? { status: 'ok', info: given } : { status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (given && attempt === 0) return
    let current = true
    setPeek({ status: 'loading' })
    shareApi.peek(code).then(
      // A link the server doesn't know can come back empty: that's a dead link, not a crash.
      (info) => { if (current) setPeek(info ? { status: 'ok', info } : { status: 'dead' }) },
      (e) => { if (current) setPeek({ status: peekFailure(e) }) },
    )
    return () => { current = false }
  }, [code, attempt]) // eslint-disable-line react-hooks/exhaustive-deps
  return [peek, () => setAttempt((n) => n + 1), !!given]
}

export function JoinPhone() {
  const { code = '' } = useParams()
  const nav = useNavigate()
  const { toast } = useStore()
  const back = useBack('/partners')
  const [peek, retry, fromList] = usePeek(code)
  const [scope, setScope] = useState(LEVELS.categories)
  const [busy, setBusy] = useState(false)
  const { waiting } = usePartnerData()
  // Reached from the list's code sheet: leaving is going back, so Back doesn't show the list twice.
  const toList = () => (fromList ? nav(-1) : nav('/partners', { replace: true }))

  const accept = async (info: PeekResult) => {
    setBusy(true)
    try {
      await shareApi.accept(code, info.kind === 'ask' ? scope : undefined)
      haptic('confirm')
      void refreshShares()
      toast(info.kind === 'give' ? A.incoming.accepted(info.from) : A.incoming.shared(info.from))
      toList()
    } catch (e) {
      toast(friendlyError(e, A.errors.accept))
      setBusy(false)
    }
  }

  // A computer: the same page, centred, under a crumb back to Partners (the phone's bar is a phone part).
  const narrow = useNarrow()
  const header = narrow && <TopBar title={A.incoming.bar} back={back} />
  const page = (body: ReactNode) => (narrow ? body : (
    <>
      <div className="page-head v2">
        <div className="title crumbs"><Link to="/partners">{A.page}</Link><Icon name="chevRight" /><h1 className="t-hl">{A.incoming.bar}</h1></div>
      </div>
      <PageBody><div className="ppd-join">{body}</div></PageBody>
    </>
  ))
  if (peek.status === 'dead') {
    return page(<div className="pp-root">{header}<Hello icon="link" title={A.incoming.dead} line={A.incoming.deadLine}><Btn kind="tonal" onClick={toList}>{A.incoming.back}</Btn></Hello></div>)
  }
  if (peek.status === 'network') {
    return page(<div className="pp-root">{header}<Hello icon="cloudOff" title={A.incoming.checkTitle} line={A.load.failedLine}><Btn kind="tonal" icon="refresh" onClick={retry}>{A.load.retry}</Btn></Hello></div>)
  }
  if (peek.status === 'ok' && peek.info.mine) return page(<div className="pp-root">{header}<OwnLink code={code} waiting={waiting} onBack={toList} /></div>)

  const info = peek.status === 'ok' ? peek.info : null
  const share = info?.kind === 'give'
  return page(
    <div className="pp-page col pp-incoming">
      {header}
      {info ? (
        <>
          <div className="pp-person-head">
            <Avatar name={info.from} big />
            <h2 className="pp-person-name pp-clamp2">{share ? A.incoming.shareTitle(info.from) : A.incoming.askTitle(info.from)}</h2>
          </div>
          {share ? (
            <>
              <p className="t-bl pp-note">{A.incoming.shareLine(levelKey(fullScope(info.scope)))}</p>
              <p className="t-bm pp-note pp-disclosure">{A.disclosure.theirs(fullScope(info.scope))}</p>
            </>
          ) : (
            <>
              <p className="t-bm c-muted pp-note">{A.incoming.askLine}</p>
              <LevelPicker value={scope} onChange={setScope} label={A.person.whatTheySee} />
              <p className="t-bm pp-note pp-disclosure">{A.disclosure.mine(scope)}</p>
            </>
          )}
        </>
      ) : (
        <div aria-busy className="col gap-16"><JoinSkeleton /></div>
      )}
      {/* Always there, so the page doesn't change height when the link has loaded. */}
      <div className="pp-bottom-actions">
        {info && (
          <>
            <Btn kind="outlined" onClick={toList}>{A.incoming.notNow}</Btn>
            <Btn disabled={busy} onClick={() => void accept(info)}>{share ? A.incoming.accept : A.incoming.shareMine}</Btn>
          </>
        )}
      </div>
    </div>
  )
}

/** Opening a link you made yourself: it is for someone else, so offer to copy or send it. The buttons depend on the code alone, so they are there from the start. */
function OwnLink({ code, waiting, onBack }: { code: string; waiting: { code: string; dir: 'share' | 'ask' }[]; onBack: () => void }) {
  const mine = waiting.find((w) => w.code === code)
  const actions = useLinkActions(mine?.dir === 'ask' ? A.link.askMessage : A.link.shareMessage, code)
  return (
    <Hello icon="link" line={A.code.own}>
      <SendButtons actions={actions} />
      <CopyNote failed={actions.copyFailed} />
      <Btn kind="tonal" onClick={onBack}>{A.incoming.back}</Btn>
    </Hello>
  )
}
