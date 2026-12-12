// /dev/quickstrict/<1|2>: Quick Strict (F-010) on the native block screen and on the profile wait screen,
// drawn in the web at 412 px so both designs can be judged on a link. Fake devices, fake time, nothing is
// saved or sent. Dev server and Vercel preview builds only (never production). The real thing is native
// (BlockScreen.kt) plus the wait screen; the winner is built there after you choose.
//   ?screen=block|wait   ?state=default|long|many|locked|strict-on|no-network|partner
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Icon } from '../../ui/Icon'
import { cx } from '../../ui/kit'
import { PauseScreen } from '../../blocking/PauseScreen'
import './quickstrict.css'

type Place = 'phone' | 'computers' | 'others'
interface Last { minutes: number; places: Place[] }
const CAP = 24 * 60
const PRESETS = [5, 15, 60]
const KEY = 'gk-dev-quick-last'

interface Scenario { computers: string[]; others: string[]; strict: 'off' | 'on' | 'partner'; quickUntil: number | null; netDown: boolean }
const HOUR = 3_600_000
function scenario(state: string): Scenario {
  const base: Scenario = { computers: ['Computer'], others: ['Phone 2'], strict: 'off', quickUntil: null, netDown: false }
  switch (state) {
    case 'long': return { ...base, computers: ['Computer with a really long name that keeps going and going'], others: ['The family tablet-sized phone with a long name'] }
    case 'many': return { ...base, computers: ['Computer', 'Computer 2', 'Computer 3'], others: ['Phone 2', 'Phone 3', 'Phone 4'] }
    case 'locked': return { ...base, quickUntil: Date.now() + 1.7 * HOUR }
    case 'strict-on': return { ...base, strict: 'on' }
    case 'partner': return { ...base, strict: 'partner' }
    case 'no-network': return { ...base, netDown: true }
    default: return base
  }
}

const clock = (t: number) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
export function fmtLen(m: number): string {
  if (m < 60) return `${m} min`
  const h = Math.floor(m / 60), r = m % 60
  return r === 0 ? (h === 1 ? '1 hour' : `${h} hours`) : `${h} h ${r} min`
}
const load = (): Last => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? ''); if (v && v.minutes >= 1) return v } catch { /* default */ } return { minutes: 15, places: ['phone'] } }

// ---- the options -----------------------------------------------------------------------------------------

function Steppers({ minutes, onChange }: { minutes: number; onChange: (m: number) => void }) {
  const h = Math.floor(minutes / 60), m = minutes % 60
  const set = (nh: number, nm: number) => onChange(Math.min(CAP, Math.max(1, nh * 60 + nm)))
  const stepper = (label: string, value: number, max: number, on: (v: number) => void) => (
    <div className="qs-step" role="group" aria-label={label}>
      <button type="button" className="qs-ib state" aria-label={`Fewer ${label.toLowerCase()}`} disabled={value <= 0} onClick={() => on(value - 1)}><Icon name="remove" /></button>
      <span className="qs-val t-num"><b>{value}</b> {label.toLowerCase()}</span>
      <button type="button" className="qs-ib state" aria-label={`More ${label.toLowerCase()}`} disabled={value >= max} onClick={() => on(value + 1)}><Icon name="add" /></button>
    </div>
  )
  return (
    <div className="qs-custom">
      {stepper('Hours', h, 24, (v) => set(v, v === 24 ? 0 : m))}
      {stepper('Minutes', m, h === 24 ? 0 : 59, (v) => set(h, v))}
      <p className="qs-hint">Up to 24 hours</p>
    </div>
  )
}

function Lengths({ minutes, other, onPick, onOther }: { minutes: number; other: boolean; onPick: (m: number) => void; onOther: () => void }) {
  return (
    <div className="qs-chips" role="radiogroup" aria-label="How long">
      {PRESETS.map((p) => {
        const on = !other && minutes === p
        return <button key={p} type="button" role="radio" aria-checked={on} className={cx('qs-chip state', on && 'sel')} onClick={() => onPick(p)}>{on && <Icon name="check" size={18} />}{fmtLen(p)}</button>
      })}
      <button type="button" role="radio" aria-checked={other} className={cx('qs-chip state', other && 'sel')} onClick={onOther}>{other && <Icon name="check" size={18} />}Other</button>
    </div>
  )
}

function Places({ sc, places, onToggle }: { sc: Scenario; places: Place[]; onToggle: (p: Place) => void }) {
  const rows: { id: Place; icon: 'phone' | 'pc'; title: string; sub: string }[] = [
    { id: 'phone', icon: 'phone', title: 'This phone', sub: 'Now' },
    ...(sc.computers.length ? [{ id: 'computers' as Place, icon: 'pc' as const, title: 'Computers and browsers', sub: sc.computers.join(', ') + ' · Now' }] : []),
    ...(sc.others.length ? [{ id: 'others' as Place, icon: 'phone' as const, title: sc.others.length === 1 ? 'Another phone' : 'Other phones', sub: sc.others.join(', ') + ' · Next time they sync' }] : []),
  ]
  return (
    <div className="qs-places" role="group" aria-label="Where">
      {rows.map((r) => {
        const on = places.includes(r.id)
        return (
          <button key={r.id} type="button" role="checkbox" aria-checked={on} className="qs-place state" onClick={() => onToggle(r.id)}>
            <Icon name={r.icon} className="c-muted" />
            <span className="qs-place-t"><span className="t-bl ellipsis">{r.title}</span><span className="t-bs c-muted ellipsis">{r.sub}</span></span>
            <span className={cx('qs-box', on && 'on')}>{on && <Icon name="check" size={18} />}</span>
          </button>
        )
      })}
    </div>
  )
}

