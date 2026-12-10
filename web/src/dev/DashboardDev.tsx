// /dev/dashboard/<screen> (dev server only; delete before merge): the Dashboard's new phone parts with
// fake data, in their states. Screens: lists, timeline, reward. Nothing here is the owner's data.
import { useMemo, useState } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import type { Category, Device } from '../../../shared/model'
import type { Ev } from '../../../shared/overlap'
import { indexCategories } from '../../../shared/stats'
import { actDay, addKey, parseIso } from '../data'
import { PeriodList, type PeriodSum, type Slice } from '../activity/PeriodList'
import { SealedStars, sealEarned } from '../activity/Reward'
import { Timeline } from '../activity/Timeline'
import { Btn, Seg, Stars, Switch, TopBar, useBack } from '../ui/kit'

const CATS: Category[] = [
  { id: 'c-work', parent_id: null, name: 'Work', rating: 8, color: '#0b57d0', rules: [], position: 0 },
  { id: 'c-learn', parent_id: null, name: 'Learning', rating: 9, color: '#2e7d32', rules: [], position: 1 },
  { id: 'c-msg', parent_id: null, name: 'Messaging', rating: 5, color: '#00796b', rules: [], position: 2 },
  { id: 'c-video', parent_id: null, name: 'Video', rating: 3, color: '#c62828', rules: [], position: 3 },
  { id: 'c-social', parent_id: null, name: 'Social media', rating: 2, color: '#e8710a', rules: [], position: 4 },
  { id: 'c-games', parent_id: null, name: 'Games', rating: 1, color: '#c2185b', rules: [], position: 5 },
]
const LONG = 'Long-form documentaries about the history of absolutely everything'
const slice = (id: string, s: number, name?: string): Slice => {
  const c = CATS.find((x) => x.id === id)!
  return { id, name: name ?? c.name, color: c.color!, s }
}
const H = 3600
const fmt = (s: number) => `${Math.floor(s / H)}h ${Math.round((s % H) / 60)}m`

/** A week of fake days, newest first. */
function fakeDays(n: number, long = false): PeriodSum[] {
  const labels = ['Today', 'Yesterday', 'Sat, Nov 28', 'Fri, Nov 27', 'Thu, Nov 26', 'Wed, Nov 25', 'Tue, Nov 24']
  return Array.from({ length: n }, (_, i) => {
    const sl = [slice('c-work', (3 + (i % 3)) * H), slice('c-social', (1 + (i % 2)) * H), slice('c-video', 1.4 * H, long ? LONG : undefined), slice('c-learn', 0.8 * H), slice('c-games', (i % 3) * 0.5 * H), slice('c-msg', 0.6 * H)]
      .filter((x) => x.s > 0).sort((a, b) => b.s - a.s)
    const total = sl.reduce((a, x) => a + x.s, 0)
    return { key: `d${i}`, label: long && i === 1 ? 'Wednesday, the twenty-fifth of November' : labels[i] ?? `Day ${i}`, value: fmt(total), note: i === 0 ? 'so far' : undefined, stars: [2, 4, 3, 5, 1, 2, 3][i % 7], slices: sl, totalS: total }
  })
}
const empty = (n: number): PeriodSum[] => fakeDays(n).map((d) => ({ ...d, value: null, note: undefined, stars: null, slices: [], totalS: 0 }))
const fakeWeeks = (): PeriodSum[] => ['Last 7 days', 'Nov 17 – 23', 'Nov 10 – 16', 'Nov 3 – 9', 'Oct 27 – Nov 2', 'Oct 20 – 26'].map((label, i) => {
  const d = fakeDays(7)
  const sl = d.flatMap((x) => x.slices).reduce<Slice[]>((acc, x) => { const a = acc.find((y) => y.id === x.id); if (a) a.s += x.s; else acc.push({ ...x }); return acc }, []).sort((a, b) => b.s - a.s)
  const total = sl.reduce((a, x) => a + x.s, 0) * (1 - i * 0.04)
  return { key: `w${i}`, label, value: `${fmt(total / 7)} a day`, note: `${fmt(total)} in all`, stars: [3, 2, 3, 4, 2, 2][i], slices: sl, totalS: total }
})

