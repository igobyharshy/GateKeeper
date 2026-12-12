// F-008: three ways to draw the hero card on phones, tried in the real dashboard (/dev/hero/1…3).
// All three: the same head (number, what it is, trend, stars), one height whatever the data, ratings
// and devices never in one flow, the top 3 devices and "+N more" (which opens the device sheet), and
// "at the same time" with the devices.
import { useLayoutEffect, useRef, useState } from 'react'
import { useLens } from '../../lens'
import { fmtDuration } from '../../../../shared/stats'
import type { Device } from '../../../../shared/model'
import { DeviceSheet } from '../../activity/DeviceMenu'
import { RATING, WORTH, anyRated, split, type Worth } from '../../activity/worth'
import type { HeroProps } from '../../activity/variants'
import { Trend, deviceIcon, machinesOf, shortDevice } from '../../report/parts'
import { Icon } from '../../ui/Icon'
import { Seg, Stars, cx } from '../../ui/kit'

const W: Worth[] = ['good', 'neutral', 'wasted']

/** What every variation draws from. */
function useHero(p: HeroProps) {
  const { devices } = useLens()
  const k = p.all ? 1 : 1 / Math.max(1, p.per)
  const total = p.d.stats.totalS * k
  const parts = split(p.d.stats)
  const machines = machinesOf(devices).map((m) => ({ d: m.machine, s: (p.d.stats.byMachine.get(m.machine.id) ?? 0) * k }))
    .filter((m) => m.s >= 60).sort((a, b) => b.s - a.s)
  const same = (p.d.stats.sameTimeS ?? 0) * k
  return {
    total, rated: anyRated(p.d.stats), machines, top: machines.slice(0, 3), rest: Math.max(0, machines.length - 3),
    worth: W.map((w) => ({ w, s: parts[w] * k })),
    same: same >= 60 ? `${fmtDuration(same)} at the same time` : null,
  }
}

/**
 * The number and the stars on one row (the stars drop under the number when large text leaves no
 * room), then what the number is and how it compares, full width. Each span keeps one height.
 */
function Head(p: HeroProps & { total: number }) {
  const other = p.per > 1 && p.onTotals ? (p.all ? `${fmtDuration(p.d.stats.totalS / p.per)} a day` : `${fmtDuration(p.d.stats.totalS)} ${p.totalWord}`) : null
  const trend = !!p.prevTotal && !p.all ? <><Trend now={p.total} before={p.prevTotal} /><span>vs {p.periodWord}{p.soFar ? ' so far' : ''}</span></> : null
  return (
    <div className="vh-head">
      <div className="vh-row1">
        {other ? (
          <button type="button" className="hero-num hero-swap t-num" onClick={() => p.onTotals!(!p.all)} aria-label={`${fmtDuration(p.total)} ${p.all ? p.totalWord : 'a day on average'}. Show ${other}`}>{fmtDuration(p.total)}</button>
        ) : <span className="hero-num t-num">{fmtDuration(p.total)}</span>}
        <span className="vh-stars" role="img" aria-label={p.d.score ? `${p.d.score.stars} of 5 stars, from how your time was rated` : 'No stars yet: rate your categories to earn them'}>
          <Stars n={p.d.score ? p.d.score.stars : null} size={22} label={false} />
        </span>
      </div>
      {p.span === 'day' ? (
        <span className="vh-line">{trend ?? (p.soFar ? <span>so far today</span> : null)}</span>
      ) : (
        <>
          <span className="vh-line tall"><span>{p.all ? p.totalWord : 'a day on average'}</span>{p.level && <span className="vh-level">{p.level}</span>}</span>
          <span className="vh-line">{trend}</span>
          {other && <button type="button" className="hero-other state" onClick={() => p.onTotals!(!p.all)}><span className="t-num">{other}</span><Icon name="reorder" size={16} /></button>}
        </>
      )}
    </div>
  )
}

function WorthBar({ h, worth }: { h: ReturnType<typeof useHero>; worth: Worth | null }) {
  const sum = h.worth.reduce((a, b) => a + b.s, 0) || 1
  return (
    <div className="hero-bar" aria-hidden>
      {h.rated ? h.worth.filter((b) => b.s > 0).map((b) => <i key={b.w} className={cx(worth && worth !== b.w && 'dim')} style={{ flexGrow: b.s / sum, background: WORTH[b.w].color }} />)
        : <i style={{ flexGrow: 1, background: 'var(--w-neutral)' }} />}
    </div>
  )
}

