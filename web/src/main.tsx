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
import './styles/desktop.css'
import './styles/pc.css'
import './styles/pc-dash.css'
import './styles/pc-block.css'
import './styles/pc-pages.css'
import './styles/pc-bento.css'
import App from './App'
import { inPhoneApp } from './phone'
import { installRipple } from './ui/ripple'

// In the phone app the page is the app: it doesn't zoom (Build 31). A browser keeps zoom.
if (inPhoneApp()) {
  document.querySelector('meta[name="viewport"]')?.setAttribute('content', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover')
  document.documentElement.classList.add('in-app')
}

installRipple()

// EXPERIMENT: ?look=compact (or ?look=roomy) picks the bento dashboard's density; it is remembered.
{
  const look = new URLSearchParams(location.search).get('look')
  if (look) localStorage.setItem('gk-look', look)
  if ((look ?? localStorage.getItem('gk-look')) === 'compact') document.documentElement.classList.add('bento-compact')
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