export default function DashboardDev() {
  const { screen = 'lists' } = useParams()
  const back = useBack('/')
  const title = { lists: 'Lists', timeline: 'Timeline', reward: 'A day sealed' }[screen]
  if (!title) return <Navigate to="/dev/dashboard/lists" replace />
  return (
    <>
      <TopBar title={`Dev · ${title}`} back={back} />
      {screen === 'lists' ? <Lists /> : screen === 'timeline' ? <Timelines /> : <Reward />}
    </>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="card pad period-card"><div className="card-head period-head"><span className="t-tm">{title}</span></div>{children}</section>
}

function Lists() {
  const many = useMemo(() => fakeDays(7), [])
  const weeks = useMemo(fakeWeeks, [])
  return (
    <>
      <Section title="Many days"><PeriodList rows={many} current="d0" onOpen={() => {}} /></Section>
      <Section title="One day"><PeriodList rows={many.slice(1, 2)} onOpen={() => {}} /></Section>
      <Section title="Empty week"><PeriodList rows={empty(7)} /></Section>
      <Section title="Long names"><PeriodList rows={fakeDays(3, true)} onOpen={() => {}} /></Section>
      <Section title="Weeks"><PeriodList rows={weeks} current="w0" onOpen={() => {}} /></Section>
      <Section title="A week opened"><PeriodList rows={many} back={{ label: 'All weeks', onClick: () => {} }} onOpen={() => {}} /></Section>
      <Section title="Loading"><PeriodList rows={[]} loading count={3} /></Section>
    </>
  )
}

/** A made-up day: a computer most of the day, a phone in between, music in the background. */
function fakeDay(key: string, quiet = false) {
  const base = parseIso(key).getTime()
  const devices = new Map<string, Device>([
    ['pc', { id: 'pc', kind: 'windows', name: 'A computer with a really long name' }],
    ['ph', { id: 'ph', kind: 'android', name: 'Phone' }],
  ])
  const ev: Ev[] = []
  const add = (device: string, app: string, cat: string, h: number, mins: number, title = '', source: Ev['source'] = 'window') =>
    ev.push({ device_id: device, source, app, app_name: app, title, domain: null, url: null, cat, s: base + h * H * 1000, e: base + (h * H + mins * 60) * 1000 })
  if (!quiet) {
    let rnd = 7
    const r = () => (rnd = (rnd * 9301 + 49297) % 233280) / 233280
    const apps: [string, string][] = [['Code', 'c-work'], ['Docs', 'c-work'], ['Course', 'c-learn'], ['Chat', 'c-msg'], ['Videos', 'c-video'], ['Feed', 'c-social'], ['Game', 'c-games']]
    for (let t = 8; t < 23; ) {
      const [a, c] = apps[Math.floor(r() * apps.length)]
      const m = 4 + Math.floor(r() * 40)
      add(r() < 0.25 ? 'ph' : 'pc', a, c, t, m, `${a}: a window title`, r() < 0.25 ? 'app' : 'window')
      t += (m + 2 + Math.floor(r() * 20)) / 60
    }
  }
  const idx = indexCategories(CATS)
  return { d: actDay(key, ev, idx, devices), idx, devices, base }
}

function Timelines() {
  const [sel, setSel] = useState<string | null>(null)
  const busy = useMemo(() => fakeDay('2026-11-24'), [])
  const quiet = useMemo(() => fakeDay('2026-11-23', true), [])
  return (
    <>
      <section className="card pad period-card">
        <div className="card-head period-head"><span className="t-tm">A full day (pinch to zoom)</span></div>
        <Timeline act={busy.d.act} items={busy.d.stats.items} idx={busy.idx} devices={busy.devices} dayStartMs={busy.base} isToday={false} colorBy="apps" selected={sel} onSelect={setSel} />
      </section>
      <section className="card pad period-card">
        <div className="card-head period-head"><span className="t-tm">Nothing tracked</span></div>
        <Timeline act={quiet.d.act} items={quiet.d.stats.items} idx={quiet.idx} devices={quiet.devices} dayStartMs={quiet.base} isToday={false} colorBy="apps" selected={null} onSelect={() => {}} />
      </section>
    </>
  )
}

function Reward() {
  const today = '2026-11-30'
  const [stars, setStars] = useState<'3' | '5' | '1'>('3')
  const [run, setRun] = useState(1)
  const [reduced, setReduced] = useState(false)
  const n = Number(stars)
  const key = addKey(today, -1)
  const earned = sealEarned(key, today, n)
  const wellS = n * 52 * 60
  return (
    <>
      <section className="hero card">
        <div className="hero-top">
          <div className="col">
            <span className="hero-num t-num">6h 12m</span>
            <span className="hero-sub t-bm c-muted"><span>Yesterday</span></span>
          </div>
          <div className="hero-score">
            {earned ? <SealedStars key={run} stars={n} wellS={wellS} when="Yesterday" play reduced={reduced} /> : <Stars n={n} size={22} />}
          </div>
        </div>
      </section>
      <section className="card pad col gap-12">
        <Seg<'3' | '5' | '1'> full value={stars} onChange={(v) => { setStars(v); setRun(run + 1) }} items={[{ value: '1', label: '1 star' }, { value: '3', label: '3 stars' }, { value: '5', label: '5 stars' }]} />
        <label className="row gap-12 t-bm"><Switch on={reduced} onChange={(v) => { setReduced(v); setRun(run + 1) }} label="Reduced motion" /><span>Reduced motion</span></label>
        <Btn kind="tonal" icon="refresh" onClick={() => setRun(run + 1)}>Play again</Btn>
        <span className="t-bs c-muted">{earned
          ? 'Plays once per finished day with 3 stars or more, then the stars just sit there. Haptic: a soft pulse as the last star lands (needs GatekeeperAndroid.haptic in the app).'
          : 'A 1-star day gets its stars and nothing else: no moment, no words.'}</span>
      </section>
    </>
  )
}
