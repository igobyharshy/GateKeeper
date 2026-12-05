// Shareables: the people who can see how your days go, and the people whose days you can see.
// Accountability, not surveillance: you share by inviting or by accepting, you choose what's shown,
// and either side can stop at any time. A partner's days open in the same design as your own.
import { useEffect, useMemo, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { useStore } from '../store'
import { addKey, dayLabel, daysInMonth, monthLabel, monthStart, parseIso, todayKey } from '../data'
import { DEFAULT_SCOPE, inviteLink, shareApi, useShares, type PartnerDay, type Scope, type Share } from '../share'
import { bandOf, fmtDuration, levelFor, starsFor } from '../../../shared/stats'
import { WORTH } from '../activity/worth'
import { Icon } from '../ui/Icon'
import { MoreMenu } from '../ui/Menu'
import { Btn, Dialog, Empty, Field, IBtn, Seg, Stars, Switch, cx } from '../ui/kit'

const initial = (name: string | null) => (name?.trim()[0] ?? '?').toUpperCase()
const ago = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000))
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`
}

const SCOPES: { key: keyof Scope; label: string; hint: string }[] = [
  { key: 'categories', label: 'Categories', hint: 'The names you gave them, and how long' },
  { key: 'hours', label: 'Hours of the day', hint: 'When the time went' },
  { key: 'apps', label: 'Apps and sites', hint: 'Names of the top ones. Never titles or addresses' },
]

function ScopeSwitches({ scope, onChange, disabled }: { scope: Scope; onChange: (s: Scope) => void; disabled?: boolean }) {
  return (
    <div className="share-scope">
      <div className="set-row"><div className="text"><span className="t-bl">Totals and stars</span><span className="t-bs c-muted">Always shown</span></div><Switch on label="Totals and stars" disabled onChange={() => {}} /></div>
      {SCOPES.map((o) => (
        <div className="set-row" key={o.key}>
          <div className="text"><span className="t-bl">{o.label}</span><span className="t-bs c-muted">{o.hint}</span></div>
          <Switch on={scope[o.key]} label={o.label} disabled={disabled} onChange={(v) => onChange({ ...scope, [o.key]: v })} />
        </div>
      ))}
    </div>
  )
}

// The list ------------------------------------------------------------------------------------

export function ShareablesPage() {
  const { toast } = useStore()
  const nav = useNavigate()
  const { shares, error, reload } = useShares()
  const [inviting, setInviting] = useState<'give' | 'ask' | null>(null)
  const [joining, setJoining] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const [ending, setEnding] = useState<Share | null>(null)
  const seesMe = (shares ?? []).filter((s) => s.role === 'owner')
  const iSee = (shares ?? []).filter((s) => s.role === 'viewer')

  const end = async (s: Share) => {
    try { await shareApi.end(s.id); toast(s.status === 'pending' ? 'Invite cancelled' : 'Stopped'); await reload() } catch (e) { toast(String((e as Error).message)) }
    setEnding(null)
  }
  const setScope = async (s: Share, scope: Scope) => {
    try { await shareApi.setScope(s.id, scope); await reload() } catch (e) { toast(String((e as Error).message)) }
  }

  return (
    <>
      <div className="page-head v2">
        <div className="title"><h1 className="t-hl">Shareables</h1></div>
        <div className="actions">
          <Btn kind="text" onClick={() => setJoining(true)}>Join with a code</Btn>
          <Btn kind="tonal" icon="add" onClick={() => setInviting('ask')}>See someone’s days</Btn>
          <Btn icon="add" onClick={() => setInviting('give')}>Share my days</Btn>
        </div>
      </div>
      {error && <div className="notice"><Icon name="warn" /><span className="t-bm">Couldn't load: {error}</span></div>}
      {shares && !shares.length && !error ? (
        <div className="card pad"><Empty icon="group" title="Nobody yet" body="Invite someone to see your days, or ask to see theirs." /></div>
      ) : (
        <div className="col gap-16" style={{ maxWidth: 820 }}>
          {iSee.length > 0 && (
            <section className="set-card">
              <h3 className="t-tm">You see</h3>
              <div className="rows flat">
                {iSee.map((s) => (
                  <div key={s.id} className="share-row">
                    <button type="button" className="share-main state" disabled={s.status === 'pending'} onClick={() => nav(`/shareables/${s.id}`)}>
                      <span className="pav">{s.status === 'pending' ? <Icon name="clock" size={18} /> : initial(s.partner)}</span>
                      <span className="text"><span className="t-bl">{s.partner ?? 'Waiting for them'}</span>
                        <span className="t-bs c-muted">{s.status === 'pending' ? 'Waiting for them to accept' : `Since ${new Date(s.accepted_at ?? s.created_at).toLocaleDateString([], { day: 'numeric', month: 'short' })}`}</span></span>
                    </button>
                    {s.status === 'pending' ? <InviteBits s={s} onCancel={() => end(s)} /> : (
                      <MoreMenu label="More"><button type="button" className="menu-item" onClick={() => setEnding(s)}><Icon name="close" />Stop seeing</button></MoreMenu>
                    )}
                    {s.status === 'active' && <Icon name="chevRight" className="c-faint" />}
                  </div>
                ))}
              </div>
            </section>
          )}
          {seesMe.length > 0 && (
            <section className="set-card">
              <h3 className="t-tm">See you</h3>
              <div className="rows flat">
                {seesMe.map((s) => (
                  <div key={s.id} className="col">
                    <div className="share-row">
                      <button type="button" className="share-main state" disabled={s.status === 'pending'} onClick={() => setOpen(open === s.id ? null : s.id)} aria-expanded={open === s.id}>
                        <span className="pav">{s.status === 'pending' ? <Icon name="clock" size={18} /> : initial(s.partner)}</span>
                        <span className="text"><span className="t-bl">{s.partner ?? 'Waiting for them'}</span>
                          <span className="t-bs c-muted">{s.status === 'pending' ? 'Waiting for them to accept' : SCOPES.filter((o) => s.scope[o.key]).map((o) => o.label).join(' · ') || 'Totals only'}</span></span>
                      </button>
                      {s.status === 'pending' ? <InviteBits s={s} onCancel={() => end(s)} /> : <Icon name={open === s.id ? 'chevUp' : 'chevDown'} className="c-faint" />}
                    </div>
                    {open === s.id && s.status === 'active' && (
                      <div className="share-open">
                        <ScopeSwitches scope={s.scope} onChange={(sc) => setScope(s, sc)} />
                        <div className="row"><span className="spacer" /><Btn kind="tonal" icon="close" onClick={() => setEnding(s)}>Stop sharing</Btn></div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
      {inviting && <InviteDialog kind={inviting} onClose={() => setInviting(null)} onDone={reload} />}
      {joining && <JoinDialog onClose={() => setJoining(false)} />}
      {ending && (
        <Dialog title={ending.role === 'owner' ? `Stop sharing with ${ending.partner}?` : `Stop seeing ${ending.partner}?`} onClose={() => setEnding(null)}
          actions={<><Btn kind="text" onClick={() => setEnding(null)}>Keep</Btn><Btn onClick={() => end(ending)}>{ending.role === 'owner' ? 'Stop sharing' : 'Stop seeing'}</Btn></>}>
          <span className="t-bm">{ending.role === 'owner' ? 'They won’t see your days any more.' : 'You won’t see their days any more. They’ll need to invite you again.'}</span>
        </Dialog>
      )}
    </>
  )
}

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

/** Share mine (give) or ask to see theirs (ask): makes an invite and shows its link. */
function InviteDialog({ kind, onClose, onDone }: { kind: 'give' | 'ask'; onClose: () => void; onDone: () => void }) {
  const { toast } = useStore()
  const [scope, setScope] = useState<Scope>(DEFAULT_SCOPE)
  const [made, setMade] = useState<{ code: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const make = async () => {
    setBusy(true)
    try { setMade(await shareApi.invite(kind, kind === 'give' ? scope : undefined)); onDone() } catch (e) { toast(String((e as Error).message)) }
    setBusy(false)
  }
  const link = made ? inviteLink(made.code) : ''
  return (
    <Dialog title={kind === 'give' ? 'Share my days' : 'See someone’s days'} onClose={onClose} width={480}
      actions={made ? <Btn onClick={onClose}>Done</Btn> : <><Btn kind="text" onClick={onClose}>Cancel</Btn><Btn onClick={make} disabled={busy}>Create invite</Btn></>}>
      {!made ? (
        kind === 'give' ? <ScopeSwitches scope={scope} onChange={setScope} />
          : <span className="t-bm c-muted">They choose what you see when they accept.</span>
      ) : (
        <div className="col gap-12">
          <div className="share-link"><Icon name="link" size={18} /><span className="ellipsis grow t-bm">{link}</span>
            <Btn kind="tonal" icon="copy" onClick={() => { void navigator.clipboard?.writeText(link); toast('Link copied') }}>Copy</Btn></div>
          <span className="t-bs c-muted">Or give them the code <b className="t-num">{made.code}</b>. It works for 14 days, once.</span>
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
    <Dialog title="Join with a code" onClose={onClose} width={400} actions={<><Btn kind="text" onClick={onClose}>Cancel</Btn><Btn onClick={go} disabled={code.trim().length < 6}>Continue</Btn></>}>
      <Field label="Code or link" value={code} onChange={setCode} autoFocus onKeyDown={(e) => e.key === 'Enter' && code.trim().length >= 6 && go()} />
    </Dialog>
  )
}

// An invite link ------------------------------------------------------------------------------

/** /join/:code: what the invite is, and accept or decline. Accepting is the consent. */
export function JoinPage() {
  const { code = '' } = useParams()
  const nav = useNavigate()
  const { toast } = useStore()
  const [info, setInfo] = useState<{ kind: 'give' | 'ask'; from: string; scope: Scope; mine: boolean } | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [scope, setScope] = useState<Scope>(DEFAULT_SCOPE)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    shareApi.peek(code).then((i) => { setInfo(i); setScope(i.scope) }).catch((e) => setErr(String(e.message)))
  }, [code])
  const accept = async () => {
    setBusy(true)
    try {
      const r = await shareApi.accept(code, info?.kind === 'ask' ? scope : undefined)
      toast('Done')
      nav(info?.kind === 'give' ? `/shareables/${r.id}` : '/shareables', { replace: true })
    } catch (e) { toast(String((e as Error).message)); setBusy(false) }
  }
  return (
    <div className="col gap-16" style={{ width: '100%', maxWidth: 520, margin: '40px auto 0' }}>
      <div className="set-card">
        {err ? (
          <Empty icon="warn" title={err} action={<Btn kind="tonal" onClick={() => nav('/shareables')}>Back</Btn>} />
        ) : !info ? <div className="skeleton" style={{ height: 120 }} /> : info.mine ? (
          <Empty icon="group" title="This is your own invite" body="Send the link to the person you want to share with." action={<Btn kind="tonal" onClick={() => nav('/shareables')}>Back</Btn>} />
        ) : (
          <>
            <div className="row gap-12"><span className="pav big">{initial(info.from)}</span>
              <div className="col"><span className="t-tl">{info.kind === 'give' ? `${info.from} wants to share their days with you` : `${info.from} asks to see your days`}</span></div></div>
            {info.kind === 'give'
              ? <span className="t-bm c-muted">You’ll see: totals and stars{SCOPES.filter((o) => info.scope[o.key]).map((o) => `, ${o.label.toLowerCase()}`).join('')}.</span>
              : <><span className="t-bm c-muted">Choose what they see. You can change it or stop whenever you like.</span><ScopeSwitches scope={scope} onChange={setScope} /></>}
            <div className="row gap-8"><span className="spacer" /><Btn kind="text" onClick={() => nav('/shareables')}>Not now</Btn><Btn onClick={accept} disabled={busy}>{info.kind === 'give' ? 'Accept' : 'Share my days'}</Btn></div>
          </>
        )}
      </div>
    </div>
  )
}

// A partner's days ----------------------------------------------------------------------------

type Span = 'day' | 'week' | 'month'

export function PartnerPage({ span }: { span: Span }) {
  const { id = '', key = '' } = useParams()
  const nav = useNavigate()
  const { settings } = useStore()
  const { shares, reload } = useShares()
  const today = todayKey(settings?.day_start_minute ?? 0)
  const share = shares?.find((s) => s.id === id && s.role === 'viewer' && s.status === 'active')
  const k = key.length === 7 ? `${key}-01` : key || today
  const last = span === 'week' ? (k > today ? today : k) : span === 'month' ? addKey(monthStart(k), daysInMonth(k) - 1) : k
  const start = span === 'week' ? addKey(last, -6) : span === 'month' ? monthStart(k) : k
  const to = last > today ? today : last
  const [days, setDays] = useState<PartnerDay[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => {
    if (!share) return
    let alive = true
    setDays(null)
    shareApi.days(id, start, to).then((d) => alive && setDays(d)).catch((e) => alive && setErr(String(e.message)))
    return () => { alive = false }
  }, [id, start, to, share?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { void reload() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  if (shares && !share) return <Navigate to="/shareables" replace />

  const base = `/shareables/${id}`
  const go = (s: Span, d: string) => nav(s === 'day' ? (d >= today ? base : `${base}/day/${d}`) : s === 'week' ? (d >= today ? `${base}/week` : `${base}/week/${d}`) : d.slice(0, 7) >= today.slice(0, 7) ? `${base}/month` : `${base}/month/${d.slice(0, 7)}`)
  const isNow = start <= today && today <= last
  const title = share?.partner ?? ''
  const periodTitle = span === 'day' ? dayLabel(start, today) : span === 'week' ? (last === today ? 'Last 7 days' : `${fmtD(start)} – ${fmtD(last)}`) : monthLabel(start, today)
  const newest = days?.length ? days.reduce((a, d) => (d.updated_at > a ? d.updated_at : a), '') : null

  return (
    <>
      <div className="page-head v2">
        <IBtn icon="back" label="Back" onClick={() => nav('/shareables')} />
        <div className="title">
          <h1 className="t-hl">{title}</h1>
          <span className="t-bm c-muted row gap-8">{periodTitle}{newest && <span className="c-faint">· updated {ago(newest)}</span>}
            {!isNow && <button type="button" className="now-chip state" onClick={() => go(span, today)}>{span === 'week' ? 'Last 7 days' : span === 'month' ? 'This month' : 'Today'}</button>}</span>
        </div>
        <div className="actions">
          <Seg<Span> value={span} onChange={(s) => (s === span && !isNow ? go(s, today) : go(s, last > today ? today : last))}
            items={[{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }]} />
          <div className="daynav">
            <IBtn icon="chevLeft" label="Before" onClick={() => go(span, addKey(start, -1))} />
            <IBtn icon="chevRight" label="After" disabled={isNow} onClick={() => go(span, span === 'day' ? addKey(start, 1) : span === 'week' ? addKey(last, 7) : addKey(last, 1))} />
          </div>
        </div>
      </div>
      {err ? <div className="notice"><Icon name="warn" /><span className="t-bm">Couldn't load: {err}</span></div>
        : !days ? <><div className="skeleton" style={{ height: 156 }} /><div className="skeleton" style={{ height: 220 }} /></>
          : !days.some((d) => d.total_s > 0) ? <div className="card pad"><Empty icon="today" title="Nothing shared for this period" body={span === 'day' && isNow ? `${title}’s days show up here after they use Gatekeeper.` : undefined} /></div>
            : <PartnerBody span={span} days={days} start={start} last={last} today={today} onDay={(d) => go('day', d)} />}
    </>
  )
}

const fmtD = (k: string) => parseIso(k).toLocaleDateString([], { day: 'numeric', month: 'short' })

function PartnerBody({ span, days, start, last, today, onDay }: { span: Span; days: PartnerDay[]; start: string; last: string; today: string; onDay: (k: string) => void }) {
  const tracked = days.filter((d) => d.total_s > 0)
  const per = span === 'day' ? 1 : tracked.length
  const sum = (f: (d: PartnerDay) => number) => days.reduce((a, d) => a + f(d), 0) / per
  const total = sum((d) => d.total_s), good = sum((d) => d.good_s), neutral = sum((d) => d.neutral_s), wasted = sum((d) => d.wasted_s)
  const scored = days.filter((d) => d.score != null)
  const avg = scored.length ? scored.reduce((a, d) => a + d.score!, 0) / scored.length : null
  const stars = avg == null ? null : starsFor(avg)
  const bar = [{ k: 'good', s: good }, { k: 'neutral', s: neutral }, { k: 'wasted', s: wasted }] as const
  const level = span !== 'day' && tracked.filter((d) => d.day < today).length >= 3 && avg != null ? levelFor(avg) : null
  // Categories and apps, summed over the period.
  const cats = useMemo(() => merge(days.flatMap((d) => (d.cats ?? []).map((c) => ({ name: c.name, rating: c.rating, s: c.s })))), [days])
  const apps = useMemo(() => merge(days.flatMap((d) => (d.apps ?? []).map((c) => ({ name: c.label, rating: c.rating, s: c.s })))), [days])
  const hasCats = days.some((d) => d.cats), hasApps = days.some((d) => d.apps), hasHours = span === 'day' && days[0]?.hours
  return (
    <>
      <section className="hero card">
        <div className="hero-top">
          <div className="col">
            <span className="hero-num t-num">{fmtDuration(total)}</span>
            <span className="hero-sub t-bm c-muted">{per > 1 && <span>a day</span>}</span>
          </div>
          <div className="hero-score">
            <Stars n={stars} size={22} />
            {level && <span className="level-chip"><Icon name="trophy" size={16} />{level.name}</span>}
          </div>
        </div>
        <div className="hero-bar" aria-hidden>{bar.filter((b) => b.s > 0).map((b) => <i key={b.k} style={{ flexGrow: b.s / (total || 1), background: WORTH[b.k].color }} />)}</div>
        <div className="hero-legend">
          {bar.map((b) => <span key={b.k} className="cell"><i style={{ background: WORTH[b.k].color }} /><span className="c-muted">{WORTH[b.k].label}</span><b className="t-num">{fmtDuration(b.s)}</b></span>)}
        </div>
      </section>
      {span === 'week' && <section className="card pad"><div className="card-head"><span className="t-tm">Day by day</span></div><PartnerRows days={days} start={start} today={today} onDay={onDay} /></section>}
      {span === 'month' && <section className="card pad"><div className="card-head"><span className="t-tm">Calendar</span></div><PartnerGrid days={days} start={start} n={daysBetween(start, last) + 1} today={today} onDay={onDay} /></section>}
      {hasHours && <section className="card pad"><div className="card-head"><span className="t-tm">When</span></div><Hours hours={days[0].hours!} /></section>}
      {(hasCats || hasApps) && (
        <section className="card pad">
          <div className="share-two">
            {hasCats && <Bars title="Categories" rows={cats} />}
            {hasApps && <Bars title="Apps and sites" rows={apps} />}
          </div>
        </section>
      )}
    </>
  )
}

const daysBetween = (a: string, b: string) => Math.round((parseIso(b).getTime() - parseIso(a).getTime()) / 86_400_000)

function merge(rows: { name: string; rating: number; s: number }[]) {
  const m = new Map<string, { name: string; rating: number; s: number }>()
  for (const r of rows) { const x = m.get(r.name); if (x) x.s += r.s; else m.set(r.name, { ...r }) }
  return [...m.values()].sort((a, b) => b.s - a.s).slice(0, 10)
}

function Bars({ title, rows }: { title: string; rows: { name: string; rating: number; s: number }[] }) {
  const max = rows[0]?.s || 1
  return (
    <div className="col gap-8" style={{ minWidth: 0 }}>
      <span className="t-tm">{title}</span>
      <div className="titles">
        {rows.map((r) => (
          <div key={r.name} className="tt">
            <span className="ellipsis" title={r.name}>{r.name}</span>
            <span className="t-num">{fmtDuration(r.s)}</span>
            <span className="bar"><i style={{ width: `${Math.max(1.5, (r.s / max) * 100)}%`, background: bandOf(r.rating).color }} /></span>
          </div>
        ))}
      </div>
    </div>
  )
}

/** 24 columns, one per hour of their day, each split into well spent / neutral / wasted. */
function Hours({ hours }: { hours: [number, number, number][] }) {
  const first = hours.findIndex((h) => h[0] + h[1] + h[2] > 0)
  const lastI = hours.length - 1 - [...hours].reverse().findIndex((h) => h[0] + h[1] + h[2] > 0)
  const from = Math.max(0, Math.min(first < 0 ? 8 : first, 8)), to = Math.min(23, Math.max(lastI, from + 8))
  const list = hours.slice(from, to + 1)
  return (
    <div className="hrs">
      {list.map((h, i) => {
        const t = h[0] + h[1] + h[2]
        return (
          <div key={i} className="hr" title={`${fmtHour(from + i)} · ${fmtDuration(t)}`}>
            <div className="stack" style={{ height: `${Math.min(100, (t / 3600) * 100)}%` }}>
              {(['wasted', 'neutral', 'good'] as const).map((w, j) => { const v = h[[2, 1, 0][j]]; return v > 0 ? <i key={w} style={{ flexGrow: v, background: WORTH[w].color }} /> : null })}
            </div>
            <span className="lab">{(from + i) % 3 === 0 ? fmtHour(from + i) : ''}</span>
          </div>
        )
      })}
    </div>
  )
}
const fmtHour = (h: number) => `${h % 12 || 12}${h < 12 ? 'a' : 'p'}`

function PartnerRows({ days, start, today, onDay }: { days: PartnerDay[]; start: string; today: string; onDay: (k: string) => void }) {
  const by = new Map(days.map((d) => [d.day, d]))
  const max = Math.max(3600, ...days.map((d) => d.total_s))
  return (
    <div className="wk">
      {Array.from({ length: 7 }, (_, i) => addKey(start, i)).map((k) => {
        const d = by.get(k)
        const t = d?.total_s ?? 0
        return (
          <button key={k} type="button" className={cx('wk-row state', k === today && 'today', !t && 'none')} disabled={!t} onClick={() => onDay(k)}>
            <span className="when"><b>{parseIso(k).toLocaleDateString([], { weekday: 'short' })}</b><span>{parseIso(k).getDate()}</span></span>
            <span className="track pbar">
              {d && (['good', 'neutral', 'wasted'] as const).map((w) => { const v = d[`${w}_s` as 'good_s']; return v > 0 ? <i key={w} style={{ width: `${(v / max) * 100}%`, background: WORTH[w].color }} /> : null })}
            </span>
            <span className="tot"><span className="t-num">{t ? fmtDuration(t) : ''}</span>{d?.stars != null && <Stars n={d.stars} size={12} label={false} />}</span>
          </button>
        )
      })}
    </div>
  )
}

function PartnerGrid({ days, start, n, today, onDay }: { days: PartnerDay[]; start: string; n: number; today: string; onDay: (k: string) => void }) {
  const by = new Map(days.map((d) => [d.day, d]))
  const lead = (parseIso(start).getDay() + 6) % 7
  const max = Math.max(3600, ...days.map((d) => d.total_s))
  return (
    <div className="mgrid">
      {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((w) => <span key={w} className="dow">{w}</span>)}
      {Array.from({ length: lead }, (_, i) => <span key={`o${i}`} />)}
      {Array.from({ length: n }, (_, i) => {
        const k = addKey(start, i)
        const d = by.get(k)
        const s = d?.total_s ?? 0
        return (
          <button key={k} type="button" className={cx('mcell state', k === today && 'today', !s && 'none')} disabled={!s} onClick={() => onDay(k)}
            style={{ ['--a' as string]: `${Math.round(4 + (s / max) * 22)}%` }}>
            <span className="n">{i + 1}</span>
            {s > 0 && <span className="t t-num">{fmtDuration(s)}</span>}
            {d && s > 0 && <span className="mini">{(['good', 'neutral', 'wasted'] as const).map((w) => { const v = d[`${w}_s` as 'good_s']; return v > 0 && <i key={w} style={{ flexGrow: v, background: WORTH[w].color }} /> })}</span>}
          </button>
        )
      })}
    </div>
  )
}