/** A rating's cell: its dot and name over its time; tapping shows only what's in it. */
function WorthCell({ w, s, p, big }: { w: Worth; s: number; p: HeroProps; big?: boolean }) {
  const on = p.worth === w
  return (
    <button type="button" className={cx('vh-cell state', big && 'tile', on && 'on')} aria-pressed={on} onClick={() => p.onWorth(on ? null : w)}
      aria-label={`${WORTH[w].label}: ${fmtDuration(s)}. ${on ? 'Show everything' : 'Show only this'}`}>
      <span className="vh-cell-label"><i style={{ background: WORTH[w].color }} />{WORTH[w].label}</span>
      <span className="vh-cell-value t-num">{fmtDuration(s)}</span>
    </button>
  )
}

function useSheet(p: HeroProps, same: string | null) {
  const [open, setOpen] = useState(false)
  const sheet = open && <DeviceSheet value={p.device} stats={p.d.stats} note={same ?? undefined} onPick={(v) => { p.onDevice(v); setOpen(false) }} onClose={() => setOpen(false)} />
  return { open: () => setOpen(true), sheet }
}

const devName = (d: Device) => shortDevice(d)

/** 1 · Two sections: the ratings, a hairline, then "By device" with three rows and "+N more". */
export function HeroTwoSections(p: HeroProps) {
  const h = useHero(p)
  const { open, sheet } = useSheet(p, h.same)
  const max = h.machines[0]?.s || 1
  return (
    <section className="hero card vh v1">
      <Head {...p} total={h.total} />
      <WorthBar h={h} worth={p.worth} />
      {h.rated ? <div className="vh-cells">{h.worth.map((b) => <WorthCell key={b.w} w={b.w} s={b.s} p={p} />)}</div>
        : <p className="vh-unrated">Rate your categories to see how the time went.</p>}
      <div className="vh-rule" />
      <div className="vh-devs">
        <span className="vh-h">By device</span>
        {[0, 1, 2].map((i) => {
          const m = h.top[i]
          if (!m) return <span key={i} className="vh-dev empty" />
          return (
            <button key={m.d.id} type="button" className={cx('vh-dev state', p.device === m.d.id && 'on')} onClick={() => p.onDevice(p.device === m.d.id ? 'all' : m.d.id)}
              aria-pressed={p.device === m.d.id} aria-label={`${devName(m.d)}: ${fmtDuration(m.s)}`}>
              <Icon name={deviceIcon(m.d.kind)} size={20} />
              <span className="vh-dev-name">{devName(m.d)}</span>
              <span className="vh-dev-bar" aria-hidden><b style={{ width: `${(m.s / max) * 100}%` }} /></span>
              <span className="vh-dev-time t-num">{fmtDuration(m.s)}</span>
            </button>
          )
        })}
        <div className="vh-foot">
          {h.rest > 0 ? <button type="button" className="vh-more state" onClick={open}>+{h.rest} more</button>
            : p.device !== 'all' ? <button type="button" className="vh-more state" onClick={() => p.onDevice('all')}>All devices</button> : null}
          {h.same && <span className="vh-same">{h.same}</span>}
        </div>
      </div>
      {sheet}
    </section>
  )
}

