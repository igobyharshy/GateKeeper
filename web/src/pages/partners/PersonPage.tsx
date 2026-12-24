// One person, on a phone (a page) and on a computer (the pane beside the list): what they asked, their days, what they were blocked on, and what they see of yours.
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { PartnersDesktop } from '../Partners'
import { groupBlocks, markBlocksSeen } from '../../asks'
import { shareApi } from '../../share'
import { useStore } from '../../store'
import { Icon } from '../../ui/Icon'
import { FormRow } from '../../blocking/DeskForm'
import { Btn, Pane, TopBar, cx, useBack, useNarrow } from '../../ui/kit'
import { Avatar, LevelPicker, LoadError, PersonSkeleton } from './controls'
import { A } from './copy'
import { useAnswerAsk, useAnswerSettling, useFold, usePartnerData, useScopeSaver, useStopLater } from './data'
import { findPerson, sinceDate, when, type Direction, type Person, type PersonAsk, type PersonBlock } from './model'

const BLOCKS_SHOWN = 5

/** /partners/p/:id: a page of its own on a phone; on a computer, the list with this person in the pane beside it. */
export function PersonPage() {
  const { id = '' } = useParams()
  return useNarrow() ? <PersonView /> : <PartnersDesktop key={id} initial={id} />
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
      <div className="pp-root">
        <TopBar title={data.error ? '' : <span className="skeleton pp-skel-title" />} docTitle="Partner" back={back} />
        {data.error ? <LoadError onRetry={() => void data.reload()} /> : <PersonSkeleton />}
      </div>
    )
  }
  return (
    <PersonContent person={person} asks={data.asks.filter((a) => a.personId === person.id)} blocks={data.blocks.filter((b) => b.personId === person.id)}
      back={back} reload={data.reload} leaving={leaving} />
  )
}

interface PersonProps { person: Person; blocks: PersonBlock[]; back: () => void; reload: () => Promise<void>; leaving: { current: boolean } }

/** What a person's page shows and does, on both: since when, what they were blocked on, and stopping either side. */
function usePerson({ person: p, blocks, back, leaving }: Omit<PersonProps, 'reload'>) {
  const stopLater = useStopLater()
  const since = [p.seesMe?.since, p.iSee?.since].filter((s): s is string => !!s).sort()[0]

  // Opening the page is looking at their blocks (also when new ones arrive while it is open).
  const seenId = p.iSee?.id
  const newest = blocks[0]?.at
  useEffect(() => { if (seenId) markBlocksSeen(seenId) }, [seenId, newest])

  const stop = (which: 'seesMe' | 'iSee') => {
    const direction = p[which]!
    leaving.current = true
    stopLater(direction.id, which === 'seesMe' ? A.person.stoppedSharing(p.name) : A.person.stoppedSeeing(p.name), which === 'seesMe' ? A.errors.stopSharing : A.errors.stopSeeing)
    back()
  }
  return { since: A.person.since(sinceDate(since)), lines: groupBlocks(blocks), stop }
}

