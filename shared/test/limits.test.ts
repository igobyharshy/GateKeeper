import assert from 'node:assert/strict'
import { allowOnlyBlocked, countKey, registerOpen, registerScroll, scrollItemOf, scrollsBlocked, scrollsLeft, SAME_OPEN_MS } from '../limits'
import { DEFAULT_BLOCK_CONFIG, type BlockSet, type PhoneExtras } from '../model'
import { domainOf } from '../rules'

const set = (id: string, phone: PhoneExtras, value = 'reddit.com'): BlockSet => ({
  id, name: id, enabled: true, position: 0,
  config: { ...DEFAULT_BLOCK_CONFIG, block: [{ field: 'domain', op: 'equals', value }], allowanceMinutes: 60, phone },
})
const subj = (url: string) => ({ url, domain: domainOf(url), title: '' })
const now = new Date(2026, 11, 23, 15, 0)
const later = (ms: number) => new Date(now.getTime() + ms)

// Opens a day: 2 opens allowed, the third is blocked; coming back within a minute is the same open.
{
  const sets = [set('o', { opens: 2 })]
  const counts: Record<string, number> = {}, lastIn: Record<string, number> = {}
  assert.equal(registerOpen(sets, subj('https://reddit.com/'), counts, lastIn, now), null)
  assert.equal(registerOpen(sets, subj('https://reddit.com/r/x'), counts, lastIn, later(30_000)), null)
  assert.equal(counts[countKey('o', 'opens', 0, now)], 1, 'back within a minute is one open')
  assert.equal(registerOpen(sets, subj('https://reddit.com/'), counts, lastIn, later(30_000 + SAME_OPEN_MS + 1)), null)
  assert.equal(counts[countKey('o', 'opens', 0, now)], 2)
  const hit = registerOpen(sets, subj('https://reddit.com/'), counts, lastIn, later(10 * 60_000))
  assert.ok(hit && hit.kind === 'opens' && hit.limit === 2, 'third open is blocked')
  assert.equal(registerOpen(sets, subj('https://example.com/'), counts, lastIn, later(10 * 60_000)), null, 'other sites are untouched')
}

// Scrolls a day: blocked once the limit is reached; what's left for the timer.
{
  const sets = [set('s', { scrolls: 3 })]
  const counts: Record<string, number> = {}
  for (let i = 0; i < 2; i++) assert.ok(registerScroll(sets, subj('https://reddit.com/'), counts, now))
  assert.equal(scrollsBlocked(sets, subj('https://reddit.com/'), counts, now), null)
  assert.equal(scrollsLeft(sets, subj('https://reddit.com/'), counts, now)?.left, 1)
  registerScroll(sets, subj('https://reddit.com/'), counts, now)
  assert.equal(scrollsBlocked(sets, subj('https://reddit.com/'), counts, now)?.kind, 'scrolls')
  assert.equal(registerScroll(sets, subj('https://example.com/'), counts, now), false, 'no limit there')
  assert.equal(scrollsLeft([set('c', { scrolls: 3, counter: false })], subj('https://reddit.com/'), counts, now), null, 'counter off')
  // An older profile's Reels limit counts as scrolls.
  assert.equal(scrollsLeft([set('r', { reels: 5 })], subj('https://reddit.com/'), {}, now)?.limit, 5)
}

// Only allow this profile's sites.
{
  const sets = [set('a', { allowOnly: true }, 'wikipedia.org')]
  assert.equal(allowOnlyBlocked(sets, subj('https://wikipedia.org/wiki/X'), now), null)
  assert.equal(allowOnlyBlocked(sets, subj('https://reddit.com/'), now)?.kind, 'allowOnly')
  const phoneOnly: BlockSet = { ...set('p', { allowOnly: true }), config: { ...set('p', { allowOnly: true }).config, block: [{ field: 'app', op: 'equals', value: 'com.reddit.frontpage' }] } }
  assert.equal(allowOnlyBlocked([phoneOnly], subj('https://reddit.com/'), now), null, 'a profile of only phone apps never blocks every site')
}

// What counts as one scroll from an address.
assert.equal(scrollItemOf('https://www.youtube.com/shorts/abcDEF12345'), 'yt:abcDEF12345')
assert.equal(scrollItemOf('https://www.instagram.com/reel/C1x2y3/'), 'ig:C1x2y3')
assert.equal(scrollItemOf('https://x.com/someone/status/123456'), 'x:123456')
assert.equal(scrollItemOf('https://www.reddit.com/r/pics/comments/abc12/title/'), 'rd:abc12')
assert.equal(scrollItemOf('https://www.youtube.com/watch?v=abc'), null)

console.log('limits tests passed')
