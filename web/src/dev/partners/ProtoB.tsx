// Variation B, what's new first: asks, links and blocks you haven't seen sit at the top; below,
// two plain lists ("You share with", "Shared with you"). Adding someone is a request you send to a
// named person, with the message shown before you send it. Phone only, made-up data (see proto.tsx).
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useStore } from '../../store'
import { Icon } from '../../ui/Icon'
import { Btn, Dialog, Fab, Field, Seg, TopBar, cx, useEsc } from '../../ui/kit'
import { B } from './copyB'
import {
  Avatar, DemoControls, FakeDay, blockShown, LEVELS, LevelPicker, ProtoFrame, SwitchRow, haptic, levelKey, linkFor, newCode, scopeOf, sendLink, useProtoData, useSubPage, when,
  type Ask, type Block, type Data, type Incoming, type Level, type PScope, type Person, type Waiting,
} from './proto'

type Inbox = { kind: 'incoming'; inc: Incoming } | { kind: 'dead' }
type Sheet = { view: 'add' | 'code' } | { view: 'parts'; id: string } | { view: 'waiting'; id: string }

const DAYS_VALID = 14
const daysLeft = (iso: string) => Math.max(1, DAYS_VALID - Math.floor((Date.now() - Date.parse(iso)) / 86_400_000))
const todayOf = (name: string) => { let h = 0; for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0; const m = 90 + (h % 240); return `${Math.floor(m / 60)}h ${m % 60}m` }

export default function ProtoB() {
  return (
    <ProtoFrame name="Partners · B, what’s new first" other={{ href: '/dev/partners-a', label: 'Open variation A' }}>
      <PartnersB />
    </ProtoFrame>
  )
}

