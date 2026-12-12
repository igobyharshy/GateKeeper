// Fake data for the /dev/hero and /dev/app pages: a made-up account, never anyone's real one. Generic
// device names ("Computer", "Phone", "Phone 2"), sample apps and sites, 35 days ending today.
// "worst": ten devices (one with a very long name), a very long app name, an empty day (5 days ago) and
// a day with data from the computer only (yesterday).
import type { BlockEvent, Category, Device } from '../../../../shared/model'
import type { EventRow } from '../../lens'

export type Case = 'normal' | 'worst'

const PC = 'dev-pc', BR = 'dev-browser', PH = 'dev-phone'

/** A small seeded random, so every load draws the same days. */
function rng(seed: number) {
  let a = seed
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

export function devices(c: Case): Device[] {
  const base: Device[] = [
    { id: PC, kind: 'windows', name: 'Computer' },
    { id: BR, kind: 'chrome', name: 'Chrome on Windows', parent_id: PC, browser: 'chrome.exe', browser_name: 'Chrome' },
    { id: PH, kind: 'android', name: 'Phone' },
  ]
  if (c === 'normal') return base
  const more: [Device['kind'], string][] = [['android', 'Phone 2'], ['windows', 'Computer 2'], ['android', 'Tablet'], ['windows', 'Laptop'],
    ['android', 'Phone 3'], ['windows', 'Living room computer with a really long name'], ['android', 'Phone 4'], ['windows', 'Work computer']]
  return [...base, ...more.map(([kind, name], i) => ({ id: `dev-x${i}`, kind, name }))]
}

const rule = (field: 'app' | 'domain', value: string) => ({ field, op: 'equals' as const, value })
export const CATEGORIES: Category[] = [
  { id: 'c-social', parent_id: null, name: 'Social media', rating: 2, color: '#e8710a', position: 0, rules: [rule('domain', 'social.example'), rule('app', 'com.example.social'), rule('app', 'com.example.photos')] },
  { id: 'c-video', parent_id: null, name: 'Video', rating: 3, color: '#d50000', position: 1, rules: [rule('domain', 'videos.example'), rule('app', 'com.example.videos')] },
  { id: 'c-games', parent_id: null, name: 'Games', rating: 2, color: '#1e8e3e', position: 2, rules: [rule('app', 'puzzlegame.exe'), rule('app', 'com.example.game')] },
  { id: 'c-chat', parent_id: null, name: 'Messaging', rating: 5, color: '#0b57d0', position: 3, rules: [rule('app', 'chat.exe'), rule('app', 'com.example.chat')] },
  { id: 'c-work', parent_id: null, name: 'Work', rating: 8, color: '#1a73e8', position: 4, rules: [rule('app', 'editor.exe'), rule('app', 'LongNameStudio.exe'), rule('domain', 'docs.example')] },
  { id: 'c-learn', parent_id: null, name: 'Learning', rating: 9, color: '#c2185b', position: 5, rules: [rule('domain', 'course.example')] },
  { id: 'c-music', parent_id: null, name: 'Music', rating: 6, color: '#6a9f5b', position: 6, rules: [rule('app', 'music.exe'), rule('app', 'com.example.music')] },
]

type PcApp = [app: string, name: string, titles: string[], weight: number]
const PC_APPS: PcApp[] = [
  ['editor.exe', 'Code Editor', ['project — main.ts', 'project — styles.css', 'notes — todo.md'], 110],
  ['chat.exe', 'Chat', ['#general', '#weekend-plans'], 30],
  ['music.exe', 'Music Player', ['Focus playlist'], 25],
  ['puzzlegame.exe', 'Puzzle Game', ['Puzzle Game'], 35],
]
const LONG_APP: PcApp = ['LongNameStudio.exe', 'Extremely Long Application Name Studio Professional Edition 2026', ['Untitled project — a very long window title that goes on and on'], 40]
const SITES: [string, string[], number][] = [
  ['videos.example', ['Funny clips compilation', 'How bridges are built', 'Ten minute recipes', 'Videos home', 'Late night talk show highlights'], 70],
  ['social.example', ['Home feed', 'Notifications', 'A long thread about nothing'], 35],
  ['docs.example', ['Quarterly plan', 'Meeting notes'], 30],
  ['course.example', ['Lesson 4: Fractions', 'Lesson 5: Decimals'], 20],
]
const PHONE_APPS: [string, string, number][] = [
  ['com.example.social', 'Social', 50], ['com.example.videos', 'Videos', 45], ['com.example.chat', 'Messages', 30],
  ['com.example.photos', 'Photos', 15], ['com.example.music', 'Music', 10], ['com.example.game', 'Tile Game', 20],
]

function pick<T>(r: () => number, list: T[], w: (t: T) => number): T {
  const total = list.reduce((a, t) => a + w(t), 0)
  let x = r() * total
  for (const t of list) { x -= w(t); if (x <= 0) return t }
  return list[list.length - 1]
}

/** Every event of the account, oldest first. */
export function events(c: Case, now = Date.now()): EventRow[] {
  const r = rng(c === 'worst' ? 99 : 7)
  const out: EventRow[] = []
  const add = (device_id: string, source: EventRow['source'], t: number, secs: number, f: Partial<EventRow>) => {
    if (t >= now) return
    out.push({ device_id, source, app: '', app_name: null, title: null, domain: null, url: null, yt_channel: null, yt_category: null,
      started_at: new Date(t).toISOString(), duration_s: Math.round(Math.min(secs, (now - t) / 1000)), ...f })
  }
  const pcApps = c === 'worst' ? [...PC_APPS, LONG_APP] : PC_APPS
  const extra = devices(c).filter((d) => d.id.startsWith('dev-x'))
  const midnight = new Date(now); midnight.setHours(0, 0, 0, 0)
  for (let d = 34; d >= 0; d--) {
    const day = new Date(midnight); day.setDate(day.getDate() - d)
    const t0 = day.getTime()
    const weekend = day.getDay() === 0 || day.getDay() === 6
    const scale = (0.6 + r() * 0.8) * (weekend ? 0.7 : 1)
    if (c === 'worst' && d === 5) continue
    const pcOnly = c === 'worst' && d === 1
    for (const [h0, h1] of [[9.5, 12.5], [14, 18.5], [21, 23.8]]) {
      let t = t0 + h0 * 3600_000
      const stop = t0 + h1 * 3600_000
      while (t < stop) {
        let secs: number
        if (r() < 0.55) {
          const [app, name, titles] = pick(r, pcApps, (a) => a[3])
          secs = (60 + r() * 1400) * scale
          add(PC, 'window', t, secs, { app, app_name: name, title: titles[Math.floor(r() * titles.length)] })
        } else {
          const [domain, titles] = pick(r, SITES, (s) => s[2])
          secs = (30 + r() * 870) * scale
          add(BR, 'web', t, secs, { app: 'chrome.exe', app_name: 'Chrome', domain, title: titles[Math.floor(r() * titles.length)], url: `https://${domain}/` })
        }
        t += secs * 1000 + (20 + r() * 220) * 1000
      }
    }
    if (pcOnly) continue
    // The phone: short bursts through the day, and a late-night habit.
    for (const h of [7.4, 9, 13.1, 16.2, 19.4, 23.1, 0.4]) {
      let t = t0 + (h + (r() - 0.5) * 0.5) * 3600_000
      for (let i = 0, n = 1 + Math.floor(r() * 3); i < n; i++) {
        const [app, name] = pick(r, PHONE_APPS, (a) => a[2])
        const secs = (40 + r() * 1000) * scale
        add(PH, 'app', t, secs, { app, app_name: name })
        t += secs * 1000 + (5 + r() * 50) * 1000
      }
    }
    extra.forEach((x, j) => {
      let t = t0 + (8 + j * 1.5 + r() * 0.5) * 3600_000
      for (let i = 0, n = 1 + Math.floor(r() * 3); i < n; i++) {
        let secs: number
        if (x.kind === 'android') { const [app, name] = pick(r, PHONE_APPS, (a) => a[2]); secs = (60 + r() * 840) * scale; add(x.id, 'app', t, secs, { app, app_name: name }) }
        else { const [app, name, titles] = pick(r, pcApps, (a) => a[3]); secs = (120 + r() * 1380) * scale; add(x.id, 'window', t, secs, { app, app_name: name, title: titles[0] }) }
        t += secs * 1000 + 60_000
      }
    })
  }
  return out.sort((a, b) => a.started_at.localeCompare(b.started_at))
}

/** A few blocks this week, for "Blocked N times this week". */
export function blocks(now = Date.now()): BlockEvent[] {
  return [1, 2, 3, 26, 50].map((h) => ({ at: new Date(now - h * 3600_000).toISOString(), kind: 'app', what: 'Social', app_name: 'Social', device_id: PH } as BlockEvent))
}

/** The limits the made-up profiles set, per app line key (what the app detail's limit row shows). */
export const LIMITS: Record<string, { minutes: number; profile: string }> = {
  'app:social': { minutes: 60, profile: 'Evenings' },
  'web:videos.example': { minutes: 45, profile: 'Short videos' },
}
