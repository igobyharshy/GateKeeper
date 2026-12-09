// Partners: the people who keep you honest. A partner sees your dashboard as you do, as much of it
// as you choose for them (Build 29): everything, your categories, or only your score, or switch each
// part yourself. Consent is built in: an invite does nothing until the other person accepts, and
// either side can stop at any time.
import { useEffect, useState } from 'react'
import { PartnerAsks, PartnerBlocks } from '../asks'
import { Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom'
import { useStore } from '../store'
import { LEVELS, fullScope, inviteLink, levelOf, scopeLabel, seesLine, shareApi, useShares, type Level, type Share } from '../share'
import { FULL_SCOPE, PartnerLens, type Scope } from '../lens'
import { DashboardPage } from './Dashboard'
import { Icon } from '../ui/Icon'
import { MoreMenu } from '../ui/Menu'
import { Btn, Dialog, Empty, Fab, Field, IBtn, Seg, Switch, TopBar, cx, useBack, useNarrow } from '../ui/kit'
import type { IconName } from '../ui/Icon'
import { PartnersPhone } from './partners/PartnersPhone'
import { JoinPhone } from './partners/JoinPhone'

const initial = (name: string | null) => (name?.trim()[0] ?? '?').toUpperCase()
const since = (s: Share) => new Date(s.accepted_at ?? s.created_at).toLocaleDateString([], { day: 'numeric', month: 'short' })

// What a partner sees ------------------------------------------------------------------------

const PARTS: { k: keyof Scope; label: string; icon: IconName; needsApps?: boolean }[] = [
  { k: 'apps', label: 'Apps and sites', icon: 'apps' },
  { k: 'titles', label: 'Titles, videos and channels', icon: 'label', needsApps: true },
  { k: 'addresses', label: 'Page addresses', icon: 'link', needsApps: true },
  { k: 'categories', label: 'Category names', icon: 'category' },
  { k: 'timeline', label: 'Timeline', icon: 'timeline' },
  { k: 'devices', label: 'Device names', icon: 'devices' },
]

/** A level in one tap, or each part on its own. Titles and addresses go with apps. */
function ScopeEditor({ value, onChange }: { value: Scope; onChange: (s: Scope) => void }) {
  const level = levelOf(value)
  const set = (k: keyof Scope, on: boolean) => {
    const next = { ...value, [k]: on }
    if (k === 'apps' && !on) { next.titles = false; next.addresses = false }
    onChange(next)
  }
  return (
    <div className="scope-ed">
      <Seg<Level | 'custom'> value={level ?? 'custom'} onChange={(l) => l !== 'custom' && onChange(LEVELS[l])}
        items={[{ value: 'all', label: 'Everything' }, { value: 'categories', label: 'Categories' }, { value: 'score', label: 'Score only' }]} />
      <div className="rows flat">
        {PARTS.map(({ k, label, icon, needsApps }) => (
          <label key={k} className={cx('r scope-r', needsApps && 'sub', needsApps && !value.apps && 'off')}>
            <Icon name={icon} size={20} className="c-muted" />
            <span className="t-bl grow">{label}</span>
            <Switch on={value[k] && (!needsApps || value.apps)} disabled={needsApps && !value.apps} label={label} onChange={(on) => set(k, on)} />
          </label>
        ))}
      </div>
    </div>
  )
}

/** Changing what someone who sees you can see: saved as you switch. */
function ScopeLive({ s, onSaved }: { s: Share; onSaved: () => void }) {
  const { toast } = useStore()
  const [v, setV] = useState(() => fullScope(s.scope))
  const change = async (next: Scope) => {
    const before = v
    setV(next)
    try { await shareApi.setScope(s.id, next); onSaved() } catch (e) { setV(before); toast(String((e as Error).message)) }
  }
  return <ScopeEditor value={v} onChange={change} />
}

export function PartnersDesktop() {
  const { toast } = useStore()
  const nav = useNavigate()
  const { shares, error, reload } = useShares()
  const [inviting, setInviting] = useState(false)
  const [joining, setJoining] = useState(false)
  const [ending, setEnding] = useState<Share | null>(null)
  // What a partner sees: opens under their row on a computer, in a sheet on a phone.
  const [scoping, setScoping] = useState<string | null>(null)
  const phone = useNarrow()
  const iSee = (shares ?? []).filter((s) => s.role === 'viewer')
  const seeMe = (shares ?? []).filter((s) => s.role === 'owner')

  const end = async (s: Share) => {
    try { await shareApi.end(s.id); toast(s.status === 'pending' ? 'Invite cancelled' : 'Stopped'); await reload() } catch (e) { toast(String((e as Error).message)) }
    setEnding(null)
  }
  const canScope = (s: Share) => s.role === 'owner'
  const open = (s: Share) => (canScope(s) ? setScoping(scoping === s.id ? null : s.id) : nav(`/partners/${s.id}`))
  const row = (s: Share) => {
    const sees = fullScope(s.scope)
    const isOpen = scoping === s.id
    return (
      <div key={s.id} className={cx('share-item', isOpen && !phone && 'open')}>
        <div className="share-row">
          <button type="button" className="share-main state" disabled={s.status === 'pending' && !canScope(s)} onClick={() => open(s)} aria-expanded={canScope(s) ? isOpen : undefined}>
            <span className={cx('pav', s.status === 'pending' && 'wait')}>{s.status === 'pending' ? <Icon name="clock" size={18} /> : initial(s.partner)}</span>
            <span className="text">
              <span className="t-bl">{s.status === 'pending' ? 'Invite sent' : s.partner}</span>
              <span className="t-bs c-muted">
                {s.status === 'pending' ? 'Waiting for them to accept' : `Since ${since(s)}`}
                {canScope(s) && <> · <span className="sees">{seesLine(sees)}</span></>}
              </span>
            </span>
            {canScope(s) && <Icon name={phone ? 'chevRight' : isOpen ? 'chevUp' : 'chevDown'} className="c-faint" />}
          </button>
          {s.status === 'pending' ? <InviteBits s={s} onCancel={() => end(s)} /> : (
            <MoreMenu label="More">
              {canScope(s) && <button type="button" className="menu-item" onClick={() => setScoping(s.id)}><Icon name="visibility" />What they see</button>}
              <button type="button" className="menu-item" onClick={() => setEnding(s)}><Icon name="close" />{s.role === 'owner' ? 'Stop sharing' : 'Stop seeing'}</button>
            </MoreMenu>
          )}
          {s.role === 'viewer' && s.status === 'active' && <Icon name="chevRight" className="c-faint" />}
        </div>
        {isOpen && !phone && <div className="share-scope"><ScopeLive s={s} onSaved={reload} /></div>}
      </div>
    )
  }
  const scoped = phone ? (shares ?? []).find((s) => s.id === scoping) : undefined

  return (
    <>
      {phone ? (
        <>
          <TopBar title="Partners" actions={<Btn kind="text" onClick={() => setJoining(true)}>Enter a code</Btn>} />
          {/* An empty list offers its own Invite: one create action per page. */}
          {!!shares?.length && <Fab icon="add" label="Invite" onClick={() => setInviting(true)} />}
        </>
      ) : (
        <div className="page-head v2">
          <div className="title"><h1 className="t-hl">Partners</h1></div>
          <div className="actions">
            <Btn kind="text" onClick={() => setJoining(true)}>Enter a code</Btn>
            <Btn icon="add" onClick={() => setInviting(true)}>Invite</Btn>
          </div>
        </div>
      )}
      {error && <div className="notice"><Icon name="warn" /><span className="t-bm">Couldn't load: {error}</span></div>}
      <div style={{ maxWidth: 820 }}><PartnerAsks /><PartnerBlocks /></div>
      {!shares && !error ? <div className="skeleton" style={{ height: 160, maxWidth: 820 }} />
        : shares && !shares.length ? (
          <div className="card pad"><Empty icon="group" title="No partners yet" body="Share your days with someone who keeps you honest, or ask to see theirs."
            action={<Btn icon="add" onClick={() => setInviting(true)} style={{ marginTop: 12 }}>Invite</Btn>} /></div>
        ) : (
          <div className="col gap-16" style={{ maxWidth: 820 }}>
            {iSee.length > 0 && <section className="set-card"><h3 className="t-tm">You see</h3><div className="rows flat">{iSee.map(row)}</div></section>}
            {seeMe.length > 0 && <section className="set-card"><h3 className="t-tm">See you</h3><div className="rows flat">{seeMe.map(row)}</div></section>}
          </div>
        )}
      {inviting && <InviteDialog onClose={() => setInviting(false)} onDone={reload} />}
      {joining && <JoinDialog onClose={() => setJoining(false)} />}
      {scoped && (
        <Dialog title={`What ${scoped.partner ?? 'they'} see${scoped.partner ? 's' : ''}`} close onClose={() => setScoping(null)}>
          <ScopeLive s={scoped} onSaved={reload} />
        </Dialog>
      )}
      {ending && (
        <Dialog title={ending.role === 'owner' ? `Stop sharing with ${ending.partner}?` : `Stop seeing ${ending.partner}?`} onClose={() => setEnding(null)}
          actions={<><Btn kind="text" onClick={() => setEnding(null)}>Keep</Btn><Btn onClick={() => end(ending)}>{ending.role === 'owner' ? 'Stop sharing' : 'Stop seeing'}</Btn></>}>
          <span className="t-bm">{ending.role === 'owner' ? 'They won’t see your days any more.' : 'They’ll need to invite you again.'}</span>
        </Dialog>
      )}
    </>
  )
}

/** Phones get their own page (pages/partners/); computers keep this one. */
export const PartnersPage = () => (useNarrow() ? <PartnersPhone /> : <PartnersDesktop />)
export const JoinPage = () => (useNarrow() ? <JoinPhone /> : <JoinDesktop />)

/** Copy link and cancel, for an invite nobody has answered yet. */
function InviteBits({ s, onCancel }: { s: Share; onCancel: () => void }) {
  const { toast } = useStore()
  return (
    <span className="row gap-4">
      {s.code && <Btn kind="text" icon="copy" onClick={() => { void navigator.clipboard?.writeText(inviteLink(s.code!)); toast('Link copied') }}>{s.code}</Btn>}
      <IBtn icon="close" label="Cancel invite" onClick={onCancel} />
    </span>
  )
}

/** Which way the invite goes, then its link. */
function InviteDialog({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { toast } = useStore()
  const [kind, setKind] = useState<'give' | 'ask'>('give')
  const [scope, setScope] = useState<Scope>(FULL_SCOPE)
  const [made, setMade] = useState<{ code: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const make = async () => {
    setBusy(true)
    try { setMade(await shareApi.invite(kind, kind === 'give' ? scope : undefined)); onDone() } catch (e) { toast(String((e as Error).message)) }
    setBusy(false)
  }
  const link = made ? inviteLink(made.code) : ''
  return (
    <Dialog title="Invite a partner" onClose={onClose} width={480}
      actions={made ? <Btn onClick={onClose}>Done</Btn> : <><Btn kind="text" onClick={onClose}>Cancel</Btn><Btn onClick={make} disabled={busy}>Create link</Btn></>}>
      {!made ? (
        <div className="col gap-16">
          <div className="sort-list" role="radiogroup">
            {([['give', 'They see my days', 'visibility'], ['ask', 'I see their days', 'group']] as const).map(([k, label, icon]) => (
              <button key={k} type="button" role="radio" aria-checked={kind === k} className={cx('sort-row state', kind === k && 'on')} onClick={() => setKind(k)}>
                <Icon name={icon} size={20} /><span className="grow">{label}</span>{kind === k && <Icon name="check" size={18} />}
              </button>
            ))}
          </div>
          {kind === 'give' && <div className="col gap-8"><span className="t-ls c-muted">What they see</span><ScopeEditor value={scope} onChange={setScope} /></div>}
        </div>
      ) : (
        <div className="col gap-12">
          <div className="share-link"><Icon name="link" size={18} /><span className="ellipsis grow t-bm">{link}</span>
            <Btn kind="tonal" icon="copy" onClick={() => { void navigator.clipboard?.writeText(link); toast('Link copied') }}>Copy</Btn></div>
          <span className="t-bs c-muted">Or the code <b className="t-num">{made.code}</b>. Works once, for 14 days.</span>
        </div>
      )}
    </Dialog>
  )
}

function JoinDialog({ onClose }: { onClose: () => void }) {
  const nav = useNavigate()
  const [code, setCode] = useState('')
  const go = () => { const c = code.trim().split('/').pop()!.toUpperCase(); if (c) nav(`/join/${c}`) }
  return (
    <Dialog title="Enter a code" onClose={onClose} width={400} actions={<><Btn kind="text" onClick={onClose}>Cancel</Btn><Btn onClick={go} disabled={code.trim().length < 6}>Continue</Btn></>}>
      <Field label="Code or link" value={code} onChange={setCode} autoFocus onKeyDown={(e) => e.key === 'Enter' && code.trim().length >= 6 && go()} />
    </Dialog>
  )
}

/** /join/:code: what the invite is, and accept or decline. Accepting is the consent. */
export function JoinDesktop() {
  const { code = '' } = useParams()
  const nav = useNavigate()
  const { toast } = useStore()
  const [info, setInfo] = useState<{ kind: 'give' | 'ask'; from: string; mine: boolean; scope?: Partial<Scope> } | null>(null)
  const [scope, setScope] = useState<Scope>(FULL_SCOPE)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const phone = useNarrow()
  const toPartners = useBack('/partners')
  useEffect(() => { shareApi.peek(code).then(setInfo).catch((e) => setErr(String(e.message))) }, [code])
  const accept = async () => {
    setBusy(true)
    try {
      const r = await shareApi.accept(code, info?.kind === 'ask' ? scope : undefined)
      toast(info?.kind === 'give' ? `You can see ${info.from}’s days` : `${info?.from} can see your days`)
      nav(info?.kind === 'give' ? `/partners/${r.id}` : '/partners', { replace: true })
    } catch (e) { toast(String((e as Error).message)); setBusy(false) }
  }
  const back = <Btn kind="tonal" onClick={() => nav('/partners')}>Back</Btn>
  return (
    <>
    {phone && <TopBar title="Invite" back={toPartners} />}
    <div className="col gap-16 join" style={{ width: '100%', maxWidth: 520, margin: phone ? 0 : '40px auto 0' }}>
      <div className="set-card">
        {err ? <Empty icon="warn" title={err} action={back} />
          : !info ? <div className="skeleton" style={{ height: 120 }} />
            : info.mine ? <Empty icon="group" title="This is your own invite" body="Send the link to your partner." action={back} />
              : (
                <>
                  <div className="row gap-12"><span className="pav big">{initial(info.from)}</span>
                    <span className="t-tl">{info.kind === 'give' ? `${info.from} wants to share their days with you` : `${info.from} asks to see your days`}</span></div>
                  {info.kind === 'give' ? <span className="t-bm c-muted">You’ll see {scopeLabel(fullScope(info.scope)) === 'Everything' ? 'their dashboard' : `their dashboard (${scopeLabel(fullScope(info.scope)).toLowerCase()})`}.</span> : (
                    <div className="col gap-8"><span className="t-ls c-muted">What they see</span><ScopeEditor value={scope} onChange={setScope} />
                      <span className="t-bs c-muted">You can change this or stop any time.</span></div>
                  )}
                  <div className="row gap-8"><span className="spacer" /><Btn kind="text" onClick={() => nav('/partners')}>Not now</Btn><Btn onClick={accept} disabled={busy}>{info.kind === 'give' ? 'Accept' : 'Share my days'}</Btn></div>
                </>
              )}
      </div>
    </div>
    </>
  )
}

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
      <>{bar}<div className="card pad"><Empty icon="group" title="Not shared with you any more" action={<Btn kind="tonal" onClick={() => nav('/partners')}>Back</Btn>} /></div></>
    ) : <>{bar}<div className="skeleton" style={{ height: 156 }} /><div className="skeleton" style={{ height: 220 }} /></>}>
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
