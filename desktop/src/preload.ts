// Bridge the hosted web app uses to hand its session to the Windows app (see web/src/supabase.ts).
import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('GatekeeperDesktop', {
  setSession: (json: string) => ipcRenderer.send('gk:setSession', String(json)),
  info: (): string => ipcRenderer.sendSync('gk:info'),
  retry: () => ipcRenderer.send('gk:retry'),
  /** Pause or resume tracking (the dashboard's health card resumes it; pausing goes through the tray's pause). */
  setPaused: (on: boolean) => ipcRenderer.send('gk:setPaused', !!on),
  /** Settings › This computer: the flow timer and the check (this PC only). */
  getFlow: (): string => ipcRenderer.sendSync('gk:getFlow'),
  setFlow: (json: string): string => ipcRenderer.sendSync('gk:setFlow', String(json)),
  previewTimer: () => ipcRenderer.send('gk:previewTimer'),
  /** The page is the title bar: what colour Windows' three buttons are on it ("#rrggbb"). */
  setTitleBar: (symbol: string) => ipcRenderer.send('gk:titleBar', String(symbol)),
  /** Settings › This computer: Gatekeeper locked in this computer's browsers (Build 36+). */
  browsers: (): Promise<{ on: boolean; browsers: { key: string; name: string; state: string }[] }> => ipcRenderer.invoke('gk:browsers'),
  setBrowserLock: (on: boolean): Promise<{ ok: boolean; error?: string }> => ipcRenderer.invoke('gk:setBrowserLock', !!on),
  /** Updates from inside the app (src/update.ts): {state, current, latest?, progress?, error?}. */
  update: (): string => ipcRenderer.sendSync('gk:update'),
  checkUpdate: () => ipcRenderer.send('gk:checkUpdate'),
  installUpdate: () => ipcRenderer.send('gk:installUpdate'),
  cancelUpdate: () => ipcRenderer.send('gk:cancelUpdate'),
})

// The update offer follows the check and the download as they happen.
ipcRenderer.on('gk:update-changed', () => window.dispatchEvent(new Event('gatekeeper:update')))

// The dashboard announces profile changes to the extension this way; the Windows app listens too.
window.addEventListener('message', (e) => {
  if (e.source === window && e.data?.type === 'gatekeeper:block-sets-changed') ipcRenderer.send('gk:refresh')
})
