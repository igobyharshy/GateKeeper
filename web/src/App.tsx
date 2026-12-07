import { useEffect } from 'react'
import { BrowserRouter, Navigate, NavLink, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import { StoreProvider, useStore } from './store'
import { host } from './supabase'
import { useApplyAppearance } from './theme'
import { Icon, type IconName } from './ui/Icon'
import { IBtn, TooltipLayer, cx } from './ui/kit'
import { DashboardPage } from './pages/Dashboard'
import { addKey } from './data'
import { CreateProfile, ProfileEditor } from './pages/ProfileEditor'
import Blocking from './pages/Profiles'
import { HideSiteEditor } from './pages/Distractions'
import { StrictChip, StrictPage } from './strict'
import Categories from './pages/Categories'
import Settings from './pages/Settings'
import Login from './pages/Login'
import { JoinPage, PartnerRoutes, PartnersPage } from './pages/Partners'
import { useAsks, useUnseenBlocks } from './asks'

/** Each page's icon, outlined, and filled while you're on it. */
const NAV: { to: string; icon: IconName; on: IconName; label: string; match: RegExp }[] = [
  { to: '/', icon: 'dashboard', on: 'dashboardFill', label: 'Dashboard', match: /^\/((day|week|month|range)(\/.*)?)?$/ },
  { to: '/blocking', icon: 'block', on: 'blockFill', label: 'Blocking', match: /^\/blocking/ },
  { to: '/partners', icon: 'group', on: 'groupFill', label: 'Partners', match: /^\/(partners|join)/ },
]
const SETTINGS = { to: '/settings', icon: 'settings' as IconName, label: 'Settings', match: /^\/(settings|categories)/ }

function NavItems({ cls, ind }: { cls: string; ind?: boolean }) {
  const { pathname } = useLocation()
  // A partner asking you to unlock their Strict Mode: a dot on Partners (Build 35).
  const asks = useAsks().theirs.length
  const unseen = useUnseenBlocks()
  const asking = asks > 0 || unseen > 0
  return (
    <>
      {NAV.map((n) => (
        <NavLink key={n.to} to={n.to} className={cx(cls, n.match.test(pathname) && 'on')} aria-current={n.match.test(pathname) ? 'page' : undefined}>
          {ind ? <span className="ind"><Icon name={n.match.test(pathname) ? n.on : n.icon} />{asking && n.to === '/partners' && <i className="nav-dot" />}</span>
            : <span className="nav-ico"><Icon name={n.match.test(pathname) ? n.on : n.icon} />{asking && n.to === '/partners' && <i className="nav-dot" />}</span>}{n.label}
        </NavLink>
      ))}
    </>
  )
}

function Sidebar() {
  const nav = useNavigate()
  const { pathname } = useLocation()
  return (
    <aside className="side" aria-label="Sidebar">
      <div className="side-top">
        <button className="side-brand state" onClick={() => nav('/')} aria-label="Gatekeeper home">
          <span className="brand-logo big"><Icon name="shield" /></span><span className="t-ts">Gatekeeper</span>
        </button>
      </div>
      <nav className="nav">
        <NavItems cls="nav-item state" />
      </nav>
      <div className="grow" />
      <StrictChip />
      <nav className="nav">
        <NavLink to={SETTINGS.to} className={cx('nav-item state', SETTINGS.match.test(pathname) && 'on')}><Icon name={SETTINGS.match.test(pathname) ? 'settingsFill' : 'settings'} />Settings</NavLink>
      </nav>
    </aside>
  )
}

function MobileTop() {
  const nav = useNavigate()
  const { pathname } = useLocation()
  const on = SETTINGS.match.test(pathname)
  return (
    <header className="m-top">
      <span className="brand"><span className="brand-logo big"><Icon name="shield" /></span>Gatekeeper</span>
      <span className="spacer" />
      <IBtn icon={on ? 'settingsFill' : 'settings'} label="Settings" kind={on ? 'selected' : undefined} onClick={() => nav('/settings')} />
    </header>
  )
}

function BottomNav() {
  return (
    <nav className="m-nav" aria-label="Pages">
      <NavItems cls="" ind />
    </nav>
  )
}

/**
 * Inside the Android app the native bar is the navigation: it switches pages through
 * window.gkNavigate, and native Settings changes the theme through window.gkSetAppearance.
 */
function NativeBridge() {
  const navigate = useNavigate()
  const { appearance, saveSettings } = useStore()
  useEffect(() => {
    const w = window as any
    w.gkNavigate = (path: string, replace = false) => navigate(path, { replace })
    w.gkSetAppearance = (json: string) => {
      try {
        saveSettings({ appearance: { ...appearance, ...JSON.parse(json) } })
      } catch {
        /* bad input */
      }
    }
  }, [navigate, appearance, saveSettings])
  return null
}

function Shell() {
  const { session, ready, message, appearance } = useStore()
  useApplyAppearance(appearance)
  // Android apps from before Build 26 drew their own bars around the page; newer ones show the
  // web app's own mobile layout, the same as in a phone's browser.
  const android = host() === 'android'
  const embed = android && !window.GatekeeperAndroid?.syncNow
  if (!ready) return <div className="loading">Loading…</div>
  if (!session) return <Login />
  return (
    <div className={cx('app', embed && 'embed')}>
      <Sidebar />
      <MobileTop />
      {android && <NativeBridge />}
      <main className="main">
        <div className="content">
          <Routes>
            <Route path="/" element={<DashboardPage span="day" />} />
            <Route path="/day/:key" element={<DashboardPage span="day" />} />
            <Route path="/week" element={<DashboardPage span="week" />} />
            <Route path="/week/:key" element={<DashboardPage span="week" />} />
            <Route path="/month" element={<DashboardPage span="month" />} />
            <Route path="/month/:key" element={<DashboardPage span="month" />} />
            <Route path="/range/:from/:to" element={<DashboardPage span="custom" />} />
            {/* Build 22 had Week and Month on their own page. */}
            <Route path="/trends" element={<Navigate to="/week" replace />} />
            <Route path="/trends/:span" element={<TrendsRedirect />} />
            <Route path="/trends/:span/:key" element={<TrendsRedirect />} />
            {/* Before Build 22 a day had its own report page next to the dashboard. */}
            <Route path="/reports" element={<ReportsRedirect />} />
            <Route path="/reports/:span/:key" element={<ReportsRedirect />} />
            <Route path="/blocking" element={<Blocking />} />
            <Route path="/blocking/phone/*" element={<Navigate to="/blocking" replace />} />
            <Route path="/blocking/browser/new" element={<CreateProfile />} />
            <Route path="/blocking/browser/:id" element={<ProfileEditor />} />
            <Route path="/blocking/hide/:site" element={<HideSiteEditor />} />
            <Route path="/blocking/strict" element={<StrictPage />} />
            <Route path="/blocking/:id" element={<LegacyBlockSet />} />
            {/* Build 8 called it Profiles: old links and the Build 8 apps still use these. */}
            <Route path="/profiles" element={<Navigate to="/blocking" replace />} />
            <Route path="/profiles/*" element={<ProfilesRedirect />} />
            <Route path="/partners" element={<PartnersPage />} />
            <Route path="/partners/:id/*" element={<PartnerRoutes />} />
            <Route path="/shareables/*" element={<Navigate to="/partners" replace />} />
            <Route path="/join" element={<Navigate to="/partners" replace />} />
            <Route path="/join/:code" element={<JoinPage />} />
            <Route path="/categories" element={<Categories />} />
            <Route path="/categories/:id" element={<Categories />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/settings/:section" element={<Settings />} />
            <Route path="/activity" element={<Navigate to="/week" replace />} />
            <Route path="/devices" element={<Navigate to="/settings/devices" replace />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>
      </main>
      <BottomNav />
      {message && <div className="snackbar" role="status">{message}</div>}
      <TooltipLayer />
    </div>
  )
}

export default function App() {
  return (
    <StoreProvider>
      <BrowserRouter>
        <Shell />
      </BrowserRouter>
    </StoreProvider>
  )
}

function LegacyBlockSet() {
  const id = location.pathname.split('/').pop()
  return <Navigate to={`/blocking/browser/${id}`} replace />
}

function ProfilesRedirect() {
  return <Navigate to={location.pathname.replace(/^\/profiles/, '/blocking') + location.search} replace />
}

function ReportsRedirect() {
  const { span, key } = useParams()
  const view = new URLSearchParams(location.search).get('view')
  if (span === 'day' && key) return <Navigate to={`/day/${key}`} replace />
  if (span === 'week' && key) return <Navigate to={`/week/${addKey(key, 6)}`} replace />
  if (span === 'month' && key) return <Navigate to={`/month/${key.slice(0, 7)}`} replace />
  return <Navigate to={view === 'monthly' ? '/month' : '/week'} replace />
}

function TrendsRedirect() {
  const { span, key } = useParams()
  return <Navigate to={span === 'month' ? (key ? `/month/${key.slice(0, 7)}` : '/month') : key ? `/week/${key}` : '/week'} replace />
}
