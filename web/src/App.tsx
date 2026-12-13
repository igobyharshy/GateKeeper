import { Suspense, lazy, useEffect, useLayoutEffect, useRef } from 'react'
import { BrowserRouter, Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import { StoreProvider, useStore } from './store'
import { host } from './supabase'
import { useApplyAppearance } from './theme'
import { Icon, type IconName } from './ui/Icon'
import { SnackbarHost, TooltipLayer, cx, useNarrow } from './ui/kit'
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
import { PersonPage } from './pages/partners/PersonPage'
import { usePartnersNeedYou as usePartnersNeedYouPhone } from './pages/partners/data'
import { useAsks, useUnseenBlocks } from './asks'
import { usePhoneInfo } from './phone'
import { useTellPhonePause } from './blocking/prefs'
import AnchorsRoute from './anchors/AnchorsPage'
import JournalRoute from './anchors/JournalPage'

/** /dev/kit: the phone kit in all its states (dev server only; not in production builds). */
const KitGallery = import.meta.env.DEV ? lazy(() => import('./dev/KitGallery')) : null
/** /dev/blocking/<screen>: the phone's Blocking screens with fake data. Unlinked, no sign-in, no network.
 *  Dev server and Vercel preview builds only (never production), like the dashboard's were. */
const DevBlocking = import.meta.env.DEV || (import.meta.env as { VITE_VERCEL_ENV?: string }).VITE_VERCEL_ENV === 'preview' ? lazy(() => import('./dev/blocking/DevBlocking')) : null
/** /dev/anchors/<screen>: "When you're blocked" (the block screen with it, the page, the journal) with fake data. Same gate. */
const DevAnchors = import.meta.env.DEV || (import.meta.env as { VITE_VERCEL_ENV?: string }).VITE_VERCEL_ENV === 'preview' ? lazy(() => import('./dev/anchors/DevAnchors')) : null
/** /dev/hero/<n> and /dev/app/<n>: the Dashboard's hero and app detail variations with made-up days (F-008, F-009). Same gate. */

/** Each page's icon, outlined, and filled while you're on it. */
interface Dest { to: string; icon: IconName; on: IconName; label: string; match: RegExp }
const NAV: Dest[] = [
  { to: '/', icon: 'dashboard', on: 'dashboardFill', label: 'Dashboard', match: /^\/((day|week|month|range)(\/.*)?)?$/ },
  { to: '/blocking', icon: 'block', on: 'blockFill', label: 'Blocking', match: /^\/blocking/ },
  { to: '/partners', icon: 'group', on: 'groupFill', label: 'Partners', match: /^\/(partners|join)/ },
]
const SETTINGS: Dest = { to: '/settings', icon: 'settings', on: 'settingsFill', label: 'Settings', match: /^\/(settings|categories)/ }
/** Phones: the four destinations of the navigation bar, which shows on these pages only (sub-pages have Back). */
const TABS = [...NAV, SETTINGS]
const TOP_LEVEL = /^\/(((day|week|month|range)(\/.*)?)?|blocking|partners|settings)\/?$/

/** A partner asking you to unlock their Strict Mode, or a block you haven't seen (Build 35). */
function usePartnersNeedYou(): boolean {
  const asks = useAsks().theirs.length
  const unseen = useUnseenBlocks()
  return asks > 0 || unseen > 0
}

function Sidebar() {
  const nav = useNavigate()
  const { pathname } = useLocation()
  const asking = usePartnersNeedYou()
  return (
    <aside className="side" aria-label="Sidebar">
      <div className="side-top">
        <button className="side-brand state" onClick={() => nav('/')} aria-label="Gatekeeper home">
          <span className="brand-logo big"><Icon name="shield" /></span><span className="t-ts">Gatekeeper</span>
        </button>
      </div>
      <nav className="nav">
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} className={cx('nav-item state', n.match.test(pathname) && 'on')} aria-current={n.match.test(pathname) ? 'page' : undefined}>
            <span className="nav-ico"><Icon name={n.match.test(pathname) ? n.on : n.icon} />{asking && n.to === '/partners' && <i className="nav-dot" />}</span>{n.label}
          </NavLink>
        ))}
      </nav>
      <div className="grow" />
      <StrictChip />
      <nav className="nav">
        <NavLink to={SETTINGS.to} className={cx('nav-item state', SETTINGS.match.test(pathname) && 'on')}><Icon name={SETTINGS.match.test(pathname) ? 'settingsFill' : 'settings'} />Settings</NavLink>
      </nav>
    </aside>
  )
}

/** Phones: the M3 navigation bar. A dot marks a destination that needs you. */
function NavBar() {
  const { pathname } = useLocation()
  const partners = usePartnersNeedYouPhone()
  // The phone reports blocking off when Android took a permission back (S7; older apps don't say).
  const blockingOff = usePhoneInfo()?.blockingOff === true
  return (
    <nav className="navbar" aria-label="Pages">
      {TABS.map((n) => {
        const on = n.match.test(pathname)
        const dot = (n === SETTINGS && blockingOff) || (n.to === '/partners' && partners)
        return (
          <Link key={n.to} to={n.to} replace className={cx(on && 'on')} aria-current={on ? 'page' : undefined} aria-label={dot ? `${n.label}, needs attention` : undefined}>
            <span className="ind"><Icon name={on ? n.on : n.icon} />{dot && <i className="nav-badge" />}</span>{n.label}
          </Link>
        )
      })}
    </nav>
  )
}

