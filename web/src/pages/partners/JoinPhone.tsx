// /join/:code on a phone: what the link is, and accept or not now. Accepting is the consent.
import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { LEVELS, fullScope, inviteLink, shareApi } from '../../share'
import { useStore } from '../../store'
import { Btn, TopBar, useBack } from '../../ui/kit'
import { haptic } from '../../ui/haptic'
import { Avatar, Hello, LevelPicker } from './controls'
import { A } from './copy'
import { usePartnerData } from './data'
import { friendlyError, levelKey, peekFailure, type PeekResult } from './model'
import { copyText, sendLink } from './send'

type Peek = { status: 'loading' } | { status: 'ok'; info: PeekResult } | { status: 'dead' } | { status: 'network' }

/** The link's details when the code sheet already looked it up (router state), else asked for here. */
function usePeek(code: string): [Peek, () => void] {
  const passed = (useLocation().state as { code?: string; info?: PeekResult } | null)
  const given = passed?.code === code ? passed.info : undefined
  const [peek, setPeek] = useState<Peek>(given ? { status: 'ok', info: given } : { status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (given && attempt === 0) return
    let current = true
    setPeek({ status: 'loading' })
    shareApi.peek(code).then(
      (info) => { if (current) setPeek({ status: 'ok', info }) },
      (e) => { if (current) setPeek({ status: peekFailure(e) }) },
    )
    return () => { current = false }
  }, [code, attempt]) // eslint-disable-line react-hooks/exhaustive-deps
  return [peek, () => setAttempt((n) => n + 1)]
}

export function JoinPhone() {
  const { code = '' } = useParams()
  const nav = useNavigate()
  const { toast } = useStore()
  const back = useBack('/partners')
  const [peek, retry] = usePeek(code)
  const [scope, setScope] = useState(LEVELS.categories)
  const [busy, setBusy] = useState(false)
  const { waiting } = usePartnerData()
  const toList = () => nav('/partners', { replace: true })

  const accept = async (info: PeekResult) => {
    setBusy(true)
    try {
      await shareApi.accept(code, info.kind === 'ask' ? scope : undefined)
      haptic('confirm')
      toast(info.kind === 'give' ? A.incoming.accepted(info.from) : A.incoming.shared(info.from))
      toList()
    } catch (e) {
      toast(friendlyError(e, A.errors.accept))
      setBusy(false)
    }
  }

  const header = <TopBar title={A.incoming.bar} back={back} />
  if (peek.status === 'dead') {
    return <>{header}<Hello icon="link" title={A.incoming.dead} line={A.incoming.deadLine}><Btn kind="tonal" onClick={toList}>{A.incoming.back}</Btn></Hello></>
  }
  if (peek.status === 'network') {
    return <>{header}<Hello icon="cloudOff" title={A.incoming.checkTitle} line={A.load.failedLine}><Btn kind="tonal" icon="refresh" onClick={retry}>{A.load.retry}</Btn></Hello></>
  }
  if (peek.status === 'ok' && peek.info.mine) return <>{header}<OwnLink code={code} waiting={waiting} onBack={toList} /></>

  const info = peek.status === 'ok' ? peek.info : null
  const share = info?.kind === 'give'
  return (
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
              <p className="t-bm c-muted pp-note">{A.incoming.shareIncludes}</p>
            </>
          ) : (
            <>
              <p className="t-bm c-muted pp-note">{A.incoming.askLine}</p>
              <LevelPicker value={scope} onChange={setScope} label={A.person.whatTheySee} />
              <p className="t-bm c-muted pp-note">{A.person.includes}</p>
            </>
          )}
        </>
      ) : (
        <div aria-busy className="col gap-16">
          <div className="pp-person-head"><span className="skeleton pp-av big" /><span className="skeleton pp-skel-name" /></div>
          <div className="skeleton pp-skel-line" /><div className="skeleton pp-skel-line" />
        </div>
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

/** Opening a link you made yourself: it is for someone else, so offer to send it. */
function OwnLink({ code, waiting, onBack }: { code: string; waiting: { code: string; dir: 'share' | 'ask' }[]; onBack: () => void }) {
  const { toast } = useStore()
  const mine = waiting.find((w) => w.code === code)
  const copy = async () => toast((await copyText(inviteLink(code))) ? A.link.copied : A.errors.copy)
  const send = async () => {
    const result = await sendLink(mine?.dir === 'ask' ? A.link.askMessage : A.link.shareMessage, inviteLink(code))
    if (result === 'copied') toast(A.link.copied)
    if (result === 'failed') toast(A.errors.copy)
  }
  return (
    <Hello icon="link" line={A.code.own}>
      {mine && (
        <div className="pp-send">
          <Btn kind="tonal" icon="copy" onClick={() => void copy()}>{A.link.copy}</Btn>
          <Btn icon="share" onClick={() => void send()}>{A.link.send}</Btn>
        </div>
      )}
      <Btn kind="tonal" onClick={onBack}>{A.incoming.back}</Btn>
    </Hello>
  )
}
