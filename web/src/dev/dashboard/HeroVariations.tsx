// F-008: three ways to stop devices reading as ratings in the hero card. Each keeps one height
// whatever the data: the top three devices, then "+N more", which opens the device sheet (F-007).
// "At the same time" sits with the devices. Dev pages only (/dev/hero/1…3) until one is chosen.
import { useState } from 'react'
import { fmtDuration } from '../../../../shared/stats'
import type { Device } from '../../../../shared/model'
import { useLens } from '../../lens'
import { HeroHead, type HeroProps } from '../../pages/Dashboard'
import { deviceIcon, machinesOf, shortDevice } from '../../report/parts'
import { Icon } from '../../ui/Icon'
import { cx } from '../../ui/kit'
import { WORTH, anyRated, split, type Worth } from '../../activity/worth'

const TOP = 3
const WORTHS: Worth[] = ['good', 'neutral', 'wasted']

/** What every variation needs: the split, the devices (most time first), "+N", the overlap. */
function useParts(p: HeroProps) {
  const { devices } = useLens()
  const per = p.per ?? 1
  const k = p.totals && per > 1 ? 1 : 1 / Math.max(1, per)
  const parts = split(p.d.stats)
  const rated = anyRated(p.d.stats)
  // Rows are kept for as many devices as the account has (up to three), so the card's height doesn't
  // change from one day to the next.
  const all = machinesOf(devices).map((m) => m.machine)
  const machines = all.map((d) => ({ d, s: (p.d.stats.byMachine.get(d.id) ?? 0) * k })).filter((m) => m.s >= 60).sort((a, b) => b.s - a.s)
  const rows = Math.min(TOP, all.length)
  const same = (p.d.stats.sameTimeS ?? 0) * k
  const showDevices = p.device === 'all' && all.length > 1
  return { k, parts, rated, machines, rows, same, showDevices, more: Math.max(0, machines.length - TOP) }
}

function RatingBar({ p, parts, k }: { p: HeroProps; parts: Record<Worth, number>; k: number }) {
  const total = WORTHS.reduce((a, w) => a + parts[w], 0) || 1
  return (
    <div className="hero-bar" aria-hidden>
      {WORTHS.filter((w) => parts[w] * k > 0).map((w) => <i key={w} className={cx(p.worth && p.worth !== w && 'dim')} style={{ flexGrow: parts[w] / total, background: WORTH[w].color }} />)}
    </div>
  )
}

/** Well spent / Neutral / Wasted in one line of three equal cells; a tap shows only that in the list below. */
function RatingLegend({ p, parts, k }: { p: HeroProps; parts: Record<Worth, number>; k: number }) {
  return (
    <div className="hv-legend">
      {WORTHS.map((w) => (
        <button key={w} type="button" className={cx('hv-cell state', p.worth === w && 'on')} aria-pressed={p.worth === w} onClick={() => p.onWorth(p.worth === w ? null : w)}>
          <span className="hv-cell-label"><i style={{ background: WORTH[w].color }} />{WORTH[w].label}</span>
          <b className="t-num">{fmtDuration(parts[w] * k)}</b>
        </button>
      ))}
    </div>
  )
}

/** The top devices as rows: icon, name, a bar of its share, its time. Empty rows keep their place. */
function DeviceRows({ machines, rows, max }: { machines: { d: Device; s: number }[]; rows: number; max: number }) {
  return (
    <div className="hv-devs">
      {Array.from({ length: rows }, (_, i) => {
        const m = machines[i]
        return m ? (
          <div key={m.d.id} className="hv-dev">
            <Icon name={deviceIcon(m.d.kind)} size={18} />
            <span className="hv-dev-name">{shortDevice(m.d)}</span>
            <span className="hv-dev-bar" aria-hidden><i style={{ width: `${Math.max(2, (m.s / max) * 100)}%` }} /></span>
            <span className="hv-dev-time t-num">{fmtDuration(m.s)}</span>
          </div>
        ) : <div key={i} className="hv-dev" aria-hidden />
      })}
    </div>
  )
}

/** "+7 more" (opens the device sheet) and the overlap, on one line. */
function DeviceFoot({ more, same, onDevices }: { more: number; same: number; onDevices?: () => void }) {
  return (
    <div className="hv-foot">
      {more > 0 ? <button type="button" className="hv-more state" onClick={onDevices} aria-haspopup="dialog">+{more} more</button> : <span />}
      {same >= 60 && <span className="hv-same t-num">{fmtDuration(same)} at the same time</span>}
    </div>
  )
}

