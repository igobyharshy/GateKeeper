// The background script in Firefox for Android: no `windows` API. Runs the real background.ts on a
// fake browser and checks it starts, tracks the active tab, stops when the page leaves the screen,
// and tells the popup which site you were on when the popup is a tab of its own.
import assert from 'node:assert/strict'

type Fn = (...a: any[]) => any
const listeners: Record<string, Fn[]> = {}
const ev = (name: string) => ({ addListener: (f: Fn) => (listeners[name] ??= []).push(f) })
const store: Record<string, any> = {}
let tabs: any[] = [
  { id: 1, active: true, url: 'https://m.youtube.com/watch?v=abc', title: 'A video - YouTube', lastAccessed: 2, incognito: false },
  { id: 2, active: false, url: 'https://example.org/', title: 'Example', lastAccessed: 1, incognito: false },
]

;(globalThis as any).chrome = {
  runtime: { getManifest: () => ({ version: '26.0' }), getURL: (p: string) => `moz-extension://test/${p}`, onInstalled: ev('installed'), onStartup: ev('startup'), onMessage: ev('message') },
  storage: {
    local: {
      get: async (k: any) => (k == null ? structuredClone(store) : typeof k === 'string' ? { [k]: structuredClone(store[k]) } : {}),
      set: async (o: any) => void Object.assign(store, structuredClone(o)),
    },
    onChanged: ev('changed'),
  },
  alarms: { get: async () => null, create: () => {}, onAlarm: ev('alarm') },
  tabs: {
    query: async (q: any) => tabs.filter((t) => (q.active == null || t.active === q.active)),
    get: async (id: number) => tabs.find((t) => t.id === id) ?? Promise.reject(new Error('no tab')),
    update: async () => {},
    onActivated: ev('activated'), onUpdated: ev('updated'), onRemoved: ev('removed'),
  },
  idle: { setDetectionInterval: () => {}, onStateChanged: ev('idle') },
  webNavigation: { onBeforeNavigate: ev('nav') },
  permissions: { contains: async () => true },
  // no `windows`: Firefox for Android
}
Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'Mozilla/5.0 (Android 15; Mobile; rv:146.0) Gecko/146.0 Firefox/146.0' }, configurable: true })

const settle = () => new Promise((r) => setTimeout(r, 30))
const message = (msg: any, tabId?: number) =>
  new Promise((reply) => listeners.message[0](msg, tabId == null ? {} : { tab: tabs.find((t) => t.id === tabId) }, reply))

await import('../src/background')
await settle()

assert.ok(listeners.message?.length, 'the background starts on a browser without windows (it used to stop at windows.onFocusChanged)')
assert.ok(listeners.updated?.length && listeners.nav?.length && listeners.removed?.length, 'tab, navigation and removal events are wired up')

// The active tab counts.
listeners.activated[0]({ tabId: 1 })
await settle()
assert.equal(store.seg?.tabId, 1, 'the active tab is tracked')
assert.equal(store.frontWeb, 1)

// Firefox goes to the background (or the screen turns off): the page says so and counting stops.
store.seg.start -= 60_000 // a minute on the video
await message({ t: 'vis', hidden: true }, 1)
assert.equal(store.seg, null, 'nothing counts while Firefox is off screen')
assert.ok((store.today?.sites?.['youtube.com'] ?? 0) >= 59, 'the minute before was counted, as youtube.com (not m.youtube.com)')

// Back on screen: counting resumes.
await message({ t: 'vis', hidden: false }, 1)
assert.equal(store.seg?.tabId, 1, 'counting resumes when Firefox is back on screen')

// The popup opened as a tab of its own: it still learns which site you were on.
tabs = [{ id: 3, active: true, url: 'moz-extension://test/popup.html', title: 'Gatekeeper', lastAccessed: 3, incognito: false }, { ...tabs[0], active: false }, tabs[1]]
listeners.activated[0]({ tabId: 3 })
await settle()
assert.equal(store.seg, null, 'the popup itself is not counted')
const front: any = await message({ t: 'frontTab' })
assert.equal(front?.id, 1, 'the popup is told about the YouTube tab')

console.log('android: all passed')
