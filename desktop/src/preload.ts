// Bridge the hosted web app uses to hand its session to the Windows app (see web/src/supabase.ts).
import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('GatekeeperDesktop', {
  setSession: (json: string) => ipcRenderer.send('gk:setSession', String(json)),
  info: (): string => ipcRenderer.sendSync('gk:info'),
  retry: () => ipcRenderer.send('gk:retry'),
})
