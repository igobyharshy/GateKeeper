// /dev/hero/<1-3> and /dev/app/<1-3>: the real dashboard with made-up days (fake.ts), and one hero
// card (F-008) or app detail (F-009) variation in it. Add /w for the worst case: /dev/hero/2/w.
// Not linked anywhere, needs no sign-in, makes no network calls; preview builds and the dev server
// only (App.tsx). Rating a category here changes this page only. Delete with the variations that
// aren't chosen.
import { useMemo, useState } from 'react'
import { Link, Route, Routes, useParams } from 'react-router-dom'
import { FULL_SCOPE, GivenLens, type Lens } from '../../lens'
import { indexCategories } from '../../../../shared/stats'
import { DashboardPage } from '../../pages/Dashboard'
import { AppActionsSlot, AppDetailSlot, HeroSlot, type AppActions } from '../../activity/variants'
import { SnackbarHost, cx, type Snack } from '../../ui/kit'
import { DSM, blockSetsOf, blocksBetween, categoriesOf, devicesOf, eventsBetween, type Fx } from './fake'
import { HEROES } from './Heroes'
import { APP_DETAILS } from './AppDetails'
import './dev-dash.css'

const NAMES = {
  hero: ['Two sections', 'A switch inside the card', 'Number tiles'],
  app: ['One calm page', 'Compact top and one switch', 'Cards, limit and pattern first'],
}

export default function DevDash() {
  return (
    <Routes>
      <Route path="w/*" element={<Page fx="worst" />} />
      <Route path="*" element={<Page fx="normal" />} />
    </Routes>
  )
}

function Page({ fx }: { fx: Fx }) {
  const { group = 'hero', n = '1' } = useParams()
  const g = group === 'app' ? 'app' : 'hero'
  const i = Math.min(3, Math.max(1, Number(n) || 1))
  const [ratings, setRatings] = useState<Record<string, number>>({})
  const [snack, setSnack] = useState<Snack | null>(null)
  const devices = useMemo(() => devicesOf(fx), [fx])
  const lens = useMemo<Lens>(() => ({
    owner: `dev:${fx}`, base: `/dev/${g}/${i}${fx === 'worst' ? '/w' : ''}`, readOnly: false, name: null, dsm: DSM,
    devices, deviceMap: new Map(devices.map((d) => [d.id, d])), aliases: new Map(),
    catIndex: indexCategories(categoriesOf(fx, ratings), 5), scope: FULL_SCOPE,
    page: async (from, to, k) => (k > 0 ? [] : eventsBetween(fx, from, to)),
    blocks: async (from, to) => blocksBetween(from, to),
  }), [fx, g, i, devices, ratings])
  const actions = useMemo<AppActions>(() => ({
    blockSets: blockSetsOf(),
    rate: (id, v) => setRatings((r) => ({ ...r, [id]: v })),
    openProfile: (id) => setSnack({ id: Date.now(), msg: id ? 'Opens the profile with this limit' : 'Opens a new profile with this app' }),
  }), [])
  const base = `/dev/${g}/${i}`
  return (
    <GivenLens lens={lens}>
      <HeroSlot.Provider value={g === 'hero' ? HEROES[i - 1] : null}>
        <AppDetailSlot.Provider value={g === 'app' ? APP_DETAILS[i - 1] : null}>
          <AppActionsSlot.Provider value={actions}>
            <Routes>
              <Route index element={<DashboardPage span="day" />} />
              <Route path="day/:key" element={<DashboardPage span="day" />} />
              <Route path="week" element={<DashboardPage span="week" />} />
              <Route path="week/:key" element={<DashboardPage span="week" />} />
              <Route path="month" element={<DashboardPage span="month" />} />
              <Route path="month/:key" element={<DashboardPage span="month" />} />
              <Route path="range/:from/:to" element={<DashboardPage span="custom" />} />
            </Routes>
          </AppActionsSlot.Provider>
        </AppDetailSlot.Provider>
      </HeroSlot.Provider>
      <nav className="dev-dash-nav" aria-label="Variations">
        <span className="t-ts">{g === 'hero' ? 'Hero card (F-008)' : 'App detail (F-009): tap an app'}</span>
        <div className="dev-dash-links">
          {[1, 2, 3].map((k) => <Link key={k} className={cx('state', k === i && 'on')} to={`/dev/${g}/${k}${fx === 'worst' ? '/w' : ''}`}>{k} · {NAMES[g][k - 1]}</Link>)}
        </div>
        <div className="dev-dash-links">
          <Link className={cx('state', fx === 'normal' && 'on')} to={base}>Normal</Link>
          <Link className={cx('state', fx === 'worst' && 'on')} to={`${base}/w`}>Worst case</Link>
          <Link className="state" to={`/dev/${g === 'hero' ? 'app' : 'hero'}/1${fx === 'worst' ? '/w' : ''}`}>{g === 'hero' ? 'App detail' : 'Hero card'} variations</Link>
        </div>
      </nav>
      <SnackbarHost snack={snack} onDismiss={() => setSnack(null)} />
    </GivenLens>
  )
}
