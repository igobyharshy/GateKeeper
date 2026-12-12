// /dev/hero/<n> and /dev/app/<n>: the real phone Dashboard on a made-up account, with one hero card
// (F-008) or one app detail (F-009) variation in place. Not linked anywhere, no sign-in, no network.
// Dev server and Vercel preview builds only (never production), like /dev/blocking.
//   /dev/hero/1…3            the normal account
//   /dev/hero-worst/1…3      ten devices, a very long name, an empty day, a day from one device only
//   /dev/app/1…3             an app's detail open (tap any app or a timeline block for another)
//   /dev/app-worst/1…3       the same on the worst-case account
//   /dev/app-partner/1…3     a partner's read-only view that doesn't share titles or devices
// Every page links to the others at the bottom. Day, week, month and the arrows work inside the page.
import { useMemo } from 'react'
import { Link, Navigate, Route, Routes, useParams } from 'react-router-dom'
import { FULL_SCOPE, LensProvider, type Lens } from '../../lens'
import { indexCategories } from '../../../../shared/stats'
import { DashboardPage, HeroSlot, InitialSelection } from '../../pages/Dashboard'
import { DetailSlot } from '../../activity/Where'
import { CATEGORIES, blocks, devices, events, type Case } from './fake'
import { HEROES } from './HeroVariations'
import { APPS } from './AppVariations'
import './variations.css'

const KINDS = ['hero', 'hero-worst', 'app', 'app-worst', 'app-partner'] as const

function useFakeLens(c: Case, partner: boolean, base: string): Lens {
  return useMemo(() => {
    const devs = devices(c)
    const evs = events(c)
    return {
      owner: `dev:${c}${partner ? ':partner' : ''}`, base, readOnly: partner, name: partner ? 'Sam' : null, dsm: 0,
      devices: devs, deviceMap: new Map(devs.map((d) => [d.id, d])), aliases: new Map(), catIndex: indexCategories(CATEGORIES, 5),
      scope: partner ? { ...FULL_SCOPE, titles: false, devices: false, addresses: false } : FULL_SCOPE,
      page: async (from, to, n) => (n > 0 ? [] : evs.filter((e) => e.started_at >= from && e.started_at < to)),
      blocks: async (from, to) => blocks().filter((b) => b.at >= from && b.at < to),
    }
  }, [c, partner, base])
}

export default function DevDashboard() {
  const { kind = 'hero', n = '1' } = useParams()
  if (!(KINDS as readonly string[]).includes(kind)) return <Navigate to="/dev/hero/1" replace />
  const c: Case = kind.endsWith('worst') ? 'worst' : 'normal'
  const app = kind.startsWith('app')
  const list = app ? APPS : HEROES
  const v = list.find((x) => String(x.n) === n) ?? list[0]
  const base = `/dev/${kind}/${v.n}`
  const lens = useFakeLens(c, kind === 'app-partner', base)
  const page = (
    <Routes>
      <Route path="" element={<DashboardPage span="day" />} />
      <Route path="day/:key" element={<DashboardPage span="day" />} />
      <Route path="week" element={<DashboardPage span="week" />} />
      <Route path="week/:key" element={<DashboardPage span="week" />} />
      <Route path="month" element={<DashboardPage span="month" />} />
      <Route path="month/:key" element={<DashboardPage span="month" />} />
      <Route path="range/:from/:to" element={<DashboardPage span="custom" />} />
    </Routes>
  )
  return (
    <LensProvider value={lens}>
      {app ? (
        <DetailSlot.Provider value={(APPS.find((x) => x.n === v.n) ?? APPS[0]).C}>
          <InitialSelection.Provider value="app:social">{page}</InitialSelection.Provider>
        </DetailSlot.Provider>
      ) : <HeroSlot.Provider value={(HEROES.find((x) => x.n === v.n) ?? HEROES[0]).C}>{page}</HeroSlot.Provider>}
      <nav className="dv-links" aria-label="Variations">
        <p className="t-ls c-muted">{app ? 'App detail' : 'Hero card'} {v.n} · {v.name} · {c === 'worst' ? 'worst case' : kind === 'app-partner' ? 'partner view' : 'normal case'}</p>
        <div className="dv-row">
          {list.map((x) => <Link key={x.n} className={x.n === v.n ? 'on' : ''} to={`/dev/${kind}/${x.n}`}>{x.n} · {x.name}</Link>)}
        </div>
        <div className="dv-row">
          {(app ? ['app', 'app-worst', 'app-partner'] : ['hero', 'hero-worst']).map((k) => <Link key={k} className={k === kind ? 'on' : ''} to={`/dev/${k}/${v.n}`}>{k.endsWith('worst') ? 'Worst case' : k.endsWith('partner') ? 'Partner view' : 'Normal'}</Link>)}
          <Link to={app ? `/dev/hero/1` : `/dev/app/1`}>{app ? 'Hero cards' : 'App details'}</Link>
        </div>
      </nav>
    </LensProvider>
  )
}
