// Run: npx esbuild shared/test/strictHold.test.ts --bundle --platform=node --outfile=/tmp/sh.cjs && node /tmp/sh.cjs
import assert from 'node:assert/strict'
import { DEFAULT_BLOCK_CONFIG, type BlockSet, type BlockSetConfig } from '../model'
import type { Rule } from '../rules'
import { computerLocked, holdDistractions, holdQuick, holdSets, nextHeld } from '../strictHold'

const NOW = Date.parse('2026-12-26T12:00:00Z')
const r = (value: string): Rule => ({ field: 'domain', op: 'equals', value })
const set = (id: string, c: Partial<BlockSetConfig> = {}, enabled = true): BlockSet => ({ id, name: id, enabled, position: 0, config: { ...DEFAULT_BLOCK_CONFIG, ...c } })
const one = (held: BlockSet[], fresh: BlockSet[]) => holdSets(held, fresh)

// Rules: added ones are taken, removed ones stay.
let out = one([set('a', { block: [r('reddit.com'), r('x.com')] })], [set('a', { block: [r('reddit.com'), r('youtube.com')] })])
assert.deepEqual(out[0].config.block.map((x) => x.value).sort(), ['reddit.com', 'x.com', 'youtube.com'])
// Same rule in another case isn't doubled.
out = one([set('a', { block: [r('Reddit.com')] })], [set('a', { block: [r('reddit.com')] })])
assert.equal(out[0].config.block.length, 1)
// Allow rules: fewer is stricter, a new one waits.
out = one([set('a', { allow: [r('docs.google.com')] })], [set('a', { allow: [r('docs.google.com'), r('youtube.com')] })])
assert.deepEqual(out[0].config.allow.map((x) => x.value), ['docs.google.com'])
out = one([set('a', { allow: [r('docs.google.com')] })], [set('a', { allow: [] })])
assert.deepEqual(out[0].config.allow, [], 'an allow rule removed elsewhere is gone')

// Turned off, put away, moved to other devices or deleted elsewhere: still on here.
assert.equal(one([set('a')], [set('a', {}, false)])[0].enabled, true)
out = one([set('a')], [{ ...set('a', { archived: { at: NOW, wasOn: true } }, false) }])
assert.equal(out[0].enabled, true); assert.equal(out[0].config.archived, undefined)
out = one([set('a')], [{ ...set('a', {}, false), elsewhere: true } as BlockSet])
assert.equal(out[0].enabled, true); assert.equal('elsewhere' in out[0], false)
out = one([set('a'), set('b')], [set('b')])
assert.deepEqual(out.map((b) => b.id), ['b', 'a'], 'deleted elsewhere stays')
// Off when it locked: nothing to protect, the account's copy as it is.
assert.equal(one([set('a', {}, false)], [set('a', {}, false)])[0].enabled, false)
assert.deepEqual(one([set('a', {}, false)], []), [], 'an off profile deleted elsewhere goes')
// New profiles come in as they are.
assert.deepEqual(one([], [set('n', {}, false)]).map((b) => [b.id, b.enabled]), [['n', false]])

// Hours: taken only when they cover at least the same time.
const work = { days: [true, true, true, true, true, false, false], from: 540, to: 1080 }
out = one([set('a', work)], [set('a', { ...work, from: 600 })])
assert.equal(out[0].config.from, 540, 'shorter hours wait')
out = one([set('a', work)], [set('a', { ...work, days: [true, true, true, true, false, false, false] })])
assert.deepEqual(out[0].config.days, work.days, 'fewer days wait')
out = one([set('a', work)], [set('a', { days: Array(7).fill(true), from: 0, to: 0 })])
assert.deepEqual([out[0].config.from, out[0].config.to, out[0].config.days.every(Boolean)], [0, 0, true], 'all day, every day is taken')
out = one([set('a', work)], [set('a', { ...work, days: Array(7).fill(true) })])
assert.equal(out[0].config.days[6], true, 'more days at the same hours is taken')

