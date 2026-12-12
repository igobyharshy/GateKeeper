// Fake days for the dashboard's dev pages (/dev/hero/…, /dev/app/…): generic devices and apps, the
// same every time for a given day, made up on the page. Nothing here is anyone's real data.
//   normal: a computer (with its browser) and a phone, a few hours a day, 60 days back.
//   worst:  ten devices, one with a very long name, an app with a very long name, an empty day
//           (two days ago) and a day with only the phone (three days ago).
import { DEFAULT_BLOCK_CONFIG, type BlockEvent, type BlockSet, type Category, type Device } from '../../../../shared/model'
import type { EventRow } from '../../lens'
import { addKey, iso, parseIso, todayKey } from '../../data'

export type Fx = 'normal' | 'worst'
/** Days start at 4 AM, so a late night stays on its day. */
export const DSM = 240
const MIN = 60_000

export const CATEGORIES: Category[] = [
  { id: 'c-social', parent_id: null, name: 'Social media', rating: 0, rules: [], position: 0 },
  { id: 'c-video', parent_id: null, name: 'Video', rating: 2, rules: [], position: 1 },
  { id: 'c-games', parent_id: null, name: 'Games', rating: 4, rules: [], position: 2 },
  { id: 'c-msg', parent_id: null, name: 'Messaging', rating: 5, rules: [], position: 3 },
  { id: 'c-work', parent_id: null, name: 'Work', rating: 6, rules: [], position: 4 },
  { id: 'c-dev', parent_id: null, name: 'Development', rating: 8, rules: [], position: 5 },
  { id: 'c-learn', parent_id: null, name: 'Learning', rating: 10, rules: [], position: 6 },
]

interface App { app: string; name: string; cat: string; domain?: string; titles: string[]; w: number }
const PC_APPS: App[] = [
  { app: 'Code.exe', name: 'Visual Studio Code', cat: 'c-dev', titles: ['main.ts — project', 'styles.css — project', 'README.md — project'], w: 6 },
  { app: 'Figma.exe', name: 'Figma', cat: 'c-work', titles: ['Home screen', 'Settings flow'], w: 3 },
  { app: 'Discord.exe', name: 'Discord', cat: 'c-msg', titles: ['#general', '#help'], w: 2 },
  { app: 'game.exe', name: 'Space Game', cat: 'c-games', titles: ['Space Game'], w: 1 },
]
const WEB: App[] = [
  { app: 'chrome.exe', name: 'Chrome', cat: 'c-video', domain: 'youtube.com', titles: ['How bridges are built', 'A walk through an old city', 'Cooking rice three ways'], w: 3 },
  { app: 'chrome.exe', name: 'Chrome', cat: 'c-social', domain: 'reddit.com', titles: ['r/AskScience', 'r/Gardening'], w: 2 },
  { app: 'chrome.exe', name: 'Chrome', cat: 'c-dev', domain: 'github.com', titles: ['Pull requests', 'Issues'], w: 2 },
  { app: 'chrome.exe', name: 'Chrome', cat: 'c-learn', domain: 'wikipedia.org', titles: ['Bridge', 'River'], w: 1 },
]
const PHONE_APPS: App[] = [
  { app: 'com.instagram.android', name: 'Instagram', cat: 'c-social', titles: [], w: 4 },
  { app: 'com.google.android.youtube', name: 'YouTube', cat: 'c-video', titles: [], w: 3 },
  { app: 'com.whatsapp', name: 'WhatsApp', cat: 'c-msg', titles: [], w: 3 },
  { app: 'com.duolingo', name: 'Duolingo', cat: 'c-learn', titles: [], w: 1 },
  { app: 'org.telegram.messenger', name: 'Telegram', cat: 'c-msg', titles: [], w: 1 },
]
/** A phone browser: the pages it could read are their sites (youtube.com…); the rest stays Firefox, not sorted. */
const FIREFOX: App = { app: 'org.mozilla.firefox', name: 'Firefox', cat: '', titles: [], w: 0 }
export const LONG_APP: App = { app: 'com.example.extremelylongname', name: 'Extremely Long Application Name For Testing Every Overflow Edition', cat: 'c-games', titles: [], w: 2 }

