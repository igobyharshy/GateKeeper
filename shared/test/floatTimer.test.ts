import assert from 'node:assert/strict'
import { clockText, floatPrefs, floatView, FLOAT_DEFAULTS, type FloatInput } from '../floatTimer'

const base: FloatInput = { prefs: FLOAT_DEFAULTS, where: 'reddit.com', todayS: 522, allowance: null, reelHere: false, postsHere: true, seen: { reels: 3, posts: 37 }, left: {} }

assert.equal(clockText(522, 'clock'), '0:08:42')
assert.equal(clockText(522, 'words'), '8m 42s')
assert.equal(clockText(3 * 3600 + 120, 'words'), '3h 2m')
assert.equal(clockText(45, 'words'), '45s')

// No limit: today's time, and the posts seen in a feed.
{
  const v = floatView(base)!
  assert.equal(v.timer?.text, '0:08:42')
  assert.equal(v.timer?.word, '')
  assert.deepEqual(v.count, { number: '37', word: 'posts', icon: 'posts', frac: null })
  assert.match(v.spoken, /9 minutes on reddit.com today\. 37 posts today/)
}
// A daily limit: what's left, counting down.
{
  const v = floatView({ ...base, allowance: { allowS: 1800, usedS: 600, set: 'Social' } })!
  assert.equal(v.timer?.text, '0:20:00')
  assert.equal(v.timer?.word, 'left')
  assert.ok(Math.abs(v.timer!.frac - 1 / 3) < 1e-9)
  assert.equal(v.set, 'Social')
  const today = floatView({ ...base, prefs: { ...FLOAT_DEFAULTS, time: 'today' }, allowance: { allowS: 1800, usedS: 600, set: 'Social' } })!
  assert.equal(today.timer?.text, '0:08:42', 'Time today keeps counting up')
}
// A Reel on screen: Reels, or what's left of a Reels limit; YouTube's word.
{
  const v = floatView({ ...base, reelHere: true, reelWord: { one: 'Short', many: 'Shorts' } })!
  assert.deepEqual(v.count, { number: '3', word: 'Shorts', icon: 'reels', frac: null })
  const l = floatView({ ...base, reelHere: true, left: { reels: { left: 18, limit: 30, set: 'Social' } } })!
  assert.equal(l.count?.word, 'Reels left')
  assert.equal(l.count?.number, '18')
  assert.equal(floatView({ ...base, reelHere: true, left: { reels: { left: 1, limit: 30, set: 'S' } } })!.count?.word, 'Reel left')
}
// Only Reels: posts only where a profile limits them.
{
  const prefs = { ...FLOAT_DEFAULTS, counts: 'limit' as const }
  assert.equal(floatView({ ...base, prefs })!.count, null)
  assert.equal(floatView({ ...base, prefs, left: { posts: { left: 12, limit: 50, set: 'S' } } })!.count?.word, 'posts left')
  assert.equal(floatView({ ...base, prefs: { ...FLOAT_DEFAULTS, counts: 'never' }, reelHere: true })!.count, null)
}
// Where it shows.
assert.equal(floatView({ ...base, prefs: { ...FLOAT_DEFAULTS, sites: 'limited' } }), null, 'no limit here')
assert.ok(floatView({ ...base, prefs: { ...FLOAT_DEFAULTS, sites: 'limited' }, left: { posts: { left: 4, limit: 10, set: 'S' } } }), 'a posts limit is a limit')
assert.equal(floatView({ ...base, prefs: { ...FLOAT_DEFAULTS, hidden: ['reddit.com'] } }), null)
assert.equal(floatView({ ...base, prefs: { ...FLOAT_DEFAULTS, on: false } }), null)
assert.equal(floatView({ ...base, paused: true }), null)

// Stored settings are put right.
assert.deepEqual(floatPrefs(null), FLOAT_DEFAULTS)
assert.equal(floatPrefs({ opacity: 5, size: 400, corner: 'x', hidden: ['a', 3] }).opacity, 30)
assert.equal(floatPrefs({ size: 400 }).size, 140)
assert.deepEqual(floatPrefs({ hidden: ['a', 3] }).hidden, ['a'])

console.log('floatTimer tests passed')