// Allowance and limits: smaller wins; none (0) is loosest for limits, but an allowance of 0 blocks right away.
out = one([set('a', { allowanceMinutes: 30 })], [set('a', { allowanceMinutes: 60 })])
assert.equal(out[0].config.allowanceMinutes, 30)
out = one([set('a', { allowanceMinutes: 30 })], [set('a', { allowanceMinutes: 0 })])
assert.equal(out[0].config.allowanceMinutes, 0)
out = one([set('a', { allowanceMinutes: 30, resetMinute: 240 })], [set('a', { allowanceMinutes: 30, resetMinute: 60 })])
assert.equal(out[0].config.resetMinute, 240, 'a new reset time would give a second allowance today')
out = one([set('a', { activeOnly: false })], [set('a', { activeOnly: true })])
assert.equal(out[0].config.activeOnly, false, 'counting all time is stricter')
out = one([set('a', { phone: { reels: 20, posts: 0, opens: 5 } })], [set('a', { phone: { reels: 50, posts: 10 } })])
assert.deepEqual([out[0].config.phone?.reels, out[0].config.phone?.posts, out[0].config.phone?.opens], [20, 10, 5])

// Allow-only: the list is what's allowed, so fewer is stricter; switching modes waits.
out = one([set('a', { block: [r('a.com'), r('b.com')], phone: { allowOnly: true } })], [set('a', { block: [r('a.com'), r('c.com')], phone: { allowOnly: true } })])
assert.deepEqual(out[0].config.block.map((x) => x.value), ['a.com'])
out = one([set('a', { block: [r('a.com')] })], [{ ...set('a', { block: [r('a.com')], phone: { allowOnly: true } }), name: 'Renamed' }])
assert.equal(out[0].config.phone?.allowOnly, undefined); assert.equal(out[0].name, 'Renamed')

// Quick blocks: never taken away or shortened; ended ones drop.
const q = (id: string, until: number) => ({ kind: 'site' as const, id, name: id, until })
const qs = holdQuick([q('reddit.com', NOW + 60_000), q('old.com', NOW - 1)], [q('reddit.com', NOW + 10_000), q('x.com', NOW + 5000)], NOW)
assert.deepEqual(qs.map((x) => [x.id, x.until]).sort(), [['reddit.com', NOW + 60_000], ['x.com', NOW + 5000]])

// Hide distractions and adult content: nothing turned off.
const d = holdDistractions({ youtube: { shorts: true, comments: false }, adult: { on: true, safeSearch: true } }, { youtube: { shorts: false, comments: true, on: false }, adult: { on: false } })
assert.deepEqual(d, { youtube: { shorts: true, comments: true, on: true }, adult: { on: true, safeSearch: true } })

// Which lock counts: this computer's own row, or the old one for every computer.
const rows = [{ device_id: 'laptop', strict: { enabled: true, method: 'cooldown' as const } }, { device_id: 'desk', strict: { enabled: false } }]
assert.equal(computerLocked(rows, 'laptop', null), true)
assert.equal(computerLocked(rows, 'desk', null), false)
assert.equal(computerLocked(rows, 'unknown', null), false)
assert.equal(computerLocked(rows, 'desk', { enabled: true, method: 'cooldown' }), true, 'the old one still counts')
assert.equal(computerLocked(rows, 'laptop', { enabled: false, unlockedUntil: undefined }), true)

// A sync: locked holds (first time from what it enforced before), unlocked lets go.
const before = { sets: [set('a', { block: [r('x.com')] })], quick: [], distractions: {} }
const fresh = { sets: [set('a', {}, false)], quick: [], distractions: {} }
const h = nextHeld(true, null, before, fresh, NOW)!
assert.equal(h.sets[0].enabled, true); assert.equal(h.sets[0].config.block[0].value, 'x.com')
assert.equal(nextHeld(false, h, before, fresh, NOW), null)
console.log('strictHold: all passed')
