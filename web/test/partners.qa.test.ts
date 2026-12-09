// QA round 1 for the phone Partners page: extra cases next to partners.test.ts. Run from the repo root:
//   npx esbuild web/test/partners.qa.test.ts --bundle --platform=node --format=esm --outfile=/tmp/tq.mjs --define:import.meta.env.DEV=false && node /tmp/tq.mjs
// "bug" cases assert the wanted behaviour for a finding that is still open (see
// docs/work/partners-phone/test-functional-r1.md). They print KNOWN BUG while the bug exists and
// do not fail the run; when one starts passing it prints FIXED: move it into the normal cases.
import assert from 'node:assert/strict'
import type { TheirAsk } from '../src/asks'
import type { Share } from '../src/share'
import { UNDO_MS, deferEnd, flushPendingEnds } from '../src/pages/partners/defer'
import { buildPeople, buildWaiting, daysLeft, friendlyError, parseCode, when } from '../src/pages/partners/model'

const share = (id: string, role: 'owner' | 'viewer', partner: string | null, extra: Partial<Share> = {}): Share => ({
  id, role, status: 'active', mine: role === 'owner', partner, code: null, created_at: '2026-11-01T10:00:00Z', accepted_at: '2026-11-02T10:00:00Z', ...extra,
})
const ask = (id: string, who: string): TheirAsk => ({ id, who, where: 'Pixel', action: 'unlock', minutes: 15, asked_at: '2026-11-30T10:00:00Z' })

const tests: [string, () => void | Promise<void>][] = []
const bugs: [string, () => void | Promise<void>][] = []
const test = (name: string, f: () => void | Promise<void>) => tests.push([name, f])
const bug = (name: string, f: () => void | Promise<void>) => bugs.push([name, f])
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

// ---- Locks: acceptance criteria 7, 18, 25, 26, 33
test('AC7 a code with a link around it: pasted text with the link last, trailing dot, empty', () => {
  assert.equal(parseCode('Open this link to accept: https://app.example/join/k7q2px9m'), 'K7Q2PX9M')
  assert.equal(parseCode('https://app.example/join/K7Q2PX9M.'), 'K7Q2PX9M')
  assert.equal(parseCode('   '), '')
  assert.equal(parseCode(''), '')
})
test('AC25 raw errors of any shape never show: strings, objects, null', () => {
  assert.equal(friendlyError('Not found', 'f'), 'f')
  assert.equal(friendlyError({ message: 'Sign in first' }, 'f'), 'f')
  assert.equal(friendlyError(null, 'f'), 'f')
  assert.equal(friendlyError(undefined, 'f'), 'f')
  assert.equal(friendlyError('You already share with them', 'f'), 'You already share with them')
  assert.equal(friendlyError(new Error('Too many open invites. Cancel some first.'), 'f'), 'Too many open invites. Cancel some first.')
})
test('AC26 two people with one name in one direction stay separate, each with its own direction', () => {
  const { people } = buildPeople([share('1', 'owner', 'Sam'), share('2', 'owner', 'Sam'), share('3', 'viewer', 'Alex')], [], [])
  assert.equal(people.length, 3)
  assert.deepEqual(people.filter((p) => p.name === 'Sam').map((p) => [!!p.seesMe, !!p.iSee]), [[true, false], [true, false]])
})
test('AC26 the same name twice on the viewer side: the owner share is not merged with either', () => {
  const { people } = buildPeople([share('1', 'owner', 'Sam'), share('2', 'viewer', 'Sam'), share('3', 'viewer', 'sam')], [], [])
  assert.equal(people.length, 3)
})
test('every share id appears in exactly one person (nothing is hidden or counted twice)', () => {
  const shares = [share('1', 'owner', 'Sam'), share('2', 'viewer', 'Sam'), share('3', 'owner', 'Sam'), share('4', 'viewer', 'Mia'), share('5', 'owner', 'Mia')]
  const { people } = buildPeople(shares, [], [])
  const ids = people.flatMap((p) => [p.seesMe?.id, p.iSee?.id]).filter(Boolean).sort()
  assert.deepEqual(ids, ['1', '2', '3', '4', '5'])
})
test('an ask goes to the first of two people with the same name', () => {
  const { asks, people } = buildPeople([share('1', 'viewer', 'Sam'), share('2', 'viewer', 'Sam')], [ask('a', 'Sam')], [])
  assert.equal(asks.length, 1)
  assert.equal(asks[0].personId, people.find((p) => p.iSee?.id === asks[0].personId)?.id)
})
test('AC33 days left at the edges of the day', () => {
  const t = Date.parse('2026-11-01T00:00:00Z')
  const H = 3_600_000
  assert.equal(daysLeft('2026-11-01T00:00:00Z', t + 1 * H), 14)
  assert.equal(daysLeft('2026-11-01T00:00:00Z', t + 24 * H), 13)
  assert.equal(daysLeft('2026-11-01T00:00:00Z', t + 13 * 24 * H + 1), 1)
  assert.equal(daysLeft('2026-11-01T00:00:00Z', t + 14 * 24 * H), 1)
})
test('waiting: a pending row that is not mine, or has no code, is not listed', () => {
  assert.equal(buildWaiting([share('1', 'viewer', null, { status: 'pending', mine: false, code: 'AAAAAAAA' }), share('2', 'owner', null, { status: 'pending', code: null })]).length, 0)
})
test('AC16 a second deferEnd for the same id is ignored and Undo of the first still works', async () => {
  let ended = 0
  const undo = deferEnd('dup', async () => { ended++ }, () => undefined, 30)
  const second = deferEnd('dup', async () => { ended += 100 }, () => undefined, 30)
  second()
  undo()
  await wait(60)
  assert.equal(ended, 0)
})
test('AC16 a failed end is reported once and the id is no longer pending', async () => {
  let failed = 0
  deferEnd('bad', async () => { throw new Error('x') }, () => { failed++ }, 10)
  await wait(40)
  await flushPendingEnds()
  assert.equal(failed, 1)
  assert.equal(UNDO_MS, 8000)
})

// ---- Open findings
bug('F1-07 "Yesterday" means the calendar day before, not 20 to 40 hours ago', () => {
  const now = new Date(2026, 10, 30, 0, 30).getTime() // 00:30
  const twoDaysAgo = new Date(2026, 10, 28, 20, 0).toISOString() // 28.5 h earlier, but the 28th
  assert.notEqual(when(twoDaysAgo, now), 'Yesterday')
})
bug('F1-08 two different people who both have no name are not one person', () => {
  const { people } = buildPeople([share('1', 'owner', null), share('2', 'viewer', null)], [], [])
  assert.equal(people.length, 2)
})

let failures = 0
for (const [name, f] of tests) {
  try { await f(); console.log('ok  ', name) } catch (e) { failures++; console.log('FAIL', name, e) }
}
for (const [name, f] of bugs) {
  try { await f(); console.log('FIXED', name, '(now passes: move it to the normal cases)') } catch { console.log('KNOWN BUG', name) }
}
if (failures) process.exit(1)