function PartnersB() {
  const { toast } = useStore()
  const { key, data, setData, pick } = useProtoData()
  const day = useSubPage<string>()
  const [sheet, setSheet] = useState<Sheet | null>(null)
  const [inbox, setInbox] = useState<Inbox[]>([])
  const [menu, setMenu] = useState<{ id: string; at: DOMRect } | null>(null)
  const [loading, setLoading] = useState(false)
  const [leaving, setLeaving] = useState<Set<string>>(new Set())
  const seen = useRef(new Set<string>())
  useEffect(() => { seen.current.clear(); setInbox([]) }, [key])
  const fresh = (id: string) => !seen.current.has(id)
  useEffect(() => { for (const x of [...data.people, ...data.waiting, ...data.asks, ...data.blocks]) seen.current.add(x.id) })

  const later = (id: string, apply: (d: Data) => Data) => {
    setLeaving((s) => new Set(s).add(id))
    window.setTimeout(() => { setData(apply); setLeaving((s) => { const n = new Set(s); n.delete(id); return n }) }, 180)
  }
  const person = (id: string) => data.people.find((p) => p.id === id)
  const nameOf = (id: string) => person(id)?.name ?? ''
  // A block says only as much as that person shares with you.
  const blockText = (b: Block) => { const sh = blockShown(b, person(b.personId)?.iSee?.scope ?? LEVELS.score); return B.block.line(sh.what, sh.limit, b.times, nameOf(b.personId)) }
  const setScope = (id: string, scope: PScope) => setData((d) => ({ ...d, people: d.people.map((p) => (p.id === id && p.seesMe ? { ...p, seesMe: { ...p.seesMe, scope } } : p)) }))

  // Answers --------------------------------------------------------------------------------------------
  const answer = (a: Ask, yes: boolean) => {
    if (yes) haptic('confirm')
    later(a.id, (d) => ({ ...d, asks: d.asks.filter((x) => x.id !== a.id) }))
    toast(yes ? B.ask.allowed(nameOf(a.personId), a.minutes) : B.ask.declined(nameOf(a.personId)))
  }
  const accept = (inc: Incoming, scope?: PScope) => {
    haptic('confirm')
    const id = `p-${Date.now()}`
    const since = new Date().toISOString()
    setInbox((x) => x.filter((i) => !(i.kind === 'incoming' && i.inc.code === inc.code)))
    setData((d) => ({ ...d, people: [...d.people, inc.dir === 'share' ? { id, name: inc.from, iSee: { since, scope: { ...scopeOf('categories'), ...inc.scope } } } : { id, name: inc.from, seesMe: { since, scope: scope! } }] }))
    toast(inc.dir === 'share' ? B.incoming.accepted(inc.from) : B.incoming.shared(inc.from))
  }
  const stopSharing = (p: Person) => {
    setMenu(null)
    const before = data
    const rest = { ...p, seesMe: undefined }
    const apply = (d: Data) => ({ ...d, people: rest.iSee ? d.people.map((x) => (x.id === p.id ? rest : x)) : d.people.filter((x) => x.id !== p.id) })
    later(`share-${p.id}`, apply)
    toast(B.stoppedSharing(p.name), { action: { label: B.undo, run: () => setData(before) } })
  }
  const stopSeeing = (p: Person) => {
    day.close()
    const before = data
    const rest = { ...p, iSee: undefined }
    const apply = (d: Data) => ({ ...d, people: rest.seesMe ? d.people.map((x) => (x.id === p.id ? rest : x)) : d.people.filter((x) => x.id !== p.id) })
    later(`see-${p.id}`, apply)
    toast(B.day.stopped(p.name), { action: { label: B.undo, run: () => setData(before) } })
  }
  const arrive = (i: Inbox) => {
    // A link opened from outside lands here, at the top of what's new.
    setSheet(null)
    day.close()
    setInbox((x) => [i, ...x.filter((y) => !(y.kind === 'incoming' && i.kind === 'incoming' && y.inc.code === i.inc.code))])
    document.querySelector('.main')?.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const retry = () => { setLoading(true); window.setTimeout(() => { setLoading(false); pick('many') }, 700) }

  const events = [
    { label: B.demo.incomingShare, run: () => arrive({ kind: 'incoming', inc: { code: 'S4R8NB', from: 'Robin', dir: 'share', scope: scopeOf('categories') } }) },
    { label: B.demo.incomingAsk, run: () => arrive({ kind: 'incoming', inc: { code: 'Q2W7EL', from: 'Robin', dir: 'ask' } }) },
    { label: B.demo.deadLink, run: () => arrive({ kind: 'dead' }) },
    {
      label: B.demo.newAsk,
      run: () => {
        const p = data.people.find((x) => x.iSee)
        if (!p) return toast('Add someone who shares with you first')
        setData((d) => ({ ...d, asks: [{ id: `a-${Date.now()}`, personId: p.id, device: 'Pixel 8', action: 'unlock', minutes: 30, at: new Date().toISOString() }, ...d.asks] }))
      },
    },
    {
      label: B.demo.newBlock,
      run: () => {
        const p = data.people.find((x) => x.iSee)
        if (!p) return toast('Add someone who shares with you first')
        setData((d) => ({ ...d, blocks: [{ id: `b-${Date.now()}`, personId: p.id, at: new Date().toISOString(), what: 'youtube.com', kind: 'site', category: 'Video', device: 'Pixel 8', times: 1 }, ...d.blocks] }))
      },
    },
  ]

  // Their days ------------------------------------------------------------------------------------------
  if (day.page && person(day.page)?.iSee) {
    const p = person(day.page)!
    const blocks = data.blocks.filter((b) => b.personId === p.id)
    const l = levelKey(p.iSee!.scope)
    return (
      <div className="pp-page col">
        <TopBar title={B.day.title(p.name)} back={day.close} />
        <section className="pp-card"><span className="t-ls c-muted">{B.day.today}</span><FakeDay name={p.name} what={l} /></section>
        <p className="t-bm c-muted pp-note">{B.day.shares(l)}</p>
        {blocks.length > 0 && (
          <>
            <h2 className="pp-sec">{B.day.blocked}</h2>
            <div className="pp-list">
              {blocks.map((b) => (
                <div key={b.id} className="pp-row two">
                  <span className="pp-row-lead"><Icon name="block" /></span>
                  <span className="pp-row-text"><span className="pp-row-title pp-clamp1">{(() => { const sh = blockShown(b, p.iSee!.scope); return B.day.blockLine(sh.what, sh.limit, b.times) })()}</span><span className="pp-row-sub pp-clamp1">{B.day.blockWhere(b.device, when(b.at))}</span></span>
                </div>
              ))}
            </div>
          </>
        )}
        <div className="pp-list pp-stops">
          <div className="pp-row two danger"><button type="button" className="pp-row-main" onClick={() => stopSeeing(p)}>
            <span className="pp-row-lead"><Icon name="close" /></span>
            <span className="pp-row-text"><span className="pp-row-title">{B.day.stop}</span><span className="pp-row-sub">{B.day.stopLine}</span></span>
          </button></div>
        </div>
      </div>
    )
  }

  // The page ---------------------------------------------------------------------------------------------
  const newBlocks = data.blocks.filter((b) => !b.seen)
  const hasNews = inbox.length + data.asks.length + newBlocks.length > 0
  const sharers = data.people.filter((p) => p.seesMe)
  const seers = data.people.filter((p) => p.iSee)
  const waitShare = data.waiting.filter((w) => w.dir === 'share')
  const waitAsk = data.waiting.filter((w) => w.dir === 'ask')
  const empty = !data.people.length && !data.waiting.length
  const menuPerson = menu ? person(menu.id) : undefined
  let i = 0
  const enter = (id: string) => (fresh(id) ? { className: 'pp-enter', style: { ['--i' as string]: i++ } } : { className: '', style: undefined })

  const waitRow = (w: Waiting) => {
    const e = enter(w.id)
    return (
      <div key={w.id} role="listitem" className={cx('pp-row two', e.className, leaving.has(w.id) && 'pp-leave')} style={e.style}>
        <button type="button" className="pp-row-main pb-wait" onClick={() => setSheet({ view: 'waiting', id: w.id })}>
          <Avatar wait />
          <span className="pp-row-text"><span className="pp-row-title pp-clamp1">{B.waiting.title(w.to ?? '')}</span><span className="pp-row-sub pp-clamp1">{B.waiting.line(when(w.at), daysLeft(w.at))}</span></span>
        </button>
      </div>
    )
  }

  return (
    <>
      <TopBar title={B.page} />
      {loading ? (
        <div className="pp-list" aria-busy>{[0, 1, 2].map((k) => <div key={k} className="skeleton pp-skel" />)}</div>
      ) : data.failed ? (
        <section className="pp-card pp-error" role="alert">
          <div className="pp-card-head"><Icon name="cloudOff" /><span className="pp-row-text"><span className="pp-row-title">{B.load.failed}</span><span className="pp-row-sub">{B.load.failedLine}</span></span></div>
          <div className="pp-card-actions"><Btn kind="tonal" icon="refresh" onClick={retry}>{B.load.retry}</Btn></div>
        </section>
      ) : (
        <>
          {hasNews && (
            <section aria-labelledby="pb-news">
              <h2 className="pp-sec" id="pb-news">{B.sections.news}</h2>
              <div className="col gap-8">
                {inbox.map((x) => x.kind === 'dead' ? (
                  <section key="dead" className="pp-card pp-enter">
                    <div className="pp-card-head"><Icon name="link" className="c-muted" />
                      <span className="pp-row-text"><span className="pp-row-title">{B.incoming.dead}</span><span className="pp-row-sub">{B.incoming.deadLine}</span></span></div>
                    <div className="pp-card-actions"><Btn kind="outlined" onClick={() => setInbox((y) => y.filter((z) => z.kind !== 'dead'))}>{B.incoming.close}</Btn></div>
                  </section>
                ) : <IncomingCard key={x.inc.code} inc={x.inc} accept={accept} dismiss={() => setInbox((y) => y.filter((z) => z !== x))} />)}
                {data.asks.map((a) => {
                  const n = nameOf(a.personId)
                  const e = enter(a.id)
                  return (
                    <section key={a.id} className={cx('pp-card need', e.className, leaving.has(a.id) && 'pp-leave')} style={e.style}>
                      <div className="pp-card-head"><Avatar name={n} />
                        <span className="pp-row-text">
                          <span className="pp-row-title pp-clamp2">{a.action === 'off' ? B.ask.off(n) : B.ask.unlock(n, a.minutes!)}</span>
                          <span className="pp-row-sub pp-clamp2">{B.ask.where(a.device, when(a.at))}</span>
                        </span>
                      </div>
                      <div className="pp-card-actions">
                        <Btn kind="outlined" aria-label={B.ask.notNowLabel(n)} onClick={() => answer(a, false)}>{B.ask.notNow}</Btn>
                        <Btn kind="outlined" aria-label={B.ask.allowLabel(n, a.minutes)} onClick={() => answer(a, true)}>{B.ask.allow}</Btn>
                      </div>
                    </section>
                  )
                })}
                {newBlocks.length > 0 && (
                  <div className="pp-list">
                    {newBlocks.map((b) => {
                      const e = enter(b.id)
                      return (
                        <div key={b.id} className={cx('pp-row two', e.className)} style={e.style}>
                          <button type="button" className="pp-row-main" onClick={() => day.show(b.personId)}>
                            <span className="pp-row-lead"><Icon name="block" /></span>
                            <span className="pp-row-text"><span className="pp-row-title pp-clamp2">{blockText(b)}</span><span className="pp-row-sub pp-clamp1">{B.block.where(b.device, when(b.at))}</span></span>
                          </button>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </section>
          )}

          {empty ? (
            <section className="pb-start pp-enter">
              <div className="pp-hello">
                <span className="pp-hello-icon" aria-hidden><Icon name="group" /></span>
                <h2 className="pp-hello-title">{B.empty.title}</h2>
                <p className="t-bm c-muted">{B.empty.line}</p>
              </div>
              <AddForm inline own={[]} onSent={(w) => setData((d) => ({ ...d, waiting: [...d.waiting, w] }))} onCode={() => setSheet({ view: 'code' })} />
            </section>
          ) : (
            <>
              {(sharers.length > 0 || waitShare.length > 0) && (
                <section aria-labelledby="pb-share">
                  <h2 className="pp-sec" id="pb-share">{B.sections.youShare}</h2>
                  <div className="pp-list" role="list">
                    {sharers.map((p) => {
                      const l = levelKey(p.seesMe!.scope)
                      const e = enter(`share-${p.id}`)
                      return (
                        <div key={p.id} role="listitem" className={cx('pp-row two', e.className, leaving.has(`share-${p.id}`) && 'pp-leave')} style={e.style}>
                          <button type="button" className="pp-row-main pb-level" aria-haspopup="menu" aria-expanded={menu?.id === p.id} aria-label={B.row.levelLabel(p.name, l)}
                            onClick={(ev) => { haptic('tick'); setMenu({ id: p.id, at: (ev.currentTarget.parentElement as HTMLElement).getBoundingClientRect() }) }}>
                            <Avatar name={p.name} />
                            <span className="pp-row-text"><span className="pp-row-title pp-clamp1">{p.name}</span><span className="pp-row-sub pp-clamp1">{B.row.sees(l)}</span></span>
                            <span className="pb-chip" aria-hidden>{B.row.level(l)}<Icon name="chevDown" /></span>
                          </button>
                        </div>
                      )
                    })}
                    {waitShare.map(waitRow)}
                  </div>
                </section>
              )}
              {(seers.length > 0 || waitAsk.length > 0) && (
                <section aria-labelledby="pb-seen">
                  <h2 className="pp-sec" id="pb-seen">{B.sections.sharedWithYou}</h2>
                  <div className="pp-list" role="list">
                    {seers.map((p) => {
                      const e = enter(`see-${p.id}`)
                      return (
                        <div key={p.id} role="listitem" className={cx('pp-row two', e.className, leaving.has(`see-${p.id}`) && 'pp-leave')} style={e.style}>
                          <button type="button" className="pp-row-main" onClick={() => day.show(p.id)}>
                            <Avatar name={p.name} />
                            <span className="pp-row-text"><span className="pp-row-title pp-clamp1">{p.name}</span><span className="pp-row-sub pp-clamp1">{B.row.today(todayOf(p.name))}</span></span>
                          </button>
                        </div>
                      )
                    })}
                    {waitAsk.map(waitRow)}
                  </div>
                </section>
              )}
              <Fab icon="add" label={B.add.fab} onClick={() => setSheet({ view: 'add' })} />
            </>
          )}
        </>
      )}
      <DemoControls current={key} pick={pick} events={events} />

      {menu && menuPerson?.seesMe && (
        <LevelMenu at={menu.at} p={menuPerson} onClose={() => setMenu(null)}
          set={(s) => setScope(menuPerson.id, s)} parts={() => { setMenu(null); setSheet({ view: 'parts', id: menuPerson.id }) }} stop={() => stopSharing(menuPerson)} />
      )}
      {sheet?.view === 'add' && (
        <Dialog title={B.add.sheet} onClose={() => setSheet(null)}>
          <AddForm own={data.waiting.map((w) => w.code)} onSent={(w) => { setSheet(null); setData((d) => ({ ...d, waiting: [...d.waiting, w] })) }} onCode={() => setSheet({ view: 'code' })} />
        </Dialog>
      )}
      {sheet?.view === 'code' && (
        <Dialog title={B.code.title} onClose={() => setSheet(null)}>
          <CodeEntry own={data.waiting} found={(inc) => arrive(inc === 'dead' ? { kind: 'dead' } : { kind: 'incoming', inc })} />
        </Dialog>
      )}
      {sheet?.view === 'parts' && person(sheet.id)?.seesMe && (() => {
        const p = person(sheet.id)!
        return (
          <Dialog title={B.parts.sheet(p.name)} onClose={() => setSheet(null)}>
            <LevelPicker value={p.seesMe!.scope} onChange={(s) => setScope(p.id, s)} copy={B.levels} label={B.parts.sheet(p.name)} open />
            <SwitchRow title={B.add.blocks} on={p.seesMe!.scope.blocks} onChange={(blocks) => setScope(p.id, { ...p.seesMe!.scope, blocks })} />
          </Dialog>
        )
      })()}
      {sheet?.view === 'waiting' && (() => {
        const w = data.waiting.find((x) => x.id === sheet.id)
        if (!w) return null
        const msg = messageFor(w)
        return (
          <Dialog title={B.waiting.title(w.to ?? '')} onClose={() => setSheet(null)}
            actions={<div className="pp-send">
              <Btn kind="tonal" icon="copy" onClick={() => { void navigator.clipboard?.writeText(msg).catch(() => {}); toast(B.add.copied) }}>{B.add.copy}</Btn>
              <Btn icon="share" onClick={() => { setSheet(null); void sendLink(msg, linkFor(w.code), () => toast(B.add.copied)) }}>{B.waiting.resend}</Btn>
            </div>}>
            <p className="t-bm c-muted pp-note">{B.waiting.line(when(w.at), daysLeft(w.at))}</p>
            <Bubble text={msg} code={w.code} />
            <div className="pp-list"><div className="pp-row one danger"><button type="button" className="pp-row-main" onClick={() => {
              setSheet(null)
              const before = data
              later(w.id, (d) => ({ ...d, waiting: d.waiting.filter((x) => x.id !== w.id) }))
              toast(B.waiting.cancelled, { action: { label: B.undo, run: () => setData(before) } })
            }}><span className="pp-row-lead"><Icon name="close" /></span><span className="pp-row-title">{B.waiting.cancel}</span></button></div></div>
          </Dialog>
        )
      })()}
    </>
  )
}

/** The message that will be sent, as the other person will read it. */
function Bubble({ text, code }: { text: string; code: string }) {
  return (
    <figure className="pb-bubble">
      <figcaption className="t-ls c-muted">{B.add.preview}</figcaption>
      <p className="t-bm">{text}</p>
      <span className="t-bs c-muted">{B.add.expires(code)}</span>
    </figure>
  )
}

/** A request to a named person: name, which way, what they see, the message. Ready to send at once. */
function AddForm({ inline, own, onSent, onCode }: { inline?: boolean; own: string[]; onSent: (w: Waiting) => void; onCode: () => void }) {
  const { toast } = useStore()
  const [name, setName] = useState('')
  const [dir, setDir] = useState<'share' | 'ask'>('share')
  const [scope, setScope] = useState<PScope>(scopeOf('categories'))
  const [parts, setParts] = useState(false)
  const [code] = useState(newCode)
  void own
  const top = useRef<HTMLDivElement>(null)
  // In the sheet the keyboard opens on the name at once (after the sheet focuses its title).
  useEffect(() => { if (inline) return; const t = window.setTimeout(() => top.current?.querySelector('input')?.focus(), 60); return () => window.clearTimeout(t) }, [inline])
  const l = levelKey(scope)
  const msg = dir === 'share' ? B.add.messageMine(name, l, linkFor(code)) : B.add.messageTheirs(name, linkFor(code))
  const waiting = (): Waiting => ({ id: `w-${code}`, dir, code, at: new Date().toISOString(), scope: dir === 'share' ? scope : undefined, to: name.trim() || undefined })
  const send = () => { onSent(waiting()); void sendLink(msg, linkFor(code), () => toast(B.add.copied)) }
  return (
    <div ref={top} className={cx('col gap-12 pb-add', inline && 'inline')}>
      <div className="col gap-4">
        <Field label={B.add.name} value={name} onChange={setName} />
        <span className="t-bs c-muted pp-field-help">{B.add.nameHelp}</span>
      </div>
      <div className="pp-levels" role="radiogroup" aria-label={B.add.sheet}>
        {(['share', 'ask'] as const).map((d) => (
          <button key={d} type="button" role="radio" aria-checked={dir === d} className="pp-level" onClick={() => { haptic('tick'); setDir(d) }}>
            <span className="radio" aria-hidden />
            <span className="pp-row-text">
              <span className="pp-row-title pp-clamp2">{d === 'share' ? B.add.toSeeMine(name) : B.add.toSeeTheirs(name)}</span>
              <span className="pp-row-sub">{d === 'share' ? B.add.toSeeMineLine : B.add.toSeeTheirsLine}</span>
            </span>
          </button>
        ))}
      </div>
      {/* One slot for "what they see" or "they choose", so nothing below moves when you switch. */}
      <div className="pb-slot">
        {dir === 'share' ? (
          <div className="col gap-8">
            <span className="t-ls c-muted">{B.add.whatTheySee}</span>
            <Seg<Level | 'custom'> full value={l === 'custom' ? 'custom' : l} onChange={(v) => { if (v !== 'custom') { haptic('tick'); setScope({ ...LEVELS[v], blocks: scope.blocks }) } }}
              items={[{ value: 'all', label: 'All' }, { value: 'categories', label: 'Categories' }, { value: 'score', label: 'Score only' }]} />
            <button type="button" className="pb-textbtn" onClick={() => setParts(true)}>{l === 'custom' ? B.levels.custom[0] : B.levels.pickParts}</button>
          </div>
        ) : <p className="t-bm c-muted pp-note">{B.add.theyChoose(name)}</p>}
      </div>
      <Bubble text={msg} code={code} />
      <div className="pp-send">
        <Btn kind="tonal" icon="copy" onClick={() => { void navigator.clipboard?.writeText(msg).catch(() => {}); onSent(waiting()); toast(B.add.copied) }}>{B.add.copy}</Btn>
        <Btn icon="open" onClick={send}>{B.add.send(name)}</Btn>
      </div>
      <button type="button" className="pb-textbtn center" onClick={onCode}>{B.add.haveCode}</button>
      {parts && (
        <Dialog title={B.add.whatTheySee} onClose={() => setParts(false)}>
          <LevelPicker value={scope} onChange={setScope} copy={B.levels} label={B.add.whatTheySee} open />
          <SwitchRow title={B.add.blocks} on={scope.blocks} onChange={(blocks) => setScope({ ...scope, blocks })} />
          <p className="t-bm c-muted pp-note">{B.add.includes}</p>
        </Dialog>
      )}
    </div>
  )
}

/** Someone's link, at the top of what's new. Asking to see you: choose what they see right here. */
function IncomingCard({ inc, accept, dismiss }: { inc: Incoming; accept: (inc: Incoming, scope?: PScope) => void; dismiss: () => void }) {
  const [scope, setScope] = useState<PScope>(scopeOf('categories'))
  const share = inc.dir === 'share'
  const l = levelKey(scope)
  return (
    <section className="pp-card need pp-enter">
      <div className="pp-card-head"><Avatar name={inc.from} />
        <span className="pp-row-text">
          <span className="pp-row-title pp-clamp2">{share ? B.incoming.shareTitle(inc.from) : B.incoming.askTitle(inc.from)}</span>
          <span className="pp-row-sub">{share ? B.incoming.shareLine(levelKey({ ...scopeOf('categories'), ...inc.scope })) : B.incoming.askLine}</span>
        </span>
      </div>
      {!share && (
        <Seg<Level | 'custom'> full value={l} onChange={(v) => { if (v !== 'custom') { haptic('tick'); setScope({ ...LEVELS[v], blocks: scope.blocks }) } }}
          items={[{ value: 'all', label: 'All' }, { value: 'categories', label: 'Categories' }, { value: 'score', label: 'Score only' }]} />
      )}
      <div className="pp-card-actions">
        <Btn kind="outlined" onClick={dismiss}>{B.incoming.notNow}</Btn>
        <Btn onClick={() => accept(inc, share ? undefined : scope)}>{share ? B.incoming.accept : B.incoming.shareMine}</Btn>
      </div>
    </section>
  )
}

/** What someone sees, from a menu that opens on the row you tapped. */
function LevelMenu({ at, p, onClose, set, parts, stop }: { at: DOMRect; p: Person; onClose: () => void; set: (s: PScope) => void; parts: () => void; stop: () => void }) {
  useEsc(onClose)
  const box = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null)
  useLayoutEffect(() => {
    const h = box.current?.offsetHeight ?? 0
    const below = at.bottom + 4
    const top = below + h > window.innerHeight - 8 ? Math.max(8, at.top - h - 4) : below
    setPos({ top, right: Math.max(8, window.innerWidth - at.right) })
    box.current?.querySelector<HTMLElement>('[aria-checked="true"], [role^="menuitem"]')?.focus()
  }, [at])
  const scope = p.seesMe!.scope
  const l = levelKey(scope)
  const pickLevel = (v: Level) => { haptic('tick'); set({ ...LEVELS[v], blocks: scope.blocks }); onClose() }
  return createPortal(
    <div className="pb-menu-scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} className="menu pb-menu" role="menu" aria-label={B.menu.title(p.name)} style={pos ? { top: pos.top, right: pos.right } : { visibility: 'hidden' }}>
        <div className="menu-label">{B.menu.title(p.name)}</div>
        {(Object.keys(B.levels.levels) as Level[]).map((v) => (
          <button key={v} type="button" role="menuitemradio" aria-checked={l === v} className="menu-item" onClick={() => pickLevel(v)}>
            <span className="text grow"><span>{B.levels.levels[v][0]}</span><span className="sub">{B.levels.levels[v][1]}</span></span>
            {l === v && <Icon name="check" />}
          </button>
        ))}
        <button type="button" role="menuitem" className="menu-item" onClick={parts}><span className="grow">{l === 'custom' ? `${B.levels.custom[0]}…` : B.menu.pickParts}</span>{l === 'custom' && <Icon name="check" />}</button>
        <button type="button" role="menuitemcheckbox" aria-checked={scope.blocks} className="menu-item" onClick={() => { haptic('tick'); set({ ...scope, blocks: !scope.blocks }) }}>
          <span className="grow">{B.menu.blocks}</span><Icon name={scope.blocks ? 'checkBox' : 'checkBoxOff'} />
        </button>
        <hr className="pb-menu-sep" />
        <button type="button" role="menuitem" className="menu-item danger" onClick={stop}><span className="grow">{B.menu.stop}</span></button>
      </div>
    </div>,
    document.body,
  )
}

/** The message a waiting request was sent with, to send it again. */
const messageFor = (w: Waiting) =>
  w.dir === 'share' ? B.add.messageMine(w.to ?? '', levelKey(w.scope ?? scopeOf('categories')), linkFor(w.code)) : B.add.messageTheirs(w.to ?? '', linkFor(w.code))

/** A code or a pasted link: checked as soon as it's complete, no Continue. */
function CodeEntry({ own, found }: { own: Waiting[]; found: (inc: Incoming | 'dead') => void }) {
  const { toast } = useStore()
  const [v, setV] = useState('')
  const wrap = useRef<HTMLDivElement>(null)
  // The keyboard opens at once: after the sheet has moved focus to its title.
  useEffect(() => { const t = window.setTimeout(() => wrap.current?.querySelector('input')?.focus(), 60); return () => window.clearTimeout(t) }, [])
  const [state, setState] = useState<'idle' | 'checking' | 'wrong' | 'own'>('idle')
  const code = v.trim().split('/').pop()!.toUpperCase().replace(/[^A-Z0-9]/g, '')
  useEffect(() => {
    if (code.length < 6) { setState('idle'); return }
    setState('checking')
    const t = window.setTimeout(() => {
      if (own.some((w) => w.code === code)) setState('own')
      else if (code.startsWith('Z')) setState('wrong')
      else found({ code, from: 'Robin', dir: code.charCodeAt(0) % 2 ? 'share' : 'ask', scope: scopeOf('categories') })
    }, 500)
    return () => window.clearTimeout(t)
  }, [code]) // eslint-disable-line react-hooks/exhaustive-deps
  const mine = own.find((w) => w.code === code)
  const msg = state === 'checking' ? B.code.checking : state === 'wrong' ? B.code.wrong : state === 'own' ? B.code.own(mine?.to) : B.code.hint
  return (
    <div className="col gap-8 pp-code-entry" ref={wrap}>
      <Field label={B.code.field} value={v} onChange={setV} mono error={state === 'wrong'} />
      <span className={cx('t-bs pp-field-help', state === 'wrong' ? 'c-error' : 'c-muted')} aria-live="polite">{msg}</span>
      {state === 'own' && mine && (
        <div className="pp-send pp-enter">
          <Btn icon="share" onClick={() => void sendLink(messageFor(mine), linkFor(mine.code), () => toast(B.add.copied))}>{B.waiting.resend}</Btn>
        </div>
      )}
    </div>
  )
}
