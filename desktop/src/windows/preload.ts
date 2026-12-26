// Bridge for the Windows app's own small windows (block window, pause, check, timer chip).
import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('GatekeeperWindow', {
  quickLock: (minutes: number): Promise<{ until?: number; error?: string }> => ipcRenderer.invoke('gk:win-quick', Number(minutes)),
  lengths: (x: number, y: number, now: number): Promise<number | null> => ipcRenderer.invoke('gk:win-lengths', Number(x), Number(y), Number(now)),
  fit: (height: number) => ipcRenderer.send('gk:win-fit', Number(height)),
  done: (ok: boolean, minutes?: number) => ipcRenderer.send('gk:win-done', !!ok, minutes ?? undefined),
  // The timer chip: what to show, dragging, and its menu.
  onTimer: (cb: (v: unknown) => void) => ipcRenderer.on('gk:timer', (_e, v) => cb(v)),
  move: (dx: number, dy: number) => ipcRenderer.send('gk:timer-move', Number(dx), Number(dy)),
  moved: () => ipcRenderer.send('gk:timer-moved'),
  menu: () => ipcRenderer.send('gk:timer-menu'),
  size: (w: number, h: number) => ipcRenderer.send('gk:timer-size', Number(w), Number(h)),
})
