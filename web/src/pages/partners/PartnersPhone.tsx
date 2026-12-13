// Partners on a phone: one row per person, a person's page holds everything between you, and adding
// someone starts with what you want to happen (share my days, ask to see theirs, or use a code).
// Desktop keeps its own page (Partners.tsx).
import { useEffect, useLayoutEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { groupBlocks, useUnseenBlocksOf } from '../../asks'
import { Icon, type IconName } from '../../ui/Icon'
import { Btn, Fab, TopBar, cx } from '../../ui/kit'
import { AskLine, Avatar, Hello, LoadError, PopMenu, SkeletonRows } from './controls'
import { A } from './copy'
import { useAnswerAsk, useAnswerSettling, useFold, usePartnerData, useStopLater } from './data'
import { daysLeft, levelKey, when, type PeekResult, type Person, type PersonAsk, type Waiting } from './model'
import { AskSheet, CodeSheet, ShareSheet, WaitingSheet } from './Sheets'
import { useStore } from '../../store'

export type Way = 'share' | 'ask' | 'code'
type Sheet = { view: Way } | { view: 'waiting'; id: string }

export const WAYS: { way: Way; icon: IconName; title: string; line: string }[] = [
  { way: 'share', icon: 'share', title: A.add.share, line: A.add.shareLine },
  { way: 'ask', icon: 'group', title: A.add.ask, line: A.add.askLine },
  { way: 'code', icon: 'key', title: A.add.code, line: A.add.codeLine },
]
/** The sheet gives back its history entry before the page opens, so Back still leads to the list. */
const SHEET_CLOSE_MS = 120

// Rows rise in once, when they first appear; coming back to the list doesn't replay it.
const introduced = new Set<string>()
// The list's scroll position, kept while a person's page is open (the shell resets scrolling on every navigation).
let savedScroll: number | null = null
const main = () => document.querySelector<HTMLElement>('.main')

export function PartnersPhone() {
  const data = usePartnerData()
  const nav = useNavigate()
  const { toast, dismissToast } = useStore()
  const answer = useAnswerAsk()
  const stopLater = useStopLater()
  const [folding, fold] = useFold()
  const [sheet, setSheet] = useState<Sheet | null>(null)
  const [menu, setMenu] = useState<DOMRect | null>(null)
  const [retrying, setRetrying] = useState(false)
  const { loaded, people, waiting, asks } = data

  useEffect(() => { people.forEach((p) => introduced.add(p.id)); waiting.forEach((w) => introduced.add(w.id)) })
  const fresh = (id: string) => !introduced.has(id)
  // Back from a person's page: the list is where it was.
  useLayoutEffect(() => {
    if (!loaded || savedScroll === null) return
    const y = savedScroll
    savedScroll = null
    // After the shell's own scroll reset, which runs once all layout effects are done.
    const t = window.setTimeout(() => main()?.scrollTo({ top: y }))
    return () => window.clearTimeout(t)
  }, [loaded])

  const remember = () => { savedScroll = main()?.scrollTop ?? 0 }
  const openPerson = (p: Person) => { remember(); nav(`/partners/p/${p.id}`) }
  const openDays = (p: Person) => { remember(); nav(`/partners/${p.iSee!.id}`) }
  const openMenu = () => setMenu(document.querySelector('.fab')?.getBoundingClientRect() ?? null)
  // A snackbar would cover the sheet's buttons: it goes before the sheet opens. (The menu hides it in CSS instead, so Undo survives.)
  const openSheet = (view: Way) => { dismissToast(); setMenu(null); setSheet({ view }) }
  const found = (code: string, info: PeekResult) => {
    setSheet(null)
    window.setTimeout(() => nav(`/join/${code}`, { state: { code, info } }), SHEET_CLOSE_MS)
  }
  const retry = async () => { setRetrying(true); await data.reload(); setRetrying(false) }
  const cancelLink = (w: Waiting) => {
    setSheet(null)
    fold(w.id, () => stopLater(w.id, A.waiting.cancelled, A.errors.cancelLink))
  }
  // A link that has ended while its sheet was open.
  const waitingSheet = sheet?.view === 'waiting' ? waiting.find((w) => w.id === sheet.id) : undefined
  useEffect(() => {
    if (loaded && sheet?.view === 'waiting' && !waitingSheet) { setSheet(null); toast(A.errors.linkEnded) }
  }, [loaded, sheet, waitingSheet, toast])

  const askOf = (p: Person) => asks.filter((a) => a.personId === p.id)
  const empty = loaded && !people.length && !waiting.length

  return (
    <div className="pp-root">
      <TopBar title={A.page} />
      {!loaded && (data.error && !retrying ? <LoadError onRetry={retry} /> : <SkeletonRows />)}
      {empty && (
        <>
          <Hello icon="group" title={A.empty.title} line={A.empty.line} />
          <div className="pp-list">
            {WAYS.map((w, i) => (
              <div key={w.way} className="pp-row pp-enter" style={{ ['--i' as string]: i }}>
                <button type="button" className="pp-row-main" onClick={() => openSheet(w.way)}>
                  <span className="pp-row-lead"><Icon name={w.icon} /></span>
                  <span className="pp-row-text"><span className="pp-row-title">{w.title}</span><span className="pp-row-sub">{w.line}</span></span>
                </button>
              </div>
            ))}
          </div>
        </>
      )}
      {loaded && !empty && (
        <>
          {people.length > 0 && (
            <div className="pp-list" role="list">
              {people.map((p, i) => {
                const asks = askOf(p)
                // A card with an ask is keyed by the ask: a name-only card that later finds its person is the same card.
                return <PersonRow key={asks[0] ? `ask:${asks[0].id}` : p.id} p={p} asks={asks} i={i} fresh={fresh(p.id)} open={() => openPerson(p)} openDays={() => openDays(p)} answer={answer} />
              })}
            </div>
          )}
          {waiting.length > 0 && (
            <>
              <h2 className="pp-sec">{A.waiting.section}</h2>
              <div className="pp-list" role="list">
                {waiting.map((w, i) => (
                  <div key={w.id} role="listitem" className={cx('pp-row two', fresh(w.id) && 'pp-enter', folding.has(w.id) && 'pp-leave')} style={{ ['--i' as string]: people.length + i }}>
                    <button type="button" className="pp-row-main" onClick={() => setSheet({ view: 'waiting', id: w.id })}>
                      <Avatar wait />
                      <span className="pp-row-text">
                        <span className="pp-row-title pp-clamp1">{w.dir === 'share' ? A.waiting.share : A.waiting.ask}</span>
                        <span className="pp-row-sub pp-clamp1">{A.waiting.line(when(w.at), daysLeft(w.at))}</span>
                      </span>
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}
          <Fab icon="add" label={A.add.fab} onClick={openMenu} />
          {menu && (
            <PopMenu at={menu} label={A.add.sheet} onClose={() => setMenu(null)} returnFocusTo={() => document.querySelector<HTMLElement>('.fab')}>
              {WAYS.map((w) => (
                <button key={w.way} type="button" role="menuitem" className="menu-item" onClick={() => openSheet(w.way)}>
                  <Icon name={w.icon} /><span className="text grow"><span>{w.title}</span><span className="sub">{w.line}</span></span>
                </button>
              ))}
            </PopMenu>
          )}
        </>
      )}

      {sheet?.view === 'share' && <ShareSheet onClose={() => setSheet(null)} />}
      {sheet?.view === 'ask' && <AskSheet onClose={() => setSheet(null)} />}
      {sheet?.view === 'code' && <CodeSheet own={waiting} onFound={found} onClose={() => setSheet(null)} />}
      {waitingSheet && <WaitingSheet w={waitingSheet} onClose={() => setSheet(null)} onCancel={cancelLink} />}
    </div>
  )
}

/** The latest block you haven't seen from this person, said as plainly as they let you see it. */
function useBlockLine(p: Person): string | null {
  const unseen = useUnseenBlocksOf(p.iSee?.id)
  const latest = groupBlocks(unseen)[0]
  if (!latest) return null
  return A.row.blocked(when(latest.at), A.blockLabel(latest.app_name ?? latest.what, latest.kind === 'limit', latest.n))
}

function rowLine(p: Person): string {
  if (p.seesMe && p.iSee) return A.row.both(levelKey(p.seesMe.scope))
  if (p.seesMe) return A.row.sees(levelKey(p.seesMe.scope))
  return A.row.shares
}

/** [on]: the person showing in the pane beside the list (computers). */
export function PersonRow({ p, asks, i, fresh, open, openDays, answer, on }: {
  p: Person; asks: PersonAsk[]; i: number; fresh: boolean; open: () => void; openDays: () => void; answer: (a: PersonAsk, yes: boolean, name: string) => Promise<void>; on?: boolean
}) {
  const blockLine = useBlockLine(p)
  const [folding, fold] = useFold()
  const settling = useAnswerSettling()
  const ask = asks[0]
  const days = p.iSee && <button type="button" className="pp-days state" aria-label={A.row.daysLabel(p.name)} onClick={openDays}>{A.row.days}</button>
  if (!ask) {
    return (
      <div role="listitem" className={cx('pp-row two', p.iSee && 'has-days', fresh && 'pp-enter', on && 'on')} style={{ ['--i' as string]: i }}>
        <button type="button" className="pp-row-main" aria-current={on || undefined} onClick={open}>
          <Avatar name={p.name} />
          <span className="pp-row-text">
            <span className="pp-row-title pp-clamp1">{p.name}</span>
            <span className="pp-row-sub pp-clamp1">{rowLine(p)}</span>
            {blockLine && <span className="pp-row-sub pp-clamp1">{blockLine}</span>}
          </span>
        </button>
        {days}
      </div>
    )
  }
  const headText = (
    <>
      <Avatar name={p.name} />
      <span className="pp-row-text">
        <span className="pp-row-title pp-clamp1">{p.name}</span>
        <AskLine ask={ask} />
        <span className="pp-row-sub">{A.ask.where(ask.where, when(ask.asked_at))}</span>
      </span>
    </>
  )
  return (
    <div role="listitem" className={cx('pp-need', fresh && 'pp-enter', folding.has(ask.id) && 'pp-leave', on && 'on')} style={{ ['--i' as string]: i }}>
      <div className="pp-need-top">
        {p.nameOnly ? <div className="pp-row-main pp-need-head">{headText}</div> : <button type="button" className="pp-row-main pp-need-head" aria-current={on || undefined} onClick={open}>{headText}</button>}
        {days}
      </div>
      {/* Inert for a moment after any answer: the next ask takes this ask's place under the same finger. */}
      <div className="pp-card-actions" inert={settling}>
        <Btn kind="outlined" aria-label={A.ask.notNowLabel(p.name)} onClick={() => fold(ask.id, () => void answer(ask, false, p.name))}>{A.ask.notNow}</Btn>
        <Btn kind="outlined" aria-label={A.ask.allowLabel(p.name, ask.minutes)} onClick={() => fold(ask.id, () => void answer(ask, true, p.name))}>{A.ask.allow}</Btn>
      </div>
    </div>
  )
}