const placesLine = (sc: Scenario, places: Place[]) => {
  const parts: string[] = []
  if (places.includes('phone')) parts.push('This phone')
  if (places.includes('computers') && sc.computers.length) parts.push('computers and browsers')
  if (places.includes('others') && sc.others.length) parts.push(sc.others.length === 1 ? 'another phone' : 'other phones')
  const s = parts.join(', ').replace(/, ([^,]*)$/, ' and $1')
  return s.charAt(0).toUpperCase() + s.slice(1)
}

// ---- the control ----------------------------------------------------------------------------------------

type Done = { until: number; locked: string[]; following: string[]; failed: boolean }

function Control({ variant, sc, onStarted }: { variant: 1 | 2; sc: Scenario; onStarted?: () => void }) {
  const [last, setLast] = useState<Last>(load)
  const [panel, setPanel] = useState<'' | 'options' | 'custom' | 'where'>('')
  const [other, setOther] = useState(!PRESETS.includes(last.minutes))
  const [done, setDone] = useState<Done | null>(null)
  const root = useRef<HTMLDivElement>(null)
  const places = last.places.filter((p) => p === 'phone' || (p === 'computers' && sc.computers.length) || (p === 'others' && sc.others.length))
  const save = (l: Last) => { setLast(l); try { localStorage.setItem(KEY, JSON.stringify(l)) } catch { /* private mode */ } }
  useEffect(() => {
    if (!panel) return
    const out = (e: PointerEvent) => { if (root.current && !root.current.contains(e.target as Node)) setPanel('') }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setPanel('') } }
    document.addEventListener('pointerdown', out); document.addEventListener('keydown', esc, true)
    return () => { document.removeEventListener('pointerdown', out); document.removeEventListener('keydown', esc, true) }
  }, [panel])

  const strictLine = sc.strict !== 'off' ? 'Strict Mode is on' : null
  const until = sc.quickUntil
  if (until || strictLine) {
    return (
      <div className="qs-slot qs-v1-slot"><div className="qs-note" role="status"><Icon name="lock" /><span className="qs-note-t"><b>{until ? `Strict Mode is on until ${clock(until)}` : strictLine}</b>
        <span>On this phone</span></span></div></div>
    )
  }
  const start = () => {
    save({ minutes: last.minutes, places })
    const ends = Date.now() + last.minutes * 60_000
    const computersAsked = places.includes('computers') && sc.computers.length > 0
    const failed = computersAsked && sc.netDown
    const locked = ['This phone', ...(computersAsked && !failed ? ['Computers and browsers'] : [])]
    const following = places.includes('others') && sc.others.length && !sc.netDown ? sc.others : []
    setPanel(''); setDone({ until: ends, locked, following, failed }); onStarted?.()
  }
  if (done) {
    const o = done.following.length
    return (
      <div className={cx('qs-slot', `qs-v${variant}-slot`)}>
        <div className="qs-note" role="status"><Icon name="lock" />
          <span className="qs-note-t"><b>Strict Mode is on until {clock(done.until)}</b>
            <span>{done.failed ? 'Locked on this phone. Couldn’t reach your computers.' : done.locked.length > 1 ? 'This phone. Computers and browsers too.' : 'This phone.'}{o ? ` ${o === 1 ? 'Another phone follows' : `${o} other phones follow`} when ${o === 1 ? 'it syncs' : 'they sync'}.` : ''}</span></span>
          {done.failed && <button type="button" className="qs-retry state" onClick={() => { setDone(null) }}>Try again</button>}
        </div>
      </div>
    )
  }
  const label = `Lock for ${fmtLen(last.minutes)}`
  const pick = (m: number) => { setOther(false); save({ ...last, minutes: m }) }
  const toggle = (p: Place) => {
    const has = places.includes(p)
    if (has && places.length === 1) return
    save({ ...last, places: has ? places.filter((x) => x !== p) : [...places, p] })
  }
  const lengths = <Lengths minutes={last.minutes} other={other} onPick={(m) => { pick(m); }} onOther={() => { setOther(true); setPanel(variant === 1 ? 'options' : 'custom') }} />

  if (variant === 1) return (
    <div className="qs-slot qs-v1-slot" ref={root}>
      {panel && (
        <div className="qs-panel" role="group" aria-label="Quick Strict options">
          <h3 className="qs-h">How long</h3>
          {lengths}
          {other && <Steppers minutes={last.minutes} onChange={(m) => save({ ...last, minutes: m })} />}
          <h3 className="qs-h">Where</h3>
          <Places sc={sc} places={places} onToggle={toggle} />
        </div>
      )}
      <div className="qs-split">
        <button type="button" className="qs-main state" onClick={start}><Icon name="lock" />{label}</button>
        <button type="button" className="qs-chev state" aria-expanded={!!panel} aria-label="Change how long and where" onClick={() => setPanel(panel ? '' : 'options')}><Icon name={panel ? 'chevDown' : 'chevUp'} /></button>
      </div>
    </div>
  )
  return (
    <div className="qs-slot qs-v2-slot" ref={root}>
      {panel === 'custom' && <div className="qs-panel"><Steppers minutes={last.minutes} onChange={(m) => save({ ...last, minutes: m })} /></div>}
      {panel === 'where' && <div className="qs-panel"><Places sc={sc} places={places} onToggle={toggle} /></div>}
      {lengths}
      <button type="button" className="qs-lock state" onClick={start}><Icon name="lock" />{label}</button>
      <button type="button" className="qs-where state" aria-expanded={panel === 'where'} onClick={() => setPanel(panel === 'where' ? '' : 'where')}>
        <span className="c-muted">Where</span><span className="qs-where-v ellipsis">{placesLine(sc, places)}</span><Icon name={panel === 'where' ? 'chevDown' : 'chevUp'} />
      </button>
    </div>
  )
}

