// Pure logic of the phone Partners page. Run from the repo root:
//   npx esbuild web/test/partners.test.ts --bundle --platform=node --format=esm --outfile=/tmp/t.mjs --define:import.meta.env.DEV=false && node /tmp/t.mjs
import assert from 'node:assert/strict'
import type { PartnerBlock, TheirAsk } from '../src/asks'
import type { Share } from '../src/share'
import { UNDO_MS, deferEnd, flushPendingEnds, latestWins } from '../src/pages/partners/defer'
import { A } from '../src/pages/partners/copy'
import { buildPeople, buildWaiting, daysLeft, friendlyError, parseCode, peekFailure, askEnded } from '../src/pages/partners/model'

const DAY = 86_400_000
const share = (id: string, role: 'owner' | 'viewer', partner: string | null, extra: Partial<Share> = {}): Share => ({
  id, role, status: 'active', mine: role === 'owner', partner, code: null, created_at: '2026-11-01T10:00:00Z', accepted_at: '2026-11-02T10:00:00Z', ...extra,
})
const ask = (id: string, who: string): TheirAsk => ({ id, who, where: 'Pixel', action: 'unlock', minutes: 15, asked_at: '2026-11-30T10:00:00Z' })
const block = (id: string, shareId: string): PartnerBlock => ({ id, share: shareId, who: 'x', at: '2026-11-30T10:00:00Z', kind: 'site', what: null, app_name: null, device: null })

const tests: [string, () => void | Promise<void>][] = []
const test = (name: string, f: () => void | Promise<void>) => tests.push([name, f])

