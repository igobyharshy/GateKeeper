import { BrowserRouter, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { StoreProvider, useStore } from './store'
import { host } from './supabase'
import { Icon, ShapeDefs, Snackbar } from './components/ui'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Activity from './pages/Activity'
import Categories from './pages/Categories'
import Blocking, { BlockSetEditor } from './pages/Blocking'
import Devices from './pages/Devices'
import Settings from './pages/Settings'

const NAV = [
  { to: '/', icon: 'space_dashboard', label: 'Dashboard', end: true },
  { to: '/activity', icon: 'list_alt', label: 'Activity' },
  { to: '/categories', icon: 'account_tree', label: 'Categories' },
  { to: '/blocking', icon: 'block', label: 'Blocking' },
  { to: '/settings', icon: 'settings', label: 'Settings' },
]

/** Inside the Android app: the native bar switches between Dashboard and the app's own tabs, so the web pages get a chip row. */
function EmbedNav() {
  return (
    <nav className="embed-nav" aria-label="Pages">
      {[...NAV.slice(0, 4), { to: '/devices', icon: 'devices', label: 'Devices' }, NAV[4]].map((n) => (
        <NavLink key={n.to} to={n.to} end={'end' in n} className={({ isActive }) => `chip filter ${isActive ? 'on' : ''}`}>
          <Icon name={n.icon} />
          {n.label}
        </NavLink>
      ))}
    </nav>
  )
}

function NavItems() {
  return (
    <>
      {NAV.map((n) => (
        <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <span className="pill"><Icon name={n.icon} /></span>
          <span className="label-m">{n.label}</span>
        </NavLink>
      ))}
    </>
  )
}

function Shell() {
  const { session, ready, message } = useStore()
  const loc = useLocation()
  // Inside the Android app the native bottom bar is used, so the web one is hidden.
  const embed = host() === 'android' || new URLSearchParams(loc.search).get('embed') === 'android'
  if (!ready) return null
  if (!session) return <Login />
  return (
    <div className={`shell ${embed ? 'embed' : ''}`}>
      <nav className="rail">
        <div className="rail-logo"><img src="/icon.svg" width={40} height={40} alt="" /></div>
        <NavItems />
      </nav>
      <main className="main">
        {embed && <EmbedNav />}
        <Routes>
          <Route path="/" element={<Dashboard embed={embed} />} />
          <Route path="/activity" element={<Activity />} />
          <Route path="/categories" element={<Categories />} />
          <Route path="/blocking" element={<Blocking />} />
          <Route path="/blocking/:id" element={<BlockSetEditor />} />
          <Route path="/devices" element={<Devices />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Dashboard embed={embed} />} />
        </Routes>
      </main>
      <nav className="bottom-nav"><NavItems /></nav>
      <Snackbar message={message} />
    </div>
  )
}

export default function App() {
  return (
    <StoreProvider>
      <ShapeDefs />
      <BrowserRouter>
        <Shell />
      </BrowserRouter>
    </StoreProvider>
  )
}