const dev = (id: string, kind: Device['kind'], name: string, extra: Partial<Device> = {}): Device => ({ id, kind, name, ...extra })
export function devicesOf(fx: Fx): Device[] {
  const base = [dev('d-pc', 'windows', 'Computer'), dev('d-web', 'chrome', 'Chrome', { parent_id: 'd-pc', browser: 'chrome.exe', browser_name: 'Chrome' }), dev('d-phone', 'android', 'Phone')]
  if (fx === 'normal') return base
  return [...base, dev('d-pc2', 'windows', 'Computer 2'), dev('d-ph2', 'android', 'Phone 2'), dev('d-ph3', 'android', 'Phone 3'), dev('d-lap', 'windows', 'Laptop'),
    dev('d-tab', 'android', 'Tablet'), dev('d-long', 'windows', 'Computer in the upstairs study next to the window'), dev('d-ph4', 'android', 'Phone 4')]
}

/** Category rules that sort the apps above. */
export function categoriesOf(fx: Fx, ratings: Record<string, number> = {}): Category[] {
  const apps = [...PC_APPS, ...PHONE_APPS, ...(fx === 'worst' ? [LONG_APP] : [])]
  return CATEGORIES.map((c) => ({
    ...c, rating: ratings[c.id] ?? c.rating,
    rules: [...apps.filter((a) => a.cat === c.id).map((a) => ({ field: 'app' as const, op: 'equals' as const, value: a.app })),
      ...WEB.filter((a) => a.cat === c.id).map((a) => ({ field: 'domain' as const, op: 'equals' as const, value: a.domain! }))],
  }))
}

/** One limit, so the app detail's limit row has something to show: Instagram, 45 minutes a day. */
export function blockSetsOf(): BlockSet[] {
  return [{ id: 'p-evenings', name: 'Evenings', enabled: true, position: 0,
    config: { ...DEFAULT_BLOCK_CONFIG, allowanceMinutes: 45, block: [{ field: 'app', op: 'equals', value: 'com.instagram.android', label: 'Instagram' }] } }]
}

/** Seeded random numbers, so a day looks the same on every load. */
function rng(seed: string) {
  let h = 1779033703 ^ seed.length
  for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19) }
  return () => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296 }
}
const pick = <T extends { w: number }>(r: () => number, xs: T[]) => {
  let x = r() * xs.reduce((a, b) => a + b.w, 0)
  for (const it of xs) { x -= it.w; if (x < 0) return it }
  return xs[xs.length - 1]
}

const row = (device: string, source: EventRow['source'], a: App, title: string | null, at: number, s: number): EventRow => ({
  device_id: device, source, app: a.app, app_name: a.name, title, domain: a.domain ?? null, url: a.domain ? `https://${a.domain}/` : null,
  yt_channel: null, yt_category: null, started_at: new Date(at).toISOString(), duration_s: Math.round(s),
})

/** A run of things on one device from [from] (minutes after the day starts) for about [len] minutes. */
function run(r: () => number, out: EventRow[], t0: number, from: number, len: number, device: string, kind: 'pc' | 'phone', extra: App[] = []) {
  let t = t0 + from * MIN
  const end = t + len * MIN
  while (t < end) {
    if (kind === 'pc') {
      const web = r() < 0.4
      const a = web ? pick(r, WEB) : pick(r, PC_APPS)
      const m = 2 + r() * 22
      out.push(row(web ? 'd-web' : device, web ? 'web' : 'window', a, a.titles[Math.floor(r() * a.titles.length)] ?? null, t, m * 60))
      t += m * MIN + (r() < 0.2 ? r() * 4 * MIN : 0)
    } else if (r() < 0.22) {
      const m = 4 + r() * 12
      const end = t + m * MIN
      out.push(row(device, 'app', FIREFOX, null, t, m * 60))
      for (let u = t + r() * MIN; u < end - MIN;) {
        const w = pick(r, WEB.filter((x) => x.domain !== 'github.com'))
        const len = Math.min(end - u, (1 + r() * 5) * MIN)
        out.push(row(device, 'web', { ...w, app: FIREFOX.app, name: FIREFOX.name }, w.titles[Math.floor(r() * w.titles.length)] ?? null, u, len / 1000))
        u += len + r() * 0.6 * MIN
      }
      t = end + r() * 3 * MIN
    } else {
      const a = pick(r, [...PHONE_APPS, ...extra])
      const m = 1 + r() * 9
      out.push(row(device, 'app', a, null, t, m * 60))
      t += m * MIN + r() * 3 * MIN
    }
  }
}