/** 1 · Two sections: the rating, then a divider and "By device". */
export function HeroTwoSections(p: HeroProps) {
  const { k, parts, machines, rows, same, showDevices, more } = useParts(p)
  return (
    <section className="hero card hv hv1">
      <HeroHead {...p} />
      <RatingBar p={p} parts={parts} k={k} />
      <RatingLegend p={p} parts={parts} k={k} />
      {showDevices && (
        <>
          <hr className="hv-div" />
          <h3 className="hv-title">By device</h3>
          <DeviceRows machines={machines} rows={rows} max={machines[0]?.s ?? 1} />
          <DeviceFoot more={more} same={same} onDevices={p.onDevices} />
        </>
      )}
    </section>
  )
}

/** 2 · A switch inside the card: Rating or Devices, in one place of one height. */
export function HeroSwitch(p: HeroProps) {
  const { k, parts, machines, rows, same, showDevices, more } = useParts(p)
  const [tab, setTab] = useState<'rating' | 'devices'>('rating')
  const t = showDevices ? tab : 'rating'
  return (
    <section className="hero card hv hv2">
      <HeroHead {...p} />
      {showDevices && (
        <div className="hv-switch" role="tablist" aria-label="Show">
          {(['rating', 'devices'] as const).map((v) => (
            <button key={v} type="button" role="tab" aria-selected={t === v} className={cx('state', t === v && 'on')} onClick={() => setTab(v)}>{v === 'rating' ? 'Rating' : 'Devices'}</button>
          ))}
        </div>
      )}
      <div className="hv-pane" style={{ ['--rows' as string]: rows }}>
        {t === 'rating' ? (
          <>
            <RatingBar p={p} parts={parts} k={k} />
            <RatingLegend p={p} parts={parts} k={k} />
          </>
        ) : (
          <>
            <DeviceRows machines={machines} rows={rows} max={machines[0]?.s ?? 1} />
            <DeviceFoot more={more} same={same} onDevices={p.onDevices} />
          </>
        )}
      </div>
    </section>
  )
}

/** 3 · Number tiles: three equal columns, then one line for the devices that opens the sheet. */
export function HeroTiles(p: HeroProps) {
  const { k, parts, machines, same, showDevices } = useParts(p)
  const total = WORTHS.reduce((a, w) => a + parts[w], 0) || 1
  return (
    <section className="hero card hv hv3">
      <HeroHead {...p} />
      <div className="hv-tiles">
        {WORTHS.map((w) => (
          <button key={w} type="button" className={cx('hv-tile state', p.worth === w && 'on')} aria-pressed={p.worth === w} onClick={() => p.onWorth(p.worth === w ? null : w)}>
            <b className="t-num">{fmtDuration(parts[w] * k)}</b>
            <span className="hv-tile-label"><i style={{ background: WORTH[w].color }} />{WORTH[w].label}</span>
            <span className="hv-tile-bar" aria-hidden><i style={{ width: `${(parts[w] / total) * 100}%`, background: WORTH[w].color }} /></span>
          </button>
        ))}
      </div>
      {showDevices && (
        <button type="button" className="hv-devline state" onClick={p.onDevices} aria-haspopup="dialog">
          <span className="hv-devline-icons" aria-hidden>{machines.slice(0, TOP).map((m) => <Icon key={m.d.id} name={deviceIcon(m.d.kind)} size={18} />)}</span>
          <span className="hv-devline-text"><span className="hv-devline-names">{machines.slice(0, 2).map((m) => shortDevice(m.d)).join(', ')}{machines.length > 2 ? ` and ${machines.length - 2} more` : ''}</span>{same >= 60 && <span className="hv-devline-same">{fmtDuration(same)} at the same time</span>}</span>
          <Icon name="chevRight" size={20} />
        </button>
      )}
    </section>
  )
}

export const HEROES = [
  { n: 1, name: 'Two sections', C: HeroTwoSections },
  { n: 2, name: 'A switch inside the card', C: HeroSwitch },
  { n: 3, name: 'Number tiles', C: HeroTiles },
]
