import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/roboto/400.css'
import '@fontsource/roboto/500.css'
import '@fontsource/roboto/700.css'
import './styles/tokens.css'
import './styles/themes.css'
import './styles/base.css'
import './styles/app.css'
import './styles/v2.css'
import './styles/phone.css'
import './styles/partners-phone.css'
import './styles/settings-phone.css'
import './styles/blocking-phone.css'
import './styles/dashboard-phone.css'
import App from './App'
import { inPhoneApp } from './phone'
import { keepFresh } from './fresh'

// In the phone app the page is the app: it doesn't zoom (Build 31). A browser keeps zoom.
if (inPhoneApp()) {
  document.querySelector('meta[name="viewport"]')?.setAttribute('content', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover')
  document.documentElement.classList.add('in-app')
}

keepFresh()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
