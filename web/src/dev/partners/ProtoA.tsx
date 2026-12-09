// Variation A, people first: one row per person, everything about them on their own page, and one
// way to add someone that hands you a ready link. Phone only, made-up data (see proto.tsx).
import { useEffect, useRef, useState } from 'react'
import { useStore } from '../../store'
import { Icon, type IconName } from '../../ui/Icon'
import { Btn, Dialog, Fab, Field, TopBar, cx } from '../../ui/kit'
import { A } from './copyA'
import {
  Avatar, DemoControls, PopMenu, blockShown, FakeDay, LevelPicker, ProtoFrame, SwitchRow, haptic, levelKey, linkFor, newCode, scopeOf, sendLink, sinceDate, useProtoData, useSubPage, when,
  type Ask, type Block, type Data, type Incoming, type PScope, type Person, type Scope, type Waiting,
} from './proto'

type Sub = { kind: 'person'; id: string } | { kind: 'incoming'; inc: Incoming | 'dead' } | { kind: 'day'; id: string }
type Way = 'share' | 'ask' | 'code'
type AddSheet = { view: Way; code: string; scope: PScope }
type Sheet = AddSheet | { view: 'waiting'; id: string }

const DAYS_VALID = 14
const daysLeft = (iso: string) => Math.max(1, DAYS_VALID - Math.floor((Date.now() - Date.parse(iso)) / 86_400_000))

export default function ProtoA() {
  return (
    <ProtoFrame name="Partners · A, people first" other={{ href: '/dev/partners-b', label: 'Open variation B' }}>
      <PartnersA />
    </ProtoFrame>
  )
}