// Merging
test('merges both directions of one person by a unique name', () => {
  const { people } = buildPeople([share('1', 'owner', 'Sam'), share('2', 'viewer', ' sam ')], [], [])
  assert.equal(people.length, 1)
  assert.equal(people[0].id, '2')
  assert.ok(people[0].seesMe && people[0].iSee)
})
test('never merges an ambiguous name', () => {
  const { people } = buildPeople([share('1', 'owner', 'Sam'), share('2', 'owner', 'Sam'), share('3', 'viewer', 'Sam')], [], [])
  assert.equal(people.length, 3)
})
test('keeps different names apart and sorts A to Z', () => {
  const { people } = buildPeople([share('1', 'owner', 'Priya'), share('2', 'viewer', 'Alex'), share('3', 'owner', null)], [], [])
  assert.deepEqual(people.map((p) => p.name), ['Alex', 'Priya', 'Someone'])
})
test('ignores pending shares as people', () => {
  assert.equal(buildPeople([share('1', 'owner', null, { status: 'pending', code: 'ABCDEFGH' })], [], []).people.length, 0)
})
test('puts people with an ask first', () => {
  const { people, asks } = buildPeople([share('1', 'viewer', 'Alex'), share('2', 'viewer', 'Zed')], [ask('a', 'Zed')], [])
  assert.equal(people[0].name, 'Zed')
  assert.equal(asks[0].personId, '2')
})
// Attaching
test('an ask from someone whose days I do not see gets a name-only card, not their row', () => {
  const { people, asks } = buildPeople([share('1', 'owner', 'Sam')], [ask('a', 'Sam')], [])
  assert.equal(asks.length, 1)
  assert.equal(people.find((p) => p.id === asks[0].personId)?.nameOnly, true)
  assert.equal(people.find((p) => p.seesMe)?.nameOnly, undefined)
})
test('a block attaches by share id, and unknown shares are dropped', () => {
  const { blocks } = buildPeople([share('2', 'viewer', 'Sam')], [], [block('b1', '2'), block('b2', '9')])
  assert.deepEqual(blocks.map((b) => [b.id, b.personId]), [['b1', '2']])
})
// Waiting
test('waiting links: direction, newest first, scope only for shares', () => {
  const w = buildWaiting([
    share('1', 'owner', null, { status: 'pending', code: 'AAAAAAAA', created_at: '2026-11-10T00:00:00Z', accepted_at: null }),
    share('2', 'viewer', null, { status: 'pending', code: 'BBBBBBBB', mine: true, created_at: '2026-11-12T00:00:00Z', accepted_at: null }),
    share('3', 'viewer', 'Sam'),
  ])
  assert.deepEqual(w.map((x) => [x.id, x.dir, !!x.scope]), [['2', 'ask', false], ['1', 'share', true]])
})
test('days left: 14 when new, plural, 1 at the end, never below 1', () => {
  const t = '2026-11-01T00:00:00Z'
  const at = (days: number) => Date.parse(t) + days * DAY
  assert.equal(daysLeft(t, at(0)), 14)
  assert.equal(daysLeft(t, at(12.5)), 2)
  assert.equal(daysLeft(t, at(13.5)), 1)
  assert.equal(daysLeft(t, at(20)), 1)
  assert.equal(A.waiting.line('2 h ago', 1), 'Sent 2 h ago · ends in 1 day')
  assert.equal(A.waiting.line('2 h ago', 2), 'Sent 2 h ago · ends in 2 days')
})
// Codes and errors
test('parses codes and pasted links', () => {
  assert.equal(parseCode(' k7q2-px9m '), 'K7Q2PX9M')
  assert.equal(parseCode('https://app.example/join/k7q2px9m'), 'K7Q2PX9M')
  assert.equal(parseCode('https://app.example/join/K7Q2PX9M/?x=1#y'), 'K7Q2PX9M')
})
test('maps errors: plain ones pass, raw ones never show', () => {
  assert.equal(friendlyError(new Error('You already see them'), 'x'), 'You already see them')
  assert.equal(friendlyError(new Error('Failed to fetch'), 'fallback'), 'fallback')
  assert.equal(friendlyError(new Error('Not found'), 'fallback'), 'fallback')
  assert.equal(peekFailure(new Error('This invite is no longer valid')), 'dead')
  assert.equal(peekFailure(new Error('Failed to fetch')), 'network')
  assert.ok(askEnded(new Error('Already answered or too old')))
})
test('block lines', () => {
  assert.equal(A.blockLabel(null, false, 1), 'Something was blocked')
  assert.equal(A.blockLabel(null, false, 3), 'Something was blocked 3 times')
  assert.equal(A.blockLabel('reddit.com', false, 2), 'reddit.com blocked twice')
  assert.equal(A.blockLabel('YouTube', true, 1), 'YouTube time limit reached')
})
// Undo and saving
test('undo within the time sends no end; otherwise it ends once', async () => {
  let ended = 0
  const undo = deferEnd('u', async () => { ended++ }, () => undefined, 20)
  undo()
  await new Promise((r) => setTimeout(r, 40))
  assert.equal(ended, 0)
  deferEnd('e', async () => { ended++ }, () => undefined, 20)
  await new Promise((r) => setTimeout(r, 40))
  assert.equal(ended, 1)
  assert.equal(UNDO_MS, 8000)
})
test('flush ends pending right away, once, and reports a failure', async () => {
  let ended = 0
  let failed = 0
  deferEnd('f1', async () => { ended++ }, () => undefined, 60_000)
  deferEnd('f2', async () => { throw new Error('x') }, () => { failed++ }, 60_000)
  await Promise.all([flushPendingEnds(), flushPendingEnds()])
  assert.equal(ended, 1)
  assert.equal(failed, 1)
})
test('latestWins saves one at a time and only the newest after a busy spell', async () => {
  const saved: number[] = []
  let settled = 0
  const push = latestWins(async (n: number) => { await new Promise((r) => setTimeout(r, 10)); saved.push(n) }, () => { settled++ })
  push(1); push(2); push(3); push(4)
  await new Promise((r) => setTimeout(r, 60))
  assert.deepEqual(saved, [1, 4])
  assert.equal(settled, 1)
})
test('latestWins stops at a failure and reports it', async () => {
  let reported: unknown
  const push = latestWins(async () => { throw new Error('no') }, (f) => { reported = f?.cause })
  push(1)
  await new Promise((r) => setTimeout(r, 10))
  assert.equal((reported as Error).message, 'no')
})

let failures = 0
for (const [name, f] of tests) {
  try { await f(); console.log('ok  ', name) } catch (e) { failures++; console.log('FAIL', name, e) }
}
if (failures) process.exit(1)