/** A person in the pane beside the list on a computer. What they ask is answered on the list's row. */
export function PersonPane(props: PersonProps) {
  const { person: p, reload } = props
  const nav = useNavigate()
  const { since, lines, stop } = usePerson(props)
  const [all, setAll] = useState(false)
  const shown = all ? lines : lines.slice(0, BLOCKS_SHOWN)
  return (
    <Pane className="ppd-pane" lead={<Avatar name={p.name} />} title={p.name} sub={since}
      actions={p.iSee && <Btn kind="tonal" icon="today" onClick={() => nav(`/partners/${p.iSee!.id}`)}>{A.person.theirDays}</Btn>}>
      <div className="fm">
        {lines.length > 0 && (
          <FormRow label={A.person.blocked}>
            <div className="line-rows">
              {shown.map((b) => (
                <div key={b.id} className="line-row">
                  <Icon name="block" className="c-muted" />
                  <span className="ellipsis">{A.blockLabel(b.app_name ?? b.what, b.kind === 'limit', b.n)}</span>
                  <span className="grow c-muted ellipsis">{b.device}</span>
                  <span className="c-muted">{when(b.at)}</span>
                </div>
              ))}
              {!all && lines.length > BLOCKS_SHOWN && <Btn kind="text" className="xs" onClick={() => setAll(true)}>{A.person.moreBlocks(lines.length - BLOCKS_SHOWN)}</Btn>}
            </div>
          </FormRow>
        )}
        {p.seesMe && <FormRow label={A.person.whatTheySee}><WhatTheySee share={p.seesMe} reload={reload} /></FormRow>}
        <FormRow label={A.person.stop}>
          {p.seesMe && <div className="fm-line"><Btn kind="outlined" className="danger" onClick={() => stop('seesMe')}>{A.person.stopSharing}</Btn><span className="c-muted">{A.person.stopSharingLine}</span></div>}
          {p.iSee && <div className="fm-line"><Btn kind="outlined" className="danger" onClick={() => stop('iSee')}>{A.person.stopSeeing}</Btn><span className="c-muted">{A.person.stopSeeingLine}</span></div>}
        </FormRow>
      </div>
    </Pane>
  )
}

/** A person's page on a phone. */
function PersonContent({ asks, ...props }: PersonProps & { asks: PersonAsk[] }) {
  const { person: p, back, reload } = props
  const nav = useNavigate()
  const { since, lines, stop } = usePerson(props)
  const answer = useAnswerAsk()
  const [folding, fold] = useFold()
  const settling = useAnswerSettling()
  const [allBlocks, setAllBlocks] = useState(false)
  const shownLines = allBlocks ? lines : lines.slice(0, BLOCKS_SHOWN)

  return (
    <div className="pp-page col">
      <TopBar title={p.name} back={back} />
      <div className="pp-person-head">
        <Avatar name={p.name} big />
        <span className="pp-row-text"><span className="pp-person-name pp-clamp2">{p.name}</span><span className="pp-row-sub">{since}</span></span>
      </div>

      {asks.map((a) => (
        <section key={a.id} className={cx('pp-card need pp-enter', folding.has(a.id) && 'pp-leave')}>
          <div className="pp-card-head"><Icon name={a.action === 'off' ? 'lockOpen' : 'timer'} />
            <span className="pp-row-text">
              <span className="pp-row-title">{a.action === 'off' ? A.ask.off : A.ask.unlock(a.minutes)}</span>
              <span className="pp-row-sub">{A.ask.where(a.where, when(a.asked_at))}</span>
            </span>
          </div>
          <div className="pp-card-actions" inert={settling}>
            <Btn kind="outlined" aria-label={A.ask.notNowLabel(p.name)} onClick={() => fold(a.id, () => void answer(a, false, p.name))}>{A.ask.notNow}</Btn>
            <Btn kind="outlined" aria-label={A.ask.allowLabel(p.name, a.minutes)} onClick={() => fold(a.id, () => void answer(a, true, p.name))}>{A.ask.allow}</Btn>
          </div>
        </section>
      ))}

      {p.iSee && (
        <>
          <button type="button" className="pp-card pp-day-card pp-press state" onClick={() => nav(`/partners/${p.iSee!.id}`)}>
            <Icon name="today" />
            <span className="pp-row-title grow">{A.person.theirDays}</span>
            <Icon name="chevRight" className="c-muted" />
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

/** What they see of my days, and what comes with it: saves as I tap, and the sentence follows the choice. */
function WhatTheySee({ share, reload }: { share: Direction; reload: () => Promise<void> }) {
  const [scope, change] = useScopeSaver(share.scope, (s) => shareApi.setScope(share.id, s), reload)
  return (
    <>
      <LevelPicker value={scope} onChange={change} label={A.person.whatTheySee} />
      <p className="t-bm pp-note pp-disclosure">{A.disclosure.mine(scope)}</p>
    </>
  )
}