function PartnersA() {
  const { toast } = useStore()
  const { key, data, setData, pick } = useProtoData()
  const sub = useSubPage<Sub>()
  const [sheet, setSheet] = useState<Sheet | null>(null)
  const [loading, setLoading] = useState(false)
  // Rows leave with a short fold before they're removed; new rows rise in once.
  const [leaving, setLeaving] = useState<Set<string>>(new Set())
  const seen = useRef(new Set<string>())
  useEffect(() => { seen.current.clear() }, [key])
  const fresh = (id: string) => !seen.current.has(id)
  useEffect(() => { data.people.forEach((p) => seen.current.add(p.id)); data.waiting.forEach((w) => seen.current.add(w.id)) })

  const later = (id: string, apply: (d: Data) => Data) => {
    setLeaving((s) => new Set(s).add(id))
    window.setTimeout(() => { setData(apply); setLeaving((s) => { const n = new Set(s); n.delete(id); return n }) }, 180)
  }
  const person = (id: string) => data.people.find((p) => p.id === id)
  const update = (id: string, f: (p: Person) => Person) => setData((d) => ({ ...d, people: d.people.map((p) => (p.id === id ? f(p) : p)) }))

  // Opening things -------------------------------------------------------------------------------
  const [fabMenu, setFabMenu] = useState<DOMRect | null>(null)
  const startWay = (way: Way) => { setFabMenu(null); setSheet({ view: way, code: newCode(), scope: scopeOf('categories') }) }
  // From the code sheet: after the sheet has given back its history entry, so Back still leads here.
  const openIncoming = (inc: Incoming | 'dead') => {
    if (!sheet) { sub.show({ kind: 'incoming', inc }); return }
    setSheet(null)
    window.setTimeout(() => sub.show({ kind: 'incoming', inc }), 120)
  }

  // Answers ----------------------------------------------------------------------------------------
  const answer = (a: Ask, yes: boolean) => {
    const name = person(a.personId)?.name ?? ''
    if (yes) haptic('confirm')
    setData((d) => ({ ...d, asks: d.asks.filter((x) => x.id !== a.id) }))
    toast(yes ? A.ask.allowed(name, a.minutes) : A.ask.declined(name))
  }
  const stop = (p: Person, which: 'seesMe' | 'iSee') => {
    sub.close()
    const before = data
    const rest = { ...p, [which]: undefined }
    const gone = !rest.seesMe && !rest.iSee
    const apply = (d: Data) => ({ ...d, people: gone ? d.people.filter((x) => x.id !== p.id) : d.people.map((x) => (x.id === p.id ? rest : x)) })
    if (gone) later(p.id, apply); else setData(apply)
    toast(which === 'seesMe' ? A.person.stoppedSharing(p.name) : A.person.stoppedSeeing(p.name), { action: { label: A.person.undo, run: () => setData(before) } })
  }
  const accept = (inc: Incoming, scope?: PScope) => {
    haptic('confirm')
    const id = `p-${Date.now()}`
    const since = new Date().toISOString()
    setData((d) => ({ ...d, people: [...d.people, inc.dir === 'share' ? { id, name: inc.from, iSee: { since, scope: { ...scopeOf('categories'), ...inc.scope } } } : { id, name: inc.from, seesMe: { since, scope: scope! } }] }))
    sub.close()
    toast(inc.dir === 'share' ? A.incoming.accepted(inc.from) : A.incoming.shared(inc.from))
  }
  const sent = (s: AddSheet) => {
    if (s.view === 'code' || data.waiting.some((w) => w.code === s.code)) return
    setData((d) => ({ ...d, waiting: [...d.waiting, { id: `w-${s.code}`, dir: s.view as 'share' | 'ask', code: s.code, at: new Date().toISOString(), scope: s.view === 'share' ? s.scope : undefined }] }))
  }
  const retry = () => { setLoading(true); window.setTimeout(() => { setLoading(false); pick('many') }, 700) }

  // Demo events ----------------------------------------------------------------------------------------
  const events = [
    { label: A.demo.incomingShare, run: () => openIncoming({ code: 'S4R8NB', from: 'Robin', dir: 'share', scope: scopeOf('categories') }) },
    { label: A.demo.incomingAsk, run: () => openIncoming({ code: 'Q2W7EL', from: 'Robin', dir: 'ask' }) },
    { label: A.demo.deadLink, run: () => openIncoming('dead') },
    {
      label: A.demo.newAsk,
      run: () => {
        const p = data.people.find((x) => x.iSee)
        if (!p) return toast('Add someone who shares with you first')
        setData((d) => ({ ...d, asks: [{ id: `a-${Date.now()}`, personId: p.id, device: 'Pixel 8', action: 'unlock', minutes: 30, at: new Date().toISOString() }, ...d.asks] }))
      },
    },
    {
      label: A.demo.newBlock,
      run: () => {
        const p = data.people.find((x) => x.iSee)
        if (!p) return toast('Add someone who shares with you first')
        setData((d) => ({ ...d, blocks: [{ id: `b-${Date.now()}`, personId: p.id, at: new Date().toISOString(), what: 'youtube.com', kind: 'site', category: 'Video', device: 'Pixel 8', times: 1 }, ...d.blocks] }))
      },
    },
  ]

  // Sub-pages ------------------------------------------------------------------------------------------
  const page = sub.page
  if (page?.kind === 'person' && person(page.id)) {
    const p = person(page.id)!
    return <PersonPage key={p.id} p={p} data={data} back={sub.close} answer={answer} stop={stop}
      setScope={(scope) => update(p.id, (x) => ({ ...x, seesMe: x.seesMe && { ...x.seesMe, scope } }))}
      openDay={() => sub.setPage({ kind: 'day', id: p.id })}
      seen={() => setData((d) => (d.blocks.some((b) => b.personId === p.id && !b.seen) ? { ...d, blocks: d.blocks.map((b) => (b.personId === p.id ? { ...b, seen: true } : b)) } : d))} />
  }
  if (page?.kind === 'day' && person(page.id)) {
    const p = person(page.id)!
    return (
      <div className="pp-page col gap-16">
        <TopBar title={A.person.dayTitle(p.name)} back={() => sub.setPage({ kind: 'person', id: p.id })} />
        <section className="pp-card"><span className="t-ls c-muted">{A.person.today}</span><FakeDay name={p.name} what={levelKey(p.iSee!.scope)} /></section>
        <p className="t-bm c-muted pp-note">{A.person.sharesWhat(levelKey(p.iSee!.scope))}</p>
      </div>
    )
  }
  if (page?.kind === 'incoming') return <IncomingPage inc={page.inc} back={sub.close} accept={accept} />

  // The list ---------------------------------------------------------------------------------------------
  const asksOf = (id: string) => data.asks.filter((a) => a.personId === id)
  // People who need an answer first; otherwise the order they were added (stable: rows never jump).
  const people = [...data.people].sort((a, b) => Number(asksOf(b.id).length > 0) - Number(asksOf(a.id).length > 0))
  const empty = !data.people.length && !data.waiting.length
  const ways: { way: Way; icon: IconName; title: string; line: string }[] = [
    { way: 'share', icon: 'share', title: A.add.share, line: A.add.shareLine },
    { way: 'ask', icon: 'group', title: A.add.ask, line: A.add.askLine },
    { way: 'code', icon: 'key', title: A.add.code, line: A.add.codeLine },
  ]
  const wayRows = () => (
    <div className="pp-list">
      {ways.map((w, i) => (
        <div key={w.way} className="pp-row pp-enter" style={{ ['--i' as string]: i }}>
          <button type="button" className="pp-row-main" onClick={() => startWay(w.way)}>
            <span className="pp-row-lead"><Icon name={w.icon} /></span>
            <span className="pp-row-text"><span className="pp-row-title">{w.title}</span><span className="pp-row-sub">{w.line}</span></span>
          </button>
        </div>
      ))}
    </div>
  )

  return (
    <>
      <TopBar title={A.page} />
      {loading ? (
        <div className="pp-list" aria-busy>{[0, 1, 2].map((i) => <div key={i} className="skeleton pp-skel" />)}</div>
      ) : data.failed ? (
        <section className="pp-card pp-error" role="alert">
          <div className="pp-card-head"><Icon name="cloudOff" /><span className="pp-row-text"><span className="pp-row-title">{A.load.failed}</span><span className="pp-row-sub">{A.load.failedLine}</span></span></div>
          <div className="pp-card-actions"><Btn kind="tonal" icon="refresh" onClick={retry}>{A.load.retry}</Btn></div>
        </section>
      ) : empty ? (
        <>
          <div className="pp-hello pp-enter">
            <span className="pp-hello-icon" aria-hidden><Icon name="group" /></span>
            <h2 className="pp-hello-title">{A.empty.title}</h2>
            <p className="t-bm c-muted">{A.empty.line}</p>
          </div>
          {wayRows()}
        </>
      ) : (
        <>
          <div className="pp-list" role="list">
            {people.map((p, i) => {
              const asks = asksOf(p.id)
              const unseen = data.blocks.filter((b) => b.personId === p.id && !b.seen)
              return (
                <div key={p.id} role="listitem" className={cx(asks.length ? 'pp-need' : 'pp-row two', fresh(p.id) && 'pp-enter', leaving.has(p.id) && 'pp-leave')} style={{ ['--i' as string]: i }}>
                  {asks.length ? (
                    <>
                      <button type="button" className="pp-row-main pp-need-head" onClick={() => sub.show({ kind: 'person', id: p.id })}>
                        <Avatar name={p.name} />
                        <span className="pp-row-text">
                          <span className="pp-row-title pp-clamp1">{p.name}</span>
                          <span className="pp-row-sub">{asks[0].action === 'off' ? A.ask.off : A.ask.unlock(asks[0].minutes!)}</span>
                          <span className="pp-row-sub">{A.ask.where(asks[0].device, when(asks[0].at))}</span>
                        </span>
                      </button>
                      <div className="pp-card-actions">
                        <Btn kind="outlined" aria-label={A.ask.notNowLabel(p.name)} onClick={() => answer(asks[0], false)}>{A.ask.notNow}</Btn>
                        <Btn kind="outlined" aria-label={A.ask.allowLabel(p.name, asks[0].minutes)} onClick={() => answer(asks[0], true)}>{A.ask.allow}</Btn>
                      </div>
                    </>
                  ) : (
                    <button type="button" className="pp-row-main" onClick={() => sub.show({ kind: 'person', id: p.id })}>
                      <Avatar name={p.name} />
                      <span className="pp-row-text">
                        <span className="pp-row-title pp-clamp1">{p.name}</span>
                        <span className="pp-row-sub pp-clamp1">{rowLine(p)}</span>
                        {unseen.length > 0 && p.iSee && <span className="pp-row-sub pp-clamp1">{blockRow(unseen[0], p.iSee.scope)}</span>}
                      </span>
                    </button>
                  )}
                </div>
              )
            })}
          </div>
          {data.waiting.length > 0 && (
            <>
              <h2 className="pp-sec">{A.waiting.section}</h2>
              <div className="pp-list" role="list">
                {data.waiting.map((w, i) => (
                  <div key={w.id} role="listitem" className={cx('pp-row two', fresh(w.id) && 'pp-enter', leaving.has(w.id) && 'pp-leave')} style={{ ['--i' as string]: people.length + i }}>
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
          <Fab icon="add" label={A.add.fab} onClick={() => setFabMenu(document.querySelector('.fab')?.getBoundingClientRect() ?? null)} />
          {fabMenu && (
            <PopMenu at={fabMenu} above label={A.add.sheet} onClose={() => setFabMenu(null)} className="pa-fab-menu">
              {ways.map((w) => (
                <button key={w.way} type="button" role="menuitem" className="menu-item" onClick={() => startWay(w.way)}>
                  <Icon name={w.icon} /><span className="text grow"><span>{w.title}</span><span className="sub">{w.line}</span></span>
                </button>
              ))}
            </PopMenu>
          )}
        </>
      )}
      <DemoControls current={key} pick={pick} events={events} />

      {sheet && sheet.view === 'waiting' ? (
        <WaitingSheet w={data.waiting.find((x) => x.id === sheet.id)!} onClose={() => setSheet(null)}
          onCancel={(w) => {
            setSheet(null)
            const before = data
            later(w.id, (d) => ({ ...d, waiting: d.waiting.filter((x) => x.id !== w.id) }))
            toast(A.waiting.cancelled, { action: { label: A.person.undo, run: () => setData(before) } })
          }} />
      ) : sheet && (
        // Share opens at its full height, so picking parts never makes it jump.
        <Dialog title={sheet.view === 'share' ? A.link.shareTitle : sheet.view === 'ask' ? A.link.askTitle : A.code.title}
          full={sheet.view === 'share'} close={sheet.view === 'share'} onClose={() => setSheet(null)}
          actions={sheet.view === 'share' || sheet.view === 'ask' ? (
            <div className="pp-send">
              <Btn kind="tonal" icon="copy" onClick={() => { void navigator.clipboard?.writeText(linkFor(sheet.code)).catch(() => {}); sent(sheet); toast(A.link.copied) }}>{A.link.copy}</Btn>
              <Btn icon="share" onClick={() => { sent(sheet); setSheet(null); void sendLink(sheet.view === 'share' ? A.link.shareMessage : A.link.askMessage, linkFor(sheet.code), () => toast(A.link.copied)) }}>{A.link.send}</Btn>
            </div>
          ) : undefined}>
          {sheet.view === 'share' && (
            <>
              <LinkBox code={sheet.code} />
              <h3 className="pp-sub-head">{A.link.whatTheySee}</h3>
              <LevelPicker value={sheet.scope} onChange={(scope) => setSheet({ ...sheet, scope })} copy={A.levels} label={A.link.whatTheySee} />
              <div className="pp-gap" />
              <SwitchRow title={A.link.blocks} sub={A.link.blocksLine} on={sheet.scope.blocks} onChange={(blocks) => setSheet({ ...sheet, scope: { ...sheet.scope, blocks } })} />
              <p className="t-bm c-muted pp-note">{A.link.includes}</p>
            </>
          )}
          {sheet.view === 'ask' && (
            <>
              <p className="t-bm c-muted pp-note">{A.link.askIncludes}</p>
              <LinkBox code={sheet.code} />
            </>
          )}
          {sheet.view === 'code' && <CodeEntry own={data.waiting} found={openIncoming} />}
        </Dialog>
      )}
    </>
  )
}

const blockTitle = (b: Block, scope: Scope) => { const sh = blockShown(b, scope); return A.blockLabel(sh.what, sh.limit, b.times) }
const blockRow = (b: Block, scope: Scope) => A.row.blocked(when(b.at), blockTitle(b, scope))

function rowLine(p: Person): string {
  if (p.seesMe && p.iSee) return A.row.both(levelKey(p.seesMe.scope))
  if (p.seesMe) return A.row.sees(levelKey(p.seesMe.scope))
  return A.row.shares
}

function LinkBox({ code }: { code: string }) {
  return (
    <div className="pp-link">
      <span className="t-ls c-muted">{A.link.code}</span>
      <span className="pp-code" aria-hidden>{code}</span><span className="pp-sr">{code.split('').join(' ')}</span>
      <span className="t-bm">{linkFor(code)}</span>
      <span className="t-bs c-muted">{A.link.expires}</span>
    </div>
  )
}

/** A code or a pasted link: checked as soon as it's complete, no Continue. */
function CodeEntry({ own, found }: { own: Waiting[]; found: (inc: Incoming | 'dead') => void }) {
  const { toast } = useStore()
  const [v, setV] = useState('')
  const wrap = useRef<HTMLDivElement>(null)
  // The keyboard opens at once: after the sheet has moved focus to its title.
  useEffect(() => { const t = window.setTimeout(() => wrap.current?.querySelector('input')?.focus(), 60); return () => window.clearTimeout(t) }, [])
  const mine = own.find((w) => w.code === v.trim().split('/').pop()!.toUpperCase().replace(/[^A-Z0-9]/g, ''))
  const [state, setState] = useState<'idle' | 'checking' | 'wrong' | 'own'>('idle')
  const code = v.trim().split('/').pop()!.toUpperCase().replace(/[^A-Z0-9]/g, '')
  useEffect(() => {
    if (code.length < 6) { setState('idle'); return }
    setState('checking')
    const t = window.setTimeout(() => {
      // Made up: your own codes are yours, codes starting with Z don't work, any other is Robin's.
      if (own.some((w) => w.code === code)) setState('own')
      else if (code.startsWith('Z')) setState('wrong')
      else found({ code, from: 'Robin', dir: code.charCodeAt(0) % 2 ? 'share' : 'ask', scope: scopeOf('categories') })
    }, 500)
    return () => window.clearTimeout(t)
  }, [code]) // eslint-disable-line react-hooks/exhaustive-deps
  const msg = state === 'checking' ? A.code.checking : state === 'wrong' ? A.code.wrong : state === 'own' ? A.code.own : A.code.hint
  return (
    <div className="col gap-8 pp-code-entry" ref={wrap}>
      <Field label={A.code.field} value={v} onChange={setV} mono error={state === 'wrong'} />
      <span className={cx('t-bs pp-field-help', state === 'wrong' ? 'c-error' : 'c-muted')} aria-live="polite">{msg}</span>
      {state === 'own' && mine && (
        <div className="pp-send pp-enter">
          <Btn kind="tonal" icon="copy" onClick={() => { void navigator.clipboard?.writeText(linkFor(mine.code)).catch(() => {}); toast(A.link.copied) }}>{A.link.copy}</Btn>
          <Btn icon="share" onClick={() => void sendLink(mine.dir === 'share' ? A.link.shareMessage : A.link.askMessage, linkFor(mine.code), () => toast(A.link.copied))}>{A.link.send}</Btn>
        </div>
      )}
    </div>
  )
}

function WaitingSheet({ w, onClose, onCancel }: { w: Waiting; onClose: () => void; onCancel: (w: Waiting) => void }) {
  const { toast } = useStore()
  return (
    <Dialog title={w.dir === 'share' ? A.waiting.share : A.waiting.ask} onClose={onClose}
      actions={<div className="pp-send">
        <Btn kind="tonal" icon="copy" onClick={() => { void navigator.clipboard?.writeText(linkFor(w.code)).catch(() => {}); toast(A.link.copied) }}>{A.link.copy}</Btn>
        <Btn icon="share" onClick={() => { onClose(); void sendLink(w.dir === 'share' ? A.link.shareMessage : A.link.askMessage, linkFor(w.code), () => toast(A.link.copied)) }}>{A.link.send}</Btn>
      </div>}>
      <p className="t-bm c-muted pp-note">{A.waiting.line(when(w.at), daysLeft(w.at))}{w.scope ? ` · ${A.waiting.shares(levelKey(w.scope)).toLowerCase()}` : ''}</p>
      <LinkBox code={w.code} />
      <div className="pp-list"><div className="pp-row one danger"><button type="button" className="pp-row-main" onClick={() => onCancel(w)}>
        <span className="pp-row-lead"><Icon name="close" /></span><span className="pp-row-title">{A.waiting.cancel}</span></button></div></div>
    </Dialog>
  )
}

function PersonPage({ p, data, back, answer, stop, setScope, openDay, seen }: {
  p: Person; data: Data; back: () => void; answer: (a: Ask, yes: boolean) => void; stop: (p: Person, which: 'seesMe' | 'iSee') => void
  setScope: (s: PScope) => void; openDay: () => void; seen: () => void
}) {
  useEffect(seen, []) // eslint-disable-line react-hooks/exhaustive-deps
  const asks = data.asks.filter((a) => a.personId === p.id)
  const blocks: Block[] = data.blocks.filter((b) => b.personId === p.id)
  const since = [p.seesMe?.since, p.iSee?.since].filter(Boolean).sort()[0]!
  return (
    <div className="pp-page col">
      <TopBar title={p.name} back={back} />
      <div className="pp-person-head">
        <Avatar name={p.name} big />
        <span className="pp-row-text"><span className="pp-person-name pp-clamp2">{p.name}</span><span className="pp-row-sub">{A.person.since(sinceDate(since))}</span></span>
      </div>

      {asks.map((a) => (
        <section key={a.id} className="pp-card need pp-enter">
          <div className="pp-card-head"><Icon name="lockOpen" />
            <span className="pp-row-text">
              <span className="pp-row-title">{a.action === 'off' ? A.ask.off : A.ask.unlock(a.minutes!)}</span>
              <span className="pp-row-sub">{A.ask.where(a.device, when(a.at))}</span>
            </span>
          </div>
          <div className="pp-card-actions">
            <Btn kind="outlined" aria-label={A.ask.notNowLabel(p.name)} onClick={() => answer(a, false)}>{A.ask.notNow}</Btn>
            <Btn kind="outlined" aria-label={A.ask.allowLabel(p.name, a.minutes)} onClick={() => answer(a, true)}>{A.ask.allow}</Btn>
          </div>
        </section>
      ))}

      {p.iSee && (
        <>
          <h2 className="pp-sec">{A.person.theirDays}</h2>
          <button type="button" className="pp-card pp-day-card pp-press state" onClick={openDay}>
            <span className="t-ls c-muted">{A.person.today}</span>
            <FakeDay name={p.name} what={levelKey(p.iSee.scope)} compact />
            <span className="pp-day-foot"><span className="t-bm c-muted grow">{A.person.sharesWhat(levelKey(p.iSee.scope))}</span><span className="t-ll pp-link-text">{A.person.open}</span></span>
          </button>
          {blocks.length > 0 && (
            <>
              <h3 className="pp-sub-head">{A.person.blocked}</h3>
              <div className="pp-list">
                {blocks.map((b) => (
                  <div key={b.id} className="pp-row two">
                    <span className="pp-row-lead"><Icon name="block" /></span>
                    <span className="pp-row-text">
                      <span className="pp-row-title pp-clamp1">{blockTitle(b, p.iSee!.scope)}</span>
                      <span className="pp-row-sub pp-clamp1">{A.person.blockWhere(b.device, when(b.at))}</span>
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}

      {p.seesMe && (
        <>
          <h2 className="pp-sec">{A.person.whatTheySee}</h2>
          <LevelPicker value={p.seesMe.scope} onChange={setScope} copy={A.levels} label={A.person.whatTheySee} />
          <div className="pp-gap" />
          <SwitchRow title={A.person.blocks} sub={A.person.blocksLine} on={p.seesMe.scope.blocks} onChange={(blocks) => setScope({ ...p.seesMe!.scope, blocks })} />
          <p className="t-bm c-muted pp-note">{A.person.includes}</p>
        </>
      )}

      <div className="pp-list pp-stops">
        {p.seesMe && (
          <div className="pp-row two danger"><button type="button" className="pp-row-main" onClick={() => stop(p, 'seesMe')}>
            <span className="pp-row-lead"><Icon name="visibilityOff" /></span>
            <span className="pp-row-text"><span className="pp-row-title">{A.person.stopSharing}</span><span className="pp-row-sub">{A.person.stopSharingLine}</span></span>
          </button></div>
        )}
        {p.iSee && (
          <div className="pp-row two danger"><button type="button" className="pp-row-main" onClick={() => stop(p, 'iSee')}>
            <span className="pp-row-lead"><Icon name="close" /></span>
            <span className="pp-row-text"><span className="pp-row-title">{A.person.stopSeeing}</span><span className="pp-row-sub">{A.person.stopSeeingLine}</span></span>
          </button></div>
        )}
      </div>
    </div>
  )
}

function IncomingPage({ inc, back, accept }: { inc: Incoming | 'dead'; back: () => void; accept: (inc: Incoming, scope?: PScope) => void }) {
  const [scope, setScope] = useState<PScope>(scopeOf('categories'))
  if (inc === 'dead') {
    return (
      <div className="pp-page col">
        <TopBar title={A.incoming.bar} back={back} />
        <div className="pp-hello">
          <span className="pp-hello-icon" aria-hidden><Icon name="link" /></span>
          <h2 className="pp-hello-title">{A.incoming.dead}</h2>
          <p className="t-bm c-muted">{A.incoming.deadLine}</p>
          <Btn kind="tonal" onClick={back}>{A.incoming.back}</Btn>
        </div>
      </div>
    )
  }
  const share = inc.dir === 'share'
  return (
    <div className="pp-page col pp-incoming">
      <TopBar title={A.incoming.bar} back={back} />
      <div className="pp-person-head">
        <Avatar name={inc.from} big />
        <h2 className="pp-person-name pp-clamp2">{share ? A.incoming.shareTitle(inc.from) : A.incoming.askTitle(inc.from)}</h2>
      </div>
      {share ? (
        <>
          <p className="t-bl pp-note">{A.incoming.shareLine(levelKey({ ...scopeOf('categories'), ...inc.scope }))}</p>
          <p className="t-bm c-muted pp-note">{A.incoming.shareIncludes}</p>
        </>
      ) : (
        <>
          <p className="t-bm c-muted pp-note">{A.incoming.askLine}</p>
          <LevelPicker value={scope} onChange={setScope} copy={A.levels} label={A.person.whatTheySee} />
          <div className="pp-gap" />
          <SwitchRow title={A.person.blocks} sub={A.person.blocksLine} on={scope.blocks} onChange={(blocks) => setScope({ ...scope, blocks })} />
          <p className="t-bm c-muted pp-note">{A.person.includes}</p>
        </>
      )}
      <div className="pp-bottom-actions">
        <Btn kind="outlined" onClick={back}>{A.incoming.notNow}</Btn>
        <Btn onClick={() => accept(inc, share ? undefined : scope)}>{share ? A.incoming.accept : A.incoming.shareMine}</Btn>
      </div>
    </div>
  )
}
