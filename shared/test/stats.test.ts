// Run: npx esbuild shared/test/stats.test.ts --bundle --platform=node --outfile=/tmp/t.cjs && node /tmp/t.cjs
import assert from 'node:assert/strict'
import { categorize, indexCategories, ratingOf, computeDay, scoreDay, starsFor, levelFor, dedupeBrowsers, UNCATEGORIZED } from '../stats'
import type { Category, UsageRow } from '../model'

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