// ---- the two screens ------------------------------------------------------------------------------------

function BlockScreen({ variant, sc }: { variant: 1 | 2; sc: Scenario }) {
  const [left, setLeft] = useState(7)
  const [why, setWhy] = useState(false)
  useEffect(() => { const t = window.setInterval(() => setLeft((l) => (l > 0 ? l - 1 : 0)), 1000); return () => window.clearInterval(t) }, [])
  const ready = left === 0
  return (
    <div className="qs-screen">
      <div className="qs-mid">
        <span className="qs-shield"><Icon name="shield" /></span>
        <h1 className="qs-title">This is blocked</h1>
        <p className="qs-where-line">YouTube · Shorts</p>
        {why && <dl className="qs-why"><div><dt>Profile</dt><dd>Evenings</dd></div><div><dt>Rule</dt><dd>Shorts</dd></div><div><dt>Where</dt><dd>YouTube</dd></div></dl>}
      </div>
      <div className="qs-bottom">
        <button type="button" className="qs-text state" onClick={() => setWhy(!why)}><Icon name="info" size={18} />{why ? 'Hide details' : 'Why was this blocked?'}</button>
        <Control variant={variant} sc={sc} />
        <button type="button" className={cx('pause-go state', variant === 2 && 'quiet', ready && 'ready')} disabled={!ready}>
          {!ready && <i className="pause-fill" style={{ animationDuration: '7s' }} aria-hidden />}
          <span className="pause-go-label t-num">{ready ? 'Close' : `Close in ${left}`}</span>
        </button>
      </div>
    </div>
  )
}

const SCREENS = ['block', 'wait']
const STATES = ['default', 'long', 'many', 'locked', 'strict-on', 'partner', 'no-network']

export default function QuickStrictDev() {
  const { v = '1' } = useParams()
  const [q, setQ] = useSearchParams()
  const nav = useNavigate()
  const variant: 1 | 2 = v === '2' ? 2 : 1
  const screen = q.get('screen') ?? 'block'
  const state = q.get('state') ?? 'default'
  const sc = useMemo(() => scenario(state), [state])
  const [key, setKey] = useState(0)
  // The wait screen is portaled to <body>: the variation's class goes there too.
  useEffect(() => { document.body.classList.add(`qs-var${variant}`); return () => document.body.classList.remove(`qs-var${variant}`) }, [variant])
  const set = (k: string, val: string) => { const n = new URLSearchParams(q); n.set(k, val); setQ(n, { replace: true }); setKey((x) => x + 1) }
  return (
    <div className="qs-root">
      <nav className="qs-dev" aria-label="Dev controls">
        <select aria-label="Variation" value={variant} onChange={(e) => nav(`/dev/quickstrict/${e.target.value}?${q.toString()}`)}><option value="1">Variation 1</option><option value="2">Variation 2</option></select>
        <select aria-label="Screen" value={screen} onChange={(e) => set('screen', e.target.value)}>{SCREENS.map((s) => <option key={s} value={s}>{s === 'block' ? 'Block screen' : 'Wait screen'}</option>)}</select>
        <select aria-label="State" value={state} onChange={(e) => set('state', e.target.value)}>{STATES.map((s) => <option key={s}>{s}</option>)}</select>
      </nav>
      {screen === 'wait'
        ? <PauseScreen key={`${key}-${variant}`} title="Evenings" line="A short pause before you turn this off." extra={<Control variant={variant} sc={sc} />} onCancel={() => set('screen', 'block')} onContinue={() => set('screen', 'block')} />
        : <BlockScreen key={`${key}-${variant}`} variant={variant} sc={sc} />}
    </div>
  )
}
