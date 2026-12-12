// /dev/hide/<1|2>: Hide distractions on the phone's Blocking page (F-011), two layouts, working switches on
// fake data. Dev server and Vercel preview builds only (never production).
//   1  split by device: "On this phone" (an app card per app, switches inside), then a collapsed "In browsers with the extension".
//   2  grouped by app: one card per app, phone options first, a collapsed "More in browsers" inside the same card.
//   ?state=default|nothing|locked   ?evidence=0 (no last-7-days numbers)
import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { HIDE_SITES, ON_PHONE, PHONE_LABEL, browserOnly, optionsOf, type HideSite } from '../../../../shared/declutter'
import { AppMark } from '../../ui/AppMark'
import { Icon } from '../../ui/Icon'
import { Switch, cx } from '../../ui/kit'
import './hide.css'

/** Fake "last 7 days" minutes per option (only where the app records that screen). */
const WEEK: Record<string, number> = { 'youtube.shorts': 134, 'youtube.comments': 18, 'instagram.reels': 96, 'instagram.explore': 22 }
const DOMAIN: Record<string, string> = { youtube: 'youtube.com', instagram: 'instagram.com', reddit: 'reddit.com', twitter: 'x.com' }
const week = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`) + ' last week'

type On = Record<string, boolean>
const seed = (state: string): On => (state === 'nothing' ? {} : { 'youtube.shorts': true, 'youtube.feed': true, 'instagram.reels': true, 'youtube.sidebar': true })

function useDev() {
  const [q] = useSearchParams()
  const state = q.get('state') ?? 'default'
  const [on, setOn] = useState<On>(() => seed(state))
  const locked = state === 'locked'
  const ev = q.get('evidence') !== '0'
  return { on, locked, ev, flip: (k: string, v: boolean) => setOn((o) => ({ ...o, [k]: v })) }
}

function PhoneRow({ site, k, dev }: { site: HideSite; k: string; dev: ReturnType<typeof useDev> }) {
  const id = `${site.id}.${k}`
  const v = !!dev.on[id]
  const lockedOn = dev.locked && v
  const m = WEEK[id]
  const label = PHONE_LABEL[site.id]?.[k] ?? k
  return (
    <div className={cx('hd-row', !lockedOn && 'click state')} onClick={() => !lockedOn && dev.flip(id, !v)}>
      <span className="hd-text"><span className="t-bl">{label}</span>{dev.ev && m ? <span className="t-bs c-muted">{week(m)}</span> : null}</span>
      {lockedOn && <Icon name="lock" size={18} className="c-faint" />}
      <Switch on={v} label={label} disabled={lockedOn} onChange={(x) => dev.flip(id, x)} />
    </div>
  )
}

const nm = (s: HideSite) => (s.id === 'twitter' ? 'X' : s.name)
const phoneSites = HIDE_SITES.filter((s) => ON_PHONE[s.id])
const count = (site: HideSite, on: On) => optionsOf(site).filter((o) => on[`${site.id}.${o.key}`]).length

function Accordion({ title, sub, children, nested }: { title: string; sub?: string; children: React.ReactNode; nested?: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <div className={cx('hd-acc', nested && 'nested', open && 'open')}>
      <button type="button" className="hd-acc-h state" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="hd-text"><span className="t-bl">{title}</span>{sub && <span className="t-bs c-muted">{sub}</span>}</span>
        <Icon name={open ? 'chevUp' : 'chevDown'} className="c-faint" />
      </button>
      {open && <div className="hd-acc-b">{children}</div>}
    </div>
  )
}

function BrowserRows({ site, dev }: { site: HideSite; dev: ReturnType<typeof useDev> }) {
  return <>{browserOnly(site).map((o) => {
    const id = `${site.id}.${o.key}`
    const v = !!dev.on[id]; const lockedOn = dev.locked && v
    return (
      <div className={cx('hd-row', !lockedOn && 'click state')} key={o.key} onClick={() => !lockedOn && dev.flip(id, !v)}>
        <span className="hd-text"><span className="t-bl">{o.label}</span></span>
        {lockedOn && <Icon name="lock" size={18} className="c-faint" />}
        <Switch on={v} label={o.label} disabled={lockedOn} onChange={(x) => dev.flip(id, x)} />
      </div>
    )
  })}</>
}

function Var1({ dev }: { dev: ReturnType<typeof useDev> }) {
  const nav = useNavigate()
  return (
    <>
      <h3 className="hd-sub">On this phone</h3>
      {phoneSites.map((s) => {
        const n = ON_PHONE[s.id].filter((k) => dev.on[`${s.id}.${k}`]).length
        return (
          <div key={s.id} className="hd-card">
            <div className="hd-head"><AppMark label={nm(s)} domain={DOMAIN[s.id]} size={36} /><span className="hd-text"><span className="t-bl">{nm(s)}</span><span className="t-bs c-muted">{n ? `${n} on` : 'Nothing hidden'}</span></span></div>
            {ON_PHONE[s.id].map((k) => <PhoneRow key={k} site={s} k={k} dev={dev} />)}
          </div>
        )
      })}
      <Accordion title="In browsers with the extension" sub="Also hide parts of YouTube, Instagram, Reddit and X on a computer.">
        {HIDE_SITES.map((s) => {
          const n = count(s, dev.on) - (ON_PHONE[s.id]?.filter((k) => dev.on[`${s.id}.${k}`]).length ?? 0)
          return (
            <button key={s.id} type="button" className="hd-tile state" onClick={() => nav(`/dev/hide/1?state=${new URLSearchParams(location.search).get('state') ?? 'default'}#${s.id}`)}>
              <AppMark label={nm(s)} domain={DOMAIN[s.id]} size={36} />
              <span className="hd-text"><span className="t-bl">{nm(s)}</span><span className="t-bs c-muted">{n > 0 ? `${n} hidden` : 'Choose what to hide'}</span></span>
              <Icon name="chevRight" className="c-faint" />
            </button>
          )
        })}
      </Accordion>
    </>
  )
}

