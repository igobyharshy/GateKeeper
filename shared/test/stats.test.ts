// Run: npx esbuild shared/test/stats.test.ts --bundle --platform=node --outfile=/tmp/t.cjs && node /tmp/t.cjs
import assert from 'node:assert/strict'
import { categorize, indexCategories, ratingOf, computeDay, scoreDay, starsFor, levelFor, dedupeBrowsers, clipEvents, UNCATEGORIZED } from '../stats'
import type { Category, Device, UsageRow } from '../model'

const cats: Category[] = [
  { id: 'rot', parent_id: null, name: 'Brain Rotting', rating: 2, rules: [], position: 0 },
  { id: 'video', parent_id: 'rot', name: 'Video', rating: null, rules: [{ field: 'domain', op: 'regex', value: 'youtube\\.com' }], position: 0 },
  { id: 'bad', parent_id: null, name: 'Bad Youtube', rating: 1, rules: [{ field: 'any', op: 'contains', value: 'Asmongold', and: [] }, { field: 'url', op: 'contains', value: 'Someordinarygamer ' }], position: 3 },
  { id: 'dev', parent_id: null, name: 'Development', rating: 8, rules: [{ field: 'app', op: 'regex', value: 'code\\.exe' }], position: 4 },
]
const idx = indexCategories(cats, 5)
// The specific title rule beats the nested "whole site" rule.
assert.equal(categorize({ domain: 'youtube.com', title: 'Asmongold TV - YouTube' }, idx), 'bad')
assert.equal(categorize({ domain: 'youtube.com', title: 'Some other video' }, idx), 'video')
assert.equal(categorize({ domain: 'youtube.com', url: 'https://www.youtube.com/@Someordinarygamers', title: 'x' }, idx), 'bad')
assert.equal(categorize({ app: 'notepad.exe' }, idx), UNCATEGORIZED)
assert.equal(ratingOf('video', idx), 2) // inherits
assert.equal(ratingOf('bad', idx), 1)

const row = (o: Partial<UsageRow>): UsageRow => ({ day: '2026-11-29', device_id: 'pc', source: 'window', app: 'code.exe', app_name: null, domain: null, title: null, seconds: 0, ...o })
const rows = [
  row({ app: 'code.exe', seconds: 3 * 3600 }),
  row({ source: 'web', device_id: 'ext', app: 'chrome', domain: 'youtube.com', title: 'Asmongold TV', seconds: 3600 }),
  row({ app: 'chrome.exe', title: 'Asmongold TV - YouTube - Google Chrome', seconds: 3600 }),
  row({ app: 'vivaldi.exe', title: 'Reddit - Vivaldi', seconds: 600 }),
]
// Chrome windows drop (the extension covers them). Older extension builds reported every Chromium
// browser as "chrome", so Vivaldi windows drop too.
assert.equal(dedupeBrowsers(rows).length, 2)
assert.equal(dedupeBrowsers(rows.map((r) => (r.source === 'web' ? { ...r, app: 'firefox' } : r))).length, 4)
const day = computeDay(rows, idx, new Map())
assert.equal(day.totalS, 3 * 3600 + 3600)
assert.equal(day.goodS, 3 * 3600)
assert.equal(Math.round(day.lowWeightedS), Math.round(3600 * 4 / 5))
const sc = scoreDay(day, { screenMinutes: 300, distractingMinutes: 60 })
// 48 weighted low minutes: 50*(150-48)/120 = 42.5; screen 70 min within 300 -> 50
assert.equal(sc.score, 93)
assert.equal(sc.stars, 5)
assert.equal(starsFor(57), 2)
assert.equal(levelFor(10).name, 'Addicted')
assert.equal(levelFor(85).name, 'Champion')
console.log('shared stats tests passed')

// A linked browser only counts while no other window is in front; its window time drops what it counted.
{
  const devs = new Map<string, Device>([
    ['pc', { id: 'pc', kind: 'windows', name: 'PC' }],
    ['viv', { id: 'viv', kind: 'chrome', name: 'Chrome on Windows', parent_id: 'pc', browser: 'vivaldi.exe', browser_name: 'Vivaldi' }],
  ])
  const at = (m: number) => new Date(Date.UTC(2026, 0, 1, 10, m)).toISOString()
  const evs = [
    { device_id: 'pc', source: 'window', app: 'vivaldi.exe', started_at: at(0), duration_s: 600 },   // 10:00–10:10
    { device_id: 'pc', source: 'window', app: 'code.exe', started_at: at(10), duration_s: 300 },     // 10:10–10:15
    { device_id: 'viv', source: 'web', app: 'chromium', started_at: at(2), duration_s: 600 },        // 10:02–10:12
  ]
  const out = clipEvents(evs, devs)
  const sum = (f: (e: typeof evs[0]) => boolean) => out.filter(f).reduce((a, e) => a + e.duration_s, 0)
  assert.equal(sum((e) => e.device_id === 'viv'), 480)          // 10:02–10:10, not the 2 min Code was in front
  assert.equal(sum((e) => e.app === 'vivaldi.exe'), 120)        // 10:00–10:02, before the extension counted
  assert.equal(sum((e) => e.app === 'code.exe'), 300)
  // Linked browser windows are not dropped again on the client.
  const rows: UsageRow[] = [
    { day: 'd', device_id: 'pc', source: 'window', app: 'vivaldi.exe', seconds: 120 },
    { day: 'd', device_id: 'viv', source: 'web', app: 'chromium', domain: 'youtube.com', seconds: 480 },
  ]
  assert.equal(dedupeBrowsers(rows, devs).length, 2)
  assert.equal(dedupeBrowsers(rows.map((r) => ({ ...r, device_id: r.device_id === 'viv' ? 'other' : r.device_id }))).length, 1)
}
console.log('clipEvents ok')
