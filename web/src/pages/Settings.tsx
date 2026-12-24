// Settings: one page of forms on a computer (settings/SettingsDesk.tsx); on a phone, a list of sections that
// are pages of their own (pages/SettingsPhone.tsx).
import { Navigate, useParams } from 'react-router-dom'
import { inPhoneApp } from '../phone'
import { SettingsDesktop } from '../settings/SettingsDesk'
import { STRICT_PATH } from '../strict'
import { useNarrow } from '../ui/kit'
import { PHONE_PAGES } from './SettingsPhone'

export default function Settings() {
  const { section = '' } = useParams()
  const phone = useNarrow()
  // Strict Mode moved to Blocking (the phone app and old links still open /settings/strict).
  if (section === 'protection' || section === 'strict') return <Navigate to={STRICT_PATH + location.search} replace />
  if (section === 'categories') return <Navigate to="/categories" replace />
  if (phone) {
    const Page = PHONE_PAGES[section] ?? PHONE_PAGES['']
    return <Page />
  }
  return <SettingsDesktop section={section || (inPhoneApp() ? 'phone' : 'general')} />
}
