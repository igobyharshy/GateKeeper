// Bridge for the Windows app's own small windows (block window, pause): Quick Strict and closing.
import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('GatekeeperWindow', {
  quickLock: (minutes: number): Promise<{ until?: number; error?: string }> => ipcRenderer.invoke('gk:win-quick', Number(minutes)),
  done: (ok: boolean) => ipcRenderer.send('gk:win-done', !!ok),
})