/** Every event of one day (its key), cut at [now]. */
export function dayEvents(fx: Fx, key: string, now: number): EventRow[] {
  const today = todayKey(DSM)
  const back = Math.round((parseIso(today).getTime() - parseIso(key).getTime()) / 86_400_000)
  if (back < 0 || back > 60) return []
  if (fx === 'worst' && back === 2) return []
  const r = rng(`${fx}|${key}`)
  const t0 = parseIso(key).getTime() + DSM * MIN
  const out: EventRow[] = []
  const phoneOnly = fx === 'worst' && back === 3
  const weekend = [0, 6].includes(parseIso(key).getDay())
  if (!phoneOnly) {
    // Computer: a morning, an afternoon and (most days) an evening.
    if (!weekend) run(r, out, t0, 300 + r() * 40, 150 + r() * 60, 'd-pc', 'pc')
    run(r, out, t0, 600 + r() * 30, (weekend ? 90 : 200) + r() * 60, 'd-pc', 'pc')
    if (r() < 0.7) run(r, out, t0, 1020 + r() * 40, 60 + r() * 60, 'd-pc', 'pc')
  }
  // Phone: short bursts through the day, and most of it late at night (about 11 PM to 1 AM).
  const extra = fx === 'worst' ? [LONG_APP] : []
  for (const at of [120, 240, 420, 540, 840]) if (r() < 0.75) run(r, out, t0, at + r() * 40, 4 + r() * 14, 'd-phone', 'phone', extra)
  run(r, out, t0, 1140 + r() * 30, 40 + r() * 70, 'd-phone', 'phone', extra)
  if (fx === 'worst' && !phoneOnly) {
    // The other eight: a little each, so the device list is long.
    const others: [string, 'pc' | 'phone', number][] = [['d-pc2', 'pc', 25], ['d-ph2', 'phone', 12], ['d-ph3', 'phone', 22], ['d-lap', 'pc', 20], ['d-tab', 'phone', 9], ['d-long', 'pc', 10], ['d-ph4', 'phone', 13]]
    others.forEach(([id, k, len], i) => run(r, out, t0, 480 + i * 70 + r() * 20, len, id, k, extra))
  }
  return out.filter((e) => Date.parse(e.started_at) < now).map((e) => {
    const s = Date.parse(e.started_at)
    return s + e.duration_s * 1000 > now ? { ...e, duration_s: Math.round((now - s) / 1000) } : e
  }).sort((a, b) => a.started_at.localeCompare(b.started_at))
}

/** Events that started in [from, to) (ISO times), as the lens asks for them. */
export function eventsBetween(fx: Fx, from: string, to: string): EventRow[] {
  const a = Date.parse(from), b = Date.parse(to), now = Date.now()
  const out: EventRow[] = []
  for (let k = iso(new Date(a - DSM * MIN - 86_400_000)); parseIso(k).getTime() < b; k = addKey(k, 1)) {
    for (const e of dayEvents(fx, k, now)) { const s = Date.parse(e.started_at); if (s >= a && s < b) out.push(e) }
  }
  return out
}

/** A few blocks this week: Instagram, after its limit ran out. */
export function blocksBetween(from: string, to: string): BlockEvent[] {
  const a = Date.parse(from), b = Date.parse(to)
  const out: BlockEvent[] = []
  for (let k = todayKey(DSM), i = 0; i < 7; i++, k = addKey(k, -1)) {
    const at = parseIso(k).getTime() + (DSM + 1170) * MIN
    if (i % 2 === 0 && at >= a && at < b && at < Date.now()) out.push({ at: new Date(at).toISOString(), kind: 'app', what: 'com.instagram.android', app_name: 'Instagram', device_id: 'd-phone' })
  }
  return out
}
