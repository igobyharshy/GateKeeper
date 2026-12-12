// /dev/hero/<1-3> and /dev/app/<1-3>: the real dashboard with made-up days (fake.ts), and one hero
// card (F-008) or app detail (F-009) variation in it. Add /w for the worst case: /dev/hero/2/w.
// Add /me for your own days: /dev/hero/2/me asks you to sign in (App.tsx) and reads your account
// like the Dashboard does, in your browser only; nothing is written (rating a category here changes
// this page only). Not linked anywhere; preview builds and the dev server only (App.tsx). Delete
// with the variations that aren't chosen.
import { useMemo, useState, type ReactNode } from 'react'
import { Link, Route, Routes, useParams } from 'react-router-dom'
import { FULL_SCOPE, GivenLens, useLens, type Lens } from '../../lens'
import { useStore } from '../../store'
import type { Category } from '../../../../shared/model'
import type { Rule } from '../../../../shared/rules'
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
  app: ['One calm page', 'Compact top and one switch', 'Cards, limit and pattern first', 'Your design'],
}

export default function DevDash() {
  return (
    <Routes>
      <Route path="w/*" element={<Page fx="worst" />} />
      <Route path="me/*" element={<MyPage />} />
      <Route path="*" element={<Page fx="normal" />} />
    </Routes>
  )
}

type Mode = Fx | 'me'
const SUFFIX: Record<Mode, string> = { normal: '', worst: '/w', me: '/me' }

function useWhich() {
  const { group = 'hero', n = '1' } = useParams()
  const g: 'hero' | 'app' = group === 'app' ? 'app' : 'hero'
  const i = Math.min(g === 'app' ? 4 : 3, Math.max(1, Number(n) || 1))
  return { g, i }
}

/** Ratings changed, categories added and things moved on this page: kept here, never saved. */
function useEdits(onToast: (msg: string) => void) {
  const [ratings, setRatings] = useState<Record<string, number>>({})
  const [added, setAdded] = useState<Category[]>([])
  const [moves, setMoves] = useState<{ rules: Rule[]; to: string | null }[]>([])
  const same = (a: Rule, b: Rule) => a.field === b.field && a.op === b.op && a.value.toLowerCase() === b.value.toLowerCase()
  const apply = (base: Category[]) => {
    let cats = [...base, ...added].map((c) => (c.id in ratings ? { ...c, rating: ratings[c.id] } : c))
    for (const m of moves) cats = cats.map((c) => {
      const kept = c.rules.filter((x) => !m.rules.some((r) => same(x, r)))
      return { ...c, rules: c.id === m.to ? [...kept, ...m.rules] : kept }
    })
    return cats
  }
  const rate = (id: string, v: number) => setRatings((r) => ({ ...r, [id]: v }))
  const move: NonNullable<AppActions['move']> = (label, rules, to) => {
    let target: string | null
    if (to && typeof to === 'object') {
      const c: Category = { id: `new-${Date.now()}`, parent_id: null, name: to.name, rating: to.rating, color: null, rules: [], position: 999 }
      setAdded((a) => [...a, c])
      target = c.id
      onToast(`${label} → ${to.name}`)
    } else {
      target = to
      onToast(to ? `${label} moved` : `${label} → Not sorted`)
    }
    setMoves((m) => [...m, { rules, to: target }])
  }
  return { apply, rate, move, key: JSON.stringify([ratings, added.length, moves.length]) }
}

function Page({ fx }: { fx: Fx }) {
  const { g, i } = useWhich()
  const [snack, setSnack] = useState<Snack | null>(null)
  const ed = useEdits((msg) => setSnack({ id: Date.now(), msg }))
  const devices = useMemo(() => devicesOf(fx), [fx])
  const lens = useMemo<Lens>(() => ({
    owner: `dev:${fx}`, base: `/dev/${g}/${i}${SUFFIX[fx]}`, readOnly: false, name: null, dsm: DSM,
    devices, deviceMap: new Map(devices.map((d) => [d.id, d])), aliases: new Map(),
    catIndex: indexCategories(ed.apply(categoriesOf(fx)), 5), scope: FULL_SCOPE,
    page: async (from, to, k) => (k > 0 ? [] : eventsBetween(fx, from, to)),
    blocks: async (from, to) => blocksBetween(from, to),
  }), [fx, g, i, devices, ed.key]) // eslint-disable-line react-hooks/exhaustive-deps
  const blockSets = useMemo(() => blockSetsOf(), [])
  return <Frame mode={fx} lens={lens} blockSets={blockSets} rate={ed.rate} move={ed.move} snack={snack} setSnack={setSnack} />
}

/** Your own account, read the same way the Dashboard reads it. Changes made here stay on this page. */
function MyPage() {
  const { g, i } = useWhich()
  const own = useLens()
  const { categories, settings, blockSets, loaded } = useStore()
  const [snack, setSnack] = useState<Snack | null>(null)
  const ed = useEdits((msg) => setSnack({ id: Date.now(), msg }))
  const lens = useMemo<Lens>(() => ({
    ...own, base: `/dev/${g}/${i}/me`,
    catIndex: indexCategories(ed.apply(categories), settings?.uncategorized_rating ?? 5),
  }), [own, g, i, categories, settings?.uncategorized_rating, ed.key]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!loaded) return <div className="loading">Loading…</div>
  return <Frame mode="me" lens={lens} blockSets={blockSets} rate={ed.rate} move={ed.move} snack={snack} setSnack={setSnack} />
}

function Frame({ mode, lens, blockSets, rate, move, snack, setSnack }: {
  mode: Mode; lens: Lens; blockSets: AppActions['blockSets']; rate: AppActions['rate']; move: AppActions['move']
  snack: Snack | null; setSnack: (s: Snack | null) => void
}) {
  const { g, i } = useWhich()
  const actions = useMemo<AppActions>(() => ({
    blockSets, rate, move,
    openProfile: (id) => setSnack({ id: Date.now(), msg: id ? 'Opens the profile with this limit' : 'Opens a new profile with this app' }),
  }), [blockSets, rate, move]) // eslint-disable-line react-hooks/exhaustive-deps
  const base = `/dev/${g}/${i}`
  const tab = (m: Mode, label: ReactNode) => <Link className={cx('state', mode === m && 'on')} to={`${base}${SUFFIX[m]}`}>{label}</Link>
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
          {NAMES[g].map((_, j) => j + 1).map((k) => <Link key={k} className={cx('state', k === i && 'on')} to={`/dev/${g}/${k}${SUFFIX[mode]}`}>{k} · {NAMES[g][k - 1]}</Link>)}
        </div>
        <div className="dev-dash-links">
          {tab('me', 'Your data')}{tab('normal', 'Normal')}{tab('worst', 'Worst case')}
          <Link className="state" to={`/dev/${g === 'hero' ? 'app' : 'hero'}/1${SUFFIX[mode]}`}>{g === 'hero' ? 'App detail' : 'Hero card'} variations</Link>
        </div>
      </nav>
      <SnackbarHost snack={snack} onDismiss={() => setSnack(null)} />
    </GivenLens>
  )
}