type Tab = 'rating' | 'devices'
/** 2 · A switch inside the card: Rating | Devices swap the bar and its cells in one fixed area. */
export function HeroSwitch(p: HeroProps) {
  const h = useHero(p)
  const { open, sheet } = useSheet(p, h.same)
  const [tab, setTabState] = useState<Tab>(() => (localStorage.getItem('gk-dev-hero-tab') === 'devices' ? 'devices' : 'rating'))
  const setTab = (t: Tab) => { setTabState(t); try { localStorage.setItem('gk-dev-hero-tab', t) } catch { /* storage blocked */ } }
  const sum = h.machines.reduce((a, b) => a + b.s, 0) || 1
  const others = h.machines.slice(3).reduce((a, b) => a + b.s, 0)
  const color = (i: number) => (i === 0 ? 'var(--pc)' : i === 1 ? 'var(--phone)' : 'var(--tl-3)')
  return (
    <section className="hero card vh v2">
      <Head {...p} total={h.total} />
      <Seg<Tab> full value={tab} onChange={setTab} items={[{ value: 'rating', label: RATING }, { value: 'devices', label: 'Devices' }]} />
      <div className="vh-swap">
        {tab === 'rating' ? (
          <>
            <WorthBar h={h} worth={p.worth} />
            {h.rated ? <div className="vh-grid">{h.worth.map((b) => <WorthCell key={b.w} w={b.w} s={b.s} p={p} />)}</div>
              : <p className="vh-unrated">Rate your categories to see how the time went.</p>}
          </>
        ) : (
          <>
            <div className="hero-bar" aria-hidden>
              {h.top.map((m, i) => <i key={m.d.id} style={{ flexGrow: m.s / sum, background: color(i) }} />)}
              {others > 0 && <i style={{ flexGrow: others / sum, background: 'var(--tl-other)' }} />}
            </div>
            <div className="vh-grid">
              {h.top.map((m, i) => (
                <button key={m.d.id} type="button" className={cx('vh-cell state', p.device === m.d.id && 'on')} aria-pressed={p.device === m.d.id}
                  onClick={() => p.onDevice(p.device === m.d.id ? 'all' : m.d.id)} aria-label={`${devName(m.d)}: ${fmtDuration(m.s)}`}>
                  <span className="vh-cell-label"><i style={{ background: color(i) }} /><span className="ellipsis">{devName(m.d)}</span></span>
                  <span className="vh-cell-value t-num">{fmtDuration(m.s)}</span>
                </button>
              ))}
              {h.rest > 0 ? (
                <button type="button" className="vh-cell state" onClick={open}>
                  <span className="vh-cell-label"><i style={{ background: 'var(--tl-other)' }} />+{h.rest} more</span>
                  <span className="vh-cell-value t-num">{fmtDuration(others)}</span>
                </button>
              ) : h.same ? <span className="vh-cell"><span className="vh-cell-label">At the same time</span><span className="vh-cell-value t-num">{h.same.replace(' at the same time', '')}</span></span> : null}
            </div>
          </>
        )}
      </div>
      {sheet}
    </section>
  )
}

/** 3 · Number tiles: Well spent / Neutral / Wasted as three tiles; devices as one line that opens the sheet. */
export function HeroTiles(p: HeroProps) {
  const h = useHero(p)
  const { open, sheet } = useSheet(p, h.same)
  const cur = p.device !== 'all' ? h.machines.find((m) => m.d.id === p.device) : null
  // The line shows the busiest devices that fit (three, usually); the rest are "+N".
  const line = useRef<HTMLSpanElement>(null)
  const [fit, setFit] = useState(3)
  useLayoutEffect(() => {
    const el = line.current
    if (!el) return
    const count = () => { const kids = [...el.children] as HTMLElement[]; setFit(kids.filter((k) => k.offsetTop === kids[0]?.offsetTop).length) }
    count()
    const ro = new ResizeObserver(count)
    ro.observe(el)
    return () => ro.disconnect()
  }, [h.machines.length, cur])
  const more = h.machines.length - Math.min(fit, 3)
  return (
    <section className="hero card vh v3">
      <Head {...p} total={h.total} />
      <WorthBar h={h} worth={p.worth} />
      {h.rated ? <div className="vh-tiles">{h.worth.map((b) => <WorthCell key={b.w} w={b.w} s={b.s} p={p} big />)}</div>
        : <p className="vh-unrated">Rate your categories to see how the time went.</p>}
      <button type="button" className="vh-devline state" onClick={open} aria-haspopup="dialog"
        aria-label={`Devices: ${h.machines.map((m) => `${devName(m.d)} ${fmtDuration(m.s)}`).join(', ')}`}>
        <span className="vh-devline-items" ref={line}>
          {cur ? <span className="vh-devline-item"><Icon name={deviceIcon(cur.d.kind)} size={18} /><span className="ellipsis">{devName(cur.d)}</span></span>
            : h.top.map((m) => <span key={m.d.id} className="vh-devline-item"><Icon name={deviceIcon(m.d.kind)} size={18} /><span className="t-num">{fmtDuration(m.s)}</span></span>)}
        </span>
        {!cur && more > 0 && <span className="vh-devline-more">+{more}</span>}
        <Icon name="chevRight" size={20} className="vh-devline-chev" />
      </button>
      {sheet}
    </section>
  )
}

export const HEROES = [HeroTwoSections, HeroSwitch, HeroTiles]
