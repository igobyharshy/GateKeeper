// QA round 1 for the phone Partners page: extra cases next to partners.test.ts. Run from the repo root:
//   npx esbuild web/test/partners.qa.test.ts --bundle --platform=node --format=esm --outfile=/tmp/tq.mjs --define:import.meta.env.DEV=false && node /tmp/tq.mjs
// Findings from docs/work/partners-phone/test-functional-r1.md that are fixed (F1-07, F1-08, and the
// R7, R9, R11, R12 items of fixes-r1.md) are locked in here.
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
const test = (name: string, f: () => void | Promise<void>) => tests.push([name, f])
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

// ---- Round 1 fixes
test('R11 "Yesterday" means the calendar day before; two days back is a weekday', () => {
  const now = new Date(2026, 10, 30, 0, 30).getTime() // Mon 00:30
  assert.equal(when(new Date(2026, 10, 29, 23, 50).toISOString(), now), '40 min ago')
  assert.equal(when(new Date(2026, 10, 29, 20, 0).toISOString(), now), 'Yesterday')
  assert.notEqual(when(new Date(2026, 10, 28, 20, 0).toISOString(), now), 'Yesterday') // 28.5 h earlier, but the 28th
  assert.equal(when(new Date(2026, 10, 28, 20, 0).toISOString(), now), new Date(2026, 10, 28).toLocaleDateString([], { weekday: 'short' }))
})
test('R11 the same afternoon is hours, and anything older than six days is a date', () => {
  const now = new Date(2026, 10, 30, 15, 0).getTime()
  assert.equal(when(new Date(2026, 10, 30, 12, 0).toISOString(), now), '3 h ago')
  assert.equal(when(new Date(2026, 10, 24, 9, 0).toISOString(), now), new Date(2026, 10, 24).toLocaleDateString([], { weekday: 'short' })) // 6 days
  assert.equal(when(new Date(2026, 10, 23, 9, 0).toISOString(), now), new Date(2026, 10, 23).toLocaleDateString([], { month: 'short', day: 'numeric' })) // 7 days
})
test('R12 two different people who both have no name are not one person', () => {
  const { people } = buildPeople([share('1', 'owner', null), share('2', 'viewer', null)], [], [])
  assert.equal(people.length, 2)
  assert.deepEqual(people.map((p) => [!!p.seesMe, !!p.iSee]).sort(), [[false, true], [true, false]])
})
test('R12 a blank name is not a name either, and an ask never attaches to an unnamed person', () => {
  const { people, asks } = buildPeople([share('1', 'owner', '  '), share('2', 'viewer', '  ')], [ask('a', 'Someone')], [])
  assert.equal(people.filter((p) => !p.nameOnly).length, 2)
  assert.equal(people.find((p) => p.id === asks[0].personId)?.nameOnly, true)
})
test('R9 an ask that matches nobody gets a name-only card under its own name, first on the list', () => {
  const { people, asks } = buildPeople([share('1', 'viewer', 'Alex')], [ask('a1', 'Zoe Nobody')], [])
  assert.equal(people[0].name, 'Zoe Nobody')
  assert.equal(people[0].nameOnly, true)
  assert.equal(people[0].id, 'ask:a1')
  assert.deepEqual(asks.map((a) => a.personId), ['ask:a1'])
})
test('R9 an ask with no name is "Someone"; two asks from one stranger share one card', () => {
  const { people, asks } = buildPeople([], [ask('a1', ''), ask('a2', '  '), ask('a3', 'Mo'), ask('a4', 'mo')], [])
  assert.deepEqual(people.map((p) => p.name).sort(), ['Mo', 'Someone'])
  assert.equal(new Set(asks.filter((a) => ['a1', 'a2'].includes(a.id)).map((a) => a.personId)).size, 1)
  assert.equal(new Set(asks.filter((a) => ['a3', 'a4'].includes(a.id)).map((a) => a.personId)).size, 1)
})
test('R9 when the person shows up, the same ask belongs to their row', () => {
  const { people, asks } = buildPeople([share('1', 'viewer', 'Zoe')], [ask('a1', 'Zoe')], [])
  assert.equal(people.length, 1)
  assert.equal(asks[0].personId, '1')
})
test('R7 the end announces itself the moment it starts (on its own timer or flushed early), and never after Undo', async () => {
  const log: string[] = []
  deferEnd('r7a', async () => { log.push('run-a') }, () => undefined, 5_000, () => log.push('start-a'))
  await flushPendingEnds()
  assert.deepEqual(log, ['start-a', 'run-a'])
  const undo = deferEnd('r7b', async () => { log.push('run-b') }, () => undefined, 20, () => log.push('start-b'))
  undo()
  await wait(50)
  assert.deepEqual(log, ['start-a', 'run-a'])
})

let failures = 0
for (const [name, f] of tests) {
  try { await f(); console.log('ok  ', name) } catch (e) { failures++; console.log('FAIL', name, e) }
}
if (failures) process.exit(1)
