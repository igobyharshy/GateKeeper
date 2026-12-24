// Partners: the people who keep you honest. Phones have their own pages (pages/partners/); a computer
// shows the same people, words and rules as a list with the one you picked in a pane beside it.
// Consent is built in: a link does nothing until the other person accepts, and either side can stop at any time.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useStore } from '../store'
import { Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom'
import { PartnerLens } from '../lens'
import { DashboardPage } from './Dashboard'
import { Icon } from '../ui/Icon'
import { Btn, Empty, IBtn, PageBody, TopBar, cx, useBack, useEsc, useNarrow } from '../ui/kit'
import { PartnersPhone, PersonRow, WAYS, type Way } from './partners/PartnersPhone'
import { PersonContent } from './partners/PersonPage'
import { JoinPhone } from './partners/JoinPhone'
import { Avatar, Hello, LoadError, PersonSkeleton, PopMenu, SkeletonRows } from './partners/controls'
import { A } from './partners/copy'
import { useAnswerAsk, useFold, usePartnerData, useStopLater } from './partners/data'
import { daysLeft, findPerson, when, type PeekResult, type Waiting } from './partners/model'
import { AskSheet, CodeSheet, ShareSheet, WaitingSheet, type Frame } from './partners/Sheets'

/** What the pane shows: a person, one of the three ways to add someone, or a link nobody has opened. */
type Pick = { view: 'person'; id: string } | { view: Way } | { view: 'waiting'; id: string }

/** A sheet's content in the pane: its title, a close button (Esc too), the content, and its buttons under it. */
const PaneFrame: Frame = ({ title, onClose, actions, children }) => <PaneShell title={title} onClose={onClose} actions={actions}>{children}</PaneShell>
function PaneShell({ title, onClose, actions, children }: { title: string; onClose: () => void; actions?: ReactNode; children: ReactNode }) {
  useEsc(onClose)
  return (
    <section className="ppd-way" aria-label={title}>
      <div className="ppd-way-head"><h2 className="t-tl grow">{title}</h2><IBtn icon="close" label="Close" onClick={onClose} /></div>
      <div className="ppd-way-body">{children}</div>
      {actions && <div className="ppd-way-actions">{actions}</div>}
    </section>
  )
}

/** Partners on a computer. [initial]: the person to show first (/partners/p/:id, and Back from their days). */
export function PartnersDesktop({ initial }: { initial?: string }) {
  const data = usePartnerData()
  const nav = useNavigate()
  const answer = useAnswerAsk()
  const stopLater = useStopLater()
  const [folding, fold] = useFold()
  const [pick, setPick] = useState<Pick | null>(initial ? { view: 'person', id: initial } : null)
  const [menu, setMenu] = useState<DOMRect | null>(null)
  const [retrying, setRetrying] = useState(false)
  const addWrap = useRef<HTMLSpanElement>(null)
  const addBtn = () => addWrap.current?.querySelector('button') ?? null
  const { loaded, people, waiting, asks, blocks } = data
  const empty = loaded && !people.length && !waiting.length

  // The pane always shows something while there is something: the pick if it's still there, else the first person, else the first link.
  const person = pick?.view === 'person' ? findPerson(people, pick.id) : undefined
  const link = pick?.view === 'waiting' ? waiting.find((w) => w.id === pick.id) : undefined
  const way = pick && pick.view !== 'person' && pick.view !== 'waiting' ? pick.view : null
  const first = people.find((p) => !p.nameOnly)
  const shown = way ? null : person ?? (link ? null : first)
  const shownLink = way || shown ? undefined : link ?? waiting[0]

  const leaving = useRef(false)
  // Opened for someone who isn't on the list any more (an old link, Back from days that have stopped): say so, then show the list.
  const { toast } = useStore()
  const missing = loaded && initial && pick?.view === 'person' && pick.id === initial && !person
  useEffect(() => { if (missing) { toast(A.errors.personGone); setPick(null) } }, [missing, toast])
  const choose = (next: Pick | null) => { setMenu(null); setPick(next) }
  const found = (code: string, info: PeekResult) => nav(`/join/${code}`, { state: { code, info } })
  const retry = async () => { setRetrying(true); await data.reload(); setRetrying(false) }
  const cancelLink = (w: Waiting) => { choose(null); fold(w.id, () => stopLater(w.id, A.waiting.cancelled, A.errors.cancelLink)) }
  // A way closed: back to whoever was showing before.
  const closeWay = () => setPick(shown ? { view: 'person', id: shown.id } : null)

  const pane = !loaded ? (data.error && !retrying ? null : <PersonSkeleton />)
    : way === 'share' ? <ShareSheet key="share" frame={PaneFrame} onClose={closeWay} />
      : way === 'ask' ? <AskSheet key="ask" frame={PaneFrame} onClose={closeWay} />
        : way === 'code' ? <CodeSheet key="code" frame={PaneFrame} own={waiting} onFound={found} onClose={closeWay} />
          : shown ? (
            <PersonContent key={shown.id} pane person={shown} asks={[]} blocks={blocks.filter((b) => b.personId === shown.id)}
              back={() => setPick(null)} reload={data.reload} leaving={leaving} />
          ) : shownLink ? <WaitingSheet key={shownLink.id} frame={PaneFrame} w={shownLink} onClose={() => setPick(null)} onCancel={cancelLink} />
            : <Hello icon="group" title={A.empty.title} line={A.empty.line} />

  const wayRows = (
    <div className="pp-list" role="list">
      {WAYS.map((w) => (
        <div key={w.way} role="listitem" className={cx('pp-row two', way === w.way && 'on')}>
          <button type="button" className="pp-row-main" aria-current={way === w.way || undefined} onClick={() => choose({ view: w.way })}>
            <span className="pp-row-lead"><Icon name={w.icon} /></span>
            <span className="pp-row-text"><span className="pp-row-title">{w.title}</span><span className="pp-row-sub">{w.line}</span></span>
          </button>
        </div>
      ))}
    </div>
  )

  return (
    <>
      <div className="page-head v2">
        <div className="title"><h1 className="t-hl">{A.page}</h1></div>
        {/* The phone's Add partner button, as a PC button with the same menu. While the list is empty the ways are the list. */}
        <div className="actions">
          {loaded && !empty && <span ref={addWrap} className="row"><Btn icon="add" aria-haspopup="menu" aria-expanded={!!menu} onClick={() => setMenu(addBtn()?.getBoundingClientRect() ?? null)}>{A.add.fab}</Btn></span>}
        </div>
      </div>
      <PageBody split className="ppd">
        <div className="split-list ppd-list">
          {!loaded && (data.error && !retrying ? <LoadError onRetry={() => void retry()} /> : <SkeletonRows />)}
          {empty && wayRows}
          {loaded && people.length > 0 && (
            <div className="pp-list" role="list">
              {people.map((p, i) => {
                const own = asks.filter((a) => a.personId === p.id)
                return <PersonRow key={own[0] ? `ask:${own[0].id}` : p.id} p={p} asks={own} i={i} fresh={false} on={!way && shown?.id === p.id}
                  open={() => choose({ view: 'person', id: p.id })} openDays={() => nav(`/partners/${p.iSee!.id}`)} answer={answer} />
              })}
            </div>
          )}
          {loaded && waiting.length > 0 && (
            <>
              <h2 className="pp-sec">{A.waiting.section}</h2>
              <div className="pp-list" role="list">
                {waiting.map((w) => (
                  <div key={w.id} role="listitem" className={cx('pp-row two', folding.has(w.id) && 'pp-leave', shownLink?.id === w.id && 'on')}>
                    <button type="button" className="pp-row-main" aria-current={shownLink?.id === w.id || undefined} onClick={() => choose({ view: 'waiting', id: w.id })}>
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
        </div>
        <section className="split-detail"><div className="pane-body"><div className="pane-in ppd-pane">{pane}</div></div></section>
      </PageBody>
      {menu && (
        <PopMenu at={menu} label={A.add.sheet} onClose={() => setMenu(null)} returnFocusTo={addBtn}>
          {WAYS.map((w) => (
            <button key={w.way} type="button" role="menuitem" className="menu-item" onClick={() => choose({ view: w.way })}>
              <Icon name={w.icon} /><span className="text grow"><span>{w.title}</span><span className="sub">{w.line}</span></span>
            </button>
          ))}
        </PopMenu>
      )}
    </>
  )
}

/** Phones get their own pages (pages/partners/); a computer gets the list and pane above. */
export const PartnersPage = () => (useNarrow() ? <PartnersPhone /> : <PartnersDesktop />)
/** Someone else's link: the same page on both, laid out for each (JoinPhone). */
export const JoinPage = JoinPhone

/** /partners/:id/…: their dashboard, the same pages as yours, read-only. */
export function PartnerRoutes() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const phone = useNarrow()
  const toPartners = useBack('/partners')
  // Phones: the bar is there while their days load (it names them once they have).
  const bar = phone && <TopBar title="" docTitle="Partner" back={toPartners} />
  return (
    <PartnerLens id={id} fallback={(err) => err ? (
      <>{bar}<PageBody><div className="card pad"><Empty icon="group" title="Not shared with you any more" action={<Btn kind="tonal" onClick={() => nav('/partners')}>Back</Btn>} /></div></PageBody></>
    ) : <>{bar}{!phone && <div className="page-head v2" />}<PageBody className="dash"><div className="skeleton" style={{ height: 156 }} /><div className="skeleton" style={{ height: 220 }} /></PageBody></>}>
      <Routes>
        <Route index element={<DashboardPage span="day" />} />
        <Route path="day/:key" element={<DashboardPage span="day" />} />
        <Route path="week" element={<DashboardPage span="week" />} />
        <Route path="week/:key" element={<DashboardPage span="week" />} />
        <Route path="month" element={<DashboardPage span="month" />} />
        <Route path="month/:key" element={<DashboardPage span="month" />} />
        <Route path="range/:from/:to" element={<DashboardPage span="custom" />} />
        <Route path="*" element={<Navigate to={`/partners/${id}`} replace />} />
      </Routes>
    </PartnerLens>
  )
}
