// One person on a phone: what they asked, their days, what they were blocked on, and what they see of yours.
import { useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { groupBlocks, markBlocksSeen } from '../../asks'
import { shareApi } from '../../share'
import { useStore } from '../../store'
import { Icon } from '../../ui/Icon'
import { Btn, TopBar, cx, useBack, useNarrow } from '../../ui/kit'
import { Avatar, LevelPicker, LoadError } from './controls'
import { A } from './copy'
import { useAnswerAsk, useFold, usePartnerData, useScopeSaver, useStopLater } from './data'
import { findPerson, levelKey, sinceDate, when, type Direction, type Person, type PersonAsk, type PersonBlock } from './model'

const BLOCKS_SHOWN = 5

/** /partners/p/:id (phones only; a computer has no person page and goes back to the list). */
export function PersonPage() {
  return useNarrow() ? <PersonView /> : <Navigate to="/partners" replace />
}

function PersonView() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const { toast } = useStore()
  const back = useBack('/partners')
  const data = usePartnerData()
  const person = findPerson(data.people, id)
  // Stopping hides a direction at once; that must not look like "no longer in your list".
  const leaving = useRef(false)

  useEffect(() => {
    if (data.loaded && !person && !leaving.current) { toast(A.errors.personGone); nav('/partners', { replace: true }) }
  }, [data.loaded, person, nav, toast])

  if (!person) {
    return (
      <>
        <TopBar title="" docTitle="Partner" back={back} />
        {data.error ? <LoadError onRetry={() => void data.reload()} /> : (
          <div aria-busy className="col gap-16">
            <div className="pp-person-head"><span className="skeleton pp-av big" /><span className="skeleton pp-skel-name" /></div>
            <div className="skeleton pp-skel-card" /><div className="skeleton pp-skel-card" />
          </div>
        )}
      </>
    )
  }
  return (
    <PersonContent person={person} asks={data.asks.filter((a) => a.personId === person.id)} blocks={data.blocks.filter((b) => b.personId === person.id)}
      back={back} reload={data.reload} leaving={leaving} />
  )
}

function PersonContent({ person: p, asks, blocks, back, reload, leaving }: {
  person: Person; asks: PersonAsk[]; blocks: PersonBlock[]; back: () => void; reload: () => Promise<void>; leaving: { current: boolean }
}) {
  const nav = useNavigate()
  const stopLater = useStopLater()
  const answer = useAnswerAsk()
  const [folding, fold] = useFold()
  const [allBlocks, setAllBlocks] = useState(false)
  const since = [p.seesMe?.since, p.iSee?.since].filter((s): s is string => !!s).sort()[0]

  // Opening the page is looking at their blocks (also when new ones arrive while it is open).
  const seenId = p.iSee?.id
  const newest = blocks[0]?.at
  useEffect(() => { if (seenId) markBlocksSeen(seenId) }, [seenId, newest])

  const lines = groupBlocks(blocks)
  const shownLines = allBlocks ? lines : lines.slice(0, BLOCKS_SHOWN)
  const stop = (which: 'seesMe' | 'iSee') => {
    const direction = p[which]!
    leaving.current = true
    stopLater(direction.id, which === 'seesMe' ? A.person.stoppedSharing(p.name) : A.person.stoppedSeeing(p.name), which === 'seesMe' ? A.errors.stopSharing : A.errors.stopSeeing)
    back()
  }

  return (
    <div className="pp-page col">
      <TopBar title={p.name} back={back} />
      <div className="pp-person-head">
        <Avatar name={p.name} big />
        <span className="pp-row-text"><span className="pp-person-name pp-clamp2">{p.name}</span><span className="pp-row-sub">{A.person.since(sinceDate(since))}</span></span>
      </div>

      {asks.map((a) => (
        <section key={a.id} className={cx('pp-card need pp-enter', folding.has(a.id) && 'pp-leave')}>
          <div className="pp-card-head"><Icon name="lockOpen" />
            <span className="pp-row-text">
              <span className="pp-row-title">{a.action === 'off' ? A.ask.off : A.ask.unlock(a.minutes)}</span>
              <span className="pp-row-sub">{A.ask.where(a.where, when(a.asked_at))}</span>
            </span>
          </div>
          <div className="pp-card-actions">
            <Btn kind="outlined" aria-label={A.ask.notNowLabel(p.name)} onClick={() => fold(a.id, () => void answer(a, false, p.name))}>{A.ask.notNow}</Btn>
            <Btn kind="outlined" aria-label={A.ask.allowLabel(p.name, a.minutes)} onClick={() => fold(a.id, () => void answer(a, true, p.name))}>{A.ask.allow}</Btn>
          </div>
        </section>
      ))}

      {p.iSee && (
        <>
          <h2 className="pp-sec">{A.person.theirDays}</h2>
          <button type="button" className="pp-card pp-day-card pp-press state" onClick={() => nav(`/partners/${p.iSee!.id}`)}>
            <span className="t-bm c-muted">{A.person.sharesWhat(levelKey(p.iSee.scope))}</span>
            <span className="t-ll pp-link-text">{A.person.open}</span>
          </button>
          {lines.length > 0 && (
            <>
              <h3 className="pp-sub-head">{A.person.blocked}</h3>
              <div className="pp-list">
                {shownLines.map((b) => (
                  <div key={b.id} className="pp-row two">
                    <span className="pp-row-lead"><Icon name="block" /></span>
                    <span className="pp-row-text">
                      <span className="pp-row-title pp-clamp1">{A.blockLabel(b.app_name ?? b.what, b.kind === 'limit', b.n)}</span>
                      <span className="pp-row-sub pp-clamp1">{A.person.blockWhere(b.device, when(b.at))}</span>
                    </span>
                  </div>
                ))}
              </div>
              {!allBlocks && lines.length > BLOCKS_SHOWN && (
                <Btn kind="text" className="pp-more" onClick={() => setAllBlocks(true)}>{A.person.moreBlocks(lines.length - BLOCKS_SHOWN)}</Btn>
              )}
            </>
          )}
        </>
      )}

      {p.seesMe && (
        <>
          <h2 className="pp-sec">{A.person.whatTheySee}</h2>
          <WhatTheySee share={p.seesMe} reload={reload} />
          <p className="t-bm c-muted pp-note">{A.person.includes}</p>
        </>
      )}

      <div className="pp-list pp-stops">
        {p.seesMe && (
          <div className="pp-row two danger"><button type="button" className="pp-row-main" onClick={() => stop('seesMe')}>
            <span className="pp-row-lead"><Icon name="visibilityOff" /></span>
            <span className="pp-row-text"><span className="pp-row-title">{A.person.stopSharing}</span><span className="pp-row-sub">{A.person.stopSharingLine}</span></span>
          </button></div>
        )}
        {p.iSee && (
          <div className="pp-row two danger"><button type="button" className="pp-row-main" onClick={() => stop('iSee')}>
            <span className="pp-row-lead"><Icon name="close" /></span>
            <span className="pp-row-text"><span className="pp-row-title">{A.person.stopSeeing}</span><span className="pp-row-sub">{A.person.stopSeeingLine}</span></span>
          </button></div>
        )}
      </div>
    </div>
  )
}

/** What they see of my days: saves as I tap. */
function WhatTheySee({ share, reload }: { share: Direction; reload: () => Promise<void> }) {
  const [scope, change] = useScopeSaver(share.scope, (s) => shareApi.setScope(share.id, s), reload)
  return <LevelPicker value={scope} onChange={change} label={A.person.whatTheySee} />
}
