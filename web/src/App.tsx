import { useEffect } from 'react'
import { BrowserRouter, Navigate, NavLink, Route, Routes, useNavigate } from 'react-router-dom'
import { StoreProvider, useStore } from './store'
import { host } from './supabase'
import { useApplyAppearance, effectiveDark } from './theme'
import { Icon, type IconName } from './ui/Icon'
import { IBtn, TooltipLayer, cx } from './ui/kit'
import { deviceIcon, machinesOf, shortDevice } from './report/parts'
import Dashboard from './pages/Dashboard'
import Reports from './pages/Reports'
import { DayReport, MonthReport, WeekReport } from './pages/ReportDetail'
import { BlockSetEditor } from './pages/Blocking'
import Blocking, { PhoneProfileEditor } from './pages/Profiles'
import { HideSiteEditor } from './pages/Distractions'
import { StrictChip, StrictPage } from './strict'
import Categories from './pages/Categories'
import Settings from './pages/Settings'
import Login from './pages/Login'

const NAV: { to: string; icon: IconName; label: string; short?: string; end?: boolean }[] = [
  { to: '/', icon: 'dashboard', label: 'Dashboard', end: true },
  { to: '/reports', icon: 'insights', label: 'Usage reports', short: 'Reports' },
  { to: '/blocking', icon: 'block', label: 'Blocking' },
  { to: '/categories', icon: 'category', label: 'Categories' },
  { to: '/settings', icon: 'settings', label: 'Settings' },
]

function online(lastSeen?: string | null) {
  return !!lastSeen && Date.now() - new Date(lastSeen).getTime() < 10 * 60_000
}

function Sidebar() {
  const { devices, settings, session, appearance, saveSettings } = useStore()
  const nav = useNavigate()
  const dark = effectiveDark(appearance.theme)
  const name = settings?.display_name || session?.user.email?.split('@')[0] || 'You'
  return (
    <aside className="side" aria-label="Sidebar">
      <div className="side-top">
        <button className="side-brand state" onClick={() => nav('/')} aria-label="Gatekeeper home">
          <span className="brand-logo big"><Icon name="shield" /></span><span className="t-ts">Gatekeeper</span>
        </button>
        <IBtn sm icon={dark ? 'light' : 'dark'} label={dark ? 'Light theme' : 'Dark theme'}
          onClick={() => saveSettings({ appearance: { ...appearance, theme: dark ? 'light' : 'dark' } })} />
      </div>
      <nav className="nav" style={{ marginTop: 8 }}>
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => cx('nav-item state', isActive && 'on')}>
            <Icon name={n.icon} />{n.label}
          </NavLink>
        ))}
      </nav>
      {devices.length > 0 && (
        <>
          <div className="side-section">Devices</div>
          {machinesOf(devices).flatMap(({ machine, browsers }) => [machine, ...browsers]).map((d) => (
            <NavLink key={d.id} to="/settings/devices" className={cx('side-device state', d.parent_id && devices.some((x) => x.id === d.parent_id) && 'sub')} title={d.last_seen_at ? `Last synced ${new Date(d.last_seen_at).toLocaleString()}` : 'Not synced yet'}>
              <Icon name={deviceIcon(d.kind)} /><span className="ellipsis">{shortDevice(d)}</span><span className={cx('live', !online(d.last_seen_at) && 'off')} />
            </NavLink>
          ))}
        </>
      )}
      <div className="grow" />
      <StrictChip />
      <div className="side-foot">
        <button className="side-profile state" onClick={() => nav('/settings/account')} aria-label="Account">
          <span className="avatar sm">{name.charAt(0).toUpperCase()}</span>
          <span className="t-ts ellipsis grow">{name}</span>
        </button>
        <IBtn sm icon="settings" label="Settings" onClick={() => nav('/settings')} />
      </div>
    </aside>
  )
}

function MobileTop() {
  const nav = useNavigate()
  return (
    <header className="m-top">
      <span className="brand"><span className="brand-logo big"><Icon name="shield" /></span>Gatekeeper</span>
      <span className="spacer" />
      <IBtn icon="settings" label="Settings" onClick={() => nav('/settings')} />
    </header>
  )
}

function BottomNav() {
  return (
    <nav className="m-nav" aria-label="Pages">
      {NAV.filter((n) => n.to !== '/settings').map((n) => (
        <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => cx(isActive && 'on')}>
          <span className="ind"><Icon name={n.icon} /></span>{n.short ?? n.label}
        </NavLink>
      ))}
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
  const embed = host() === 'android'
  if (!ready) return <div className="loading">Loading…</div>
  if (!session) return <Login />
  return (
    <div className={cx('app', embed && 'embed')}>
      <Sidebar />
      <MobileTop />
      {embed && <NativeBridge />}
      <main className="main">
        <div className="content">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/reports" element={<Reports />} />
            <Route path="/reports/day/:key" element={<DayReport />} />
            <Route path="/reports/week/:key" element={<WeekReport />} />
            <Route path="/reports/month/:key" element={<MonthReport />} />
            <Route path="/blocking" element={<Blocking side="computer" />} />
            <Route path="/blocking/phone" element={<Blocking side="phone" />} />
            <Route path="/blocking/browser/:id" element={<BlockSetEditor />} />
            <Route path="/blocking/phone/:device/:id" element={<PhoneProfileEditor />} />
            <Route path="/blocking/hide/:site" element={<HideSiteEditor />} />
            <Route path="/blocking/strict" element={<StrictPage />} />
            <Route path="/blocking/:id" element={<LegacyBlockSet />} />
            {/* Build 8 called it Profiles: old links and the Build 8 apps still use these. */}
            <Route path="/profiles" element={<Navigate to="/blocking" replace />} />
            <Route path="/profiles/*" element={<ProfilesRedirect />} />
            <Route path="/categories" element={<Categories />} />
            <Route path="/categories/:id" element={<Categories />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/settings/:section" element={<Settings />} />
            <Route path="/activity" element={<Navigate to="/reports" replace />} />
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
