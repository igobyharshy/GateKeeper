// Bridge the hosted web app uses to hand its session to the Windows app (see web/src/supabase.ts).
import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('GatekeeperDesktop', {
  setSession: (json: string) => ipcRenderer.send('gk:setSession', String(json)),
  info: (): string => ipcRenderer.sendSync('gk:info'),
  retry: () => ipcRenderer.send('gk:retry'),
})

// The dashboard announces profile changes to the extension this way; the Windows app listens too.
window.addEventListener('message', (e) => {
  if (e.source === window && e.data?.type === 'gatekeeper:block-sets-changed') ipcRenderer.send('gk:refresh')
})
