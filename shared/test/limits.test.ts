import assert from 'node:assert/strict'
import { allowOnlyBlocked, countKey, countLeft, seenKindOf, registerOpen, registerScroll, scrollItemOf, scrollsBlocked, scrollsLeft, SAME_OPEN_MS } from '../limits'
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
  // A Reels limit is its own, not scrolls.
  assert.equal(scrollsLeft([set('r', { reels: 5 })], subj('https://reddit.com/'), {}, now), null)
}

// Reels and posts together (Build 54, stored as scrolls): the separate limits are kept but don't apply.
{
  const sets = [set('t', { reels: 2, posts: 2, scrolls: 4 })]
  const counts: Record<string, number> = {}
  const r = subj('https://reddit.com/r/x')
  for (let i = 0; i < 3; i++) registerScroll(sets, r, counts, now, 'reel')
  assert.equal(scrollsBlocked(sets, r, counts, now), null, '3 Reels: within 4 together, though the kept Reels limit is 2')
  assert.equal(countLeft(sets, r, counts, now, 'reels'), null, 'no separate Reels left while together')
  assert.equal(scrollsLeft(sets, r, counts, now)?.left, 1)
  registerScroll(sets, subj('https://reddit.com/'), counts, now, 'post')
  registerScroll(sets, subj('https://reddit.com/'), counts, now, 'post')
  assert.equal(scrollsBlocked(sets, subj('https://reddit.com/'), counts, now)?.kind, 'scrolls')
}

// Reels a day and Posts a day count apart (Build 53); a post never uses up the Reels.
{
  const sets = [set('rp', { reels: 2, posts: 3 })]
  const counts: Record<string, number> = {}
  const r = subj('https://reddit.com/')
  assert.ok(registerScroll(sets, r, counts, now, 'post'))
  assert.ok(registerScroll(sets, r, counts, now, 'post'))
  assert.equal(countLeft(sets, r, counts, now, 'posts')?.left, 1)
  assert.equal(countLeft(sets, r, counts, now, 'reels')?.left, 2, 'posts leave the Reels alone')
  assert.equal(scrollsBlocked(sets, r, counts, now), null)
  registerScroll(sets, r, counts, now, 'reel')
  registerScroll(sets, r, counts, now, 'reel')
  assert.equal(scrollsBlocked(sets, r, counts, now)?.kind, 'reels')
  assert.equal(countLeft([set('h', { posts: 3, counter: false })], r, counts, now, 'posts'), null, 'counter off: nothing shown')
  assert.equal(registerScroll([set('n', {})], r, {}, now, 'reel'), false, 'no limit: nothing counted against a profile')
}

// Which items from an address are Reels.
assert.equal(seenKindOf('yt:abc', 'https://www.youtube.com/shorts/abc'), 'reel')
assert.equal(seenKindOf('ig:abc', 'https://www.instagram.com/reels/abc/'), 'reel')
assert.equal(seenKindOf('ig:abc', 'https://www.instagram.com/p/abc/'), 'post')
assert.equal(seenKindOf('rd:abc', 'https://www.reddit.com/r/x/comments/abc/'), 'post')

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
assert.equal(scrollItemOf('https://www.threads.com/@someone/post/DAbc_12'), 'th:DAbc_12')
assert.equal(scrollItemOf('https://www.facebook.com/someone/posts/pfbid0abc'), 'fb:pfbid0abc')
assert.equal(scrollItemOf('https://www.facebook.com/permalink.php?story_fbid=123&id=4'), 'fb:123')
assert.equal(scrollItemOf('https://www.facebook.com/reel/98765'), 'fb:reel:98765')
assert.equal(seenKindOf('fb:reel:98765', 'https://www.facebook.com/reel/98765'), 'reel')
assert.equal(seenKindOf('th:DAbc_12', 'https://www.threads.com/@someone/post/DAbc_12'), 'post')
assert.equal(scrollItemOf('https://www.facebook.com/'), null)

console.log('limits tests passed')