const PAGE_ANIMS = ['page-push', 'page-pop', 'page-fade']
const PAGE_ANIM_MS = 300
/** How deep a page is: a person's page (/partners/p/:id) is one level under the list and their days (/partners/:id) one under that. */
const depth = (path: string) => (TOP_LEVEL.test(path) ? 0 : path.replace(/^\/partners\/p\/[^/]+/, '/p').split('/').filter(Boolean).length)
const tabOf = (path: string) => TABS.find((t) => t.match.test(path))
/**
 * Phones: each new page starts at the top; a sub-page slides in (and back out on the way back), a
 * tab fades in. Only the content moves, never the bars.
 */
function usePageMotion(content: React.RefObject<HTMLDivElement | null>, phone: boolean) {
  const loc = useLocation()
  // A device picked in a list (?d=…, Strict Mode) is a page one level under the list.
  const pathname = loc.pathname + (new URLSearchParams(loc.search).has('d') ? '/d' : '')
  const prev = useRef(pathname)
  useLayoutEffect(() => {
    const from = prev.current
    prev.current = pathname
    const el = content.current
    if (!phone || !el || from === pathname) return
    document.querySelector('.main')?.scrollTo({ top: 0 })
    const [a, b] = [depth(from), depth(pathname)]
    const anim = b > a ? 'page-push' : b < a ? 'page-pop' : b > 0 ? 'page-push' : tabOf(pathname) !== tabOf(from) ? 'page-fade' : null
    if (!anim) return
    el.classList.remove(...PAGE_ANIMS)
    void el.offsetWidth // restarts the animation
    el.classList.add(anim)
    // Content that arrives later must not slide in again.
    const t = window.setTimeout(() => el.classList.remove(anim), PAGE_ANIM_MS)
    return () => window.clearTimeout(t)
  }, [pathname, phone, content])
}

/** Computers: the document title by section (on phones each page's TopBar sets it). */
const PAGE_TITLES: [RegExp, string][] = [
  [NAV[0].match, 'Dashboard'], [/^\/blocking/, 'Blocking'], [/^\/(partners|join)/, 'Partners'], [/^\/categories/, 'Categories'], [/^\/settings/, 'Settings'],
]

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
  const { session, ready, snack, dismissToast, appearance } = useStore()
  useApplyAppearance(appearance)
  useTellPhonePause()
  const phone = useNarrow()
  const { pathname } = useLocation()
  const content = useRef<HTMLDivElement>(null)
  usePageMotion(content, phone)
  useEffect(() => { document.documentElement.classList.toggle('phone', phone) }, [phone])
  // Phones: each page's top bar names the document; computers name it by section.
  useEffect(() => { if (!phone) document.title = `${PAGE_TITLES.find(([m]) => m.test(pathname))?.[1] ?? 'Dashboard'} · Gatekeeper` }, [phone, pathname])
  // Android apps from before Build 26 drew their own bars around the page; newer ones show the
  // web app's own mobile layout, the same as in a phone's browser.
  const android = host() === 'android'
  const embed = android && !window.GatekeeperAndroid?.syncNow
  if (DevBlocking && pathname.startsWith('/dev/blocking')) return (
    <div className="app dev-blocking">
      <main className="main"><div className="content"><Suspense><Routes><Route path="/dev/blocking/:screen?" element={<DevBlocking />} /></Routes></Suspense></div></main>
      <TooltipLayer />
    </div>
  )
  if (DevAnchors && pathname.startsWith('/dev/anchors')) return (
    <div className="app dev-blocking">
      <main className="main"><div className="content"><Suspense><Routes><Route path="/dev/anchors/:screen?" element={<DevAnchors />} /></Routes></Suspense></div></main>
      <TooltipLayer />
    </div>
  )
  if (!ready) return <div className="loading">Loading…</div>
  if (!session) return <Login />
  return (
    <div className={cx('app', embed && 'embed')}>
      <Sidebar />
      {android && <NativeBridge />}
      <main className="main">
        <div className="content" ref={content}>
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
            <Route path="/blocking/anchors" element={<AnchorsRoute />} />
            <Route path="/blocking/anchors/journal" element={<JournalRoute />} />
            <Route path="/blocking/:id" element={<LegacyBlockSet />} />
            {/* Build 8 called it Profiles: old links and the Build 8 apps still use these. */}
            <Route path="/profiles" element={<Navigate to="/blocking" replace />} />
            <Route path="/profiles/*" element={<ProfilesRedirect />} />
            <Route path="/partners" element={<PartnersPage />} />
            <Route path="/partners/p/:id" element={<PersonPage />} />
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
            {KitGallery && <Route path="/dev/kit" element={<Suspense><KitGallery /></Suspense>} />}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>
      </main>
      {phone && TOP_LEVEL.test(pathname) && <NavBar />}
      <SnackbarHost snack={snack} onDismiss={dismissToast} />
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