function Var2({ dev }: { dev: ReturnType<typeof useDev> }) {
  return (
    <>
      {HIDE_SITES.map((s) => {
        const phone = ON_PHONE[s.id] ?? []
        const n = phone.filter((k) => dev.on[`${s.id}.${k}`]).length
        return (
          <div key={s.id} className="hd-card">
            <div className="hd-head"><AppMark label={nm(s)} domain={DOMAIN[s.id]} size={36} /><span className="hd-text"><span className="t-bl">{nm(s)}</span><span className="t-bs c-muted">{phone.length ? (n ? `${n} on this phone` : 'Nothing hidden on this phone') : 'Works in browsers only'}</span></span></div>
            {phone.map((k) => <PhoneRow key={k} site={s} k={k} dev={dev} />)}
            <Accordion nested title="More in browsers" sub={phone.length ? undefined : 'With the extension on a computer'}><BrowserRows site={s} dev={dev} /></Accordion>
          </div>
        )
      })}
    </>
  )
}

export default function HideDev() {
  const { v = '1' } = useParams()
  const dev = useDev()
  const [q] = useSearchParams()
  const nav = useNavigate()
  return (
    <div className="hd-root">
      <nav className="hd-dev" aria-label="Dev controls">
        <select aria-label="Variation" value={v} onChange={(e) => nav(`/dev/hide/${e.target.value}?${q.toString()}`)}><option value="1">Variation 1</option><option value="2">Variation 2</option></select>
        <select aria-label="State" value={q.get('state') ?? 'default'} onChange={(e) => nav(`/dev/hide/${v}?state=${e.target.value}`)}>{['default', 'nothing', 'locked'].map((s) => <option key={s}>{s}</option>)}</select>
      </nav>
      <h2 className="sec-label">Hide distractions</h2>
      {v === '2' ? <Var2 dev={dev} /> : <Var1 dev={dev} />}
    </div>
  )
}
