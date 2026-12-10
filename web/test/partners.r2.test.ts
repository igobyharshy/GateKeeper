// QA round 2 for the phone Partners page. Run from the repo root:
//   npx esbuild web/test/partners.r2.test.ts --bundle --platform=node --format=esm --outfile=/tmp/tr2.mjs --define:import.meta.env.DEV=false && node /tmp/tr2.mjs
// "KNOWN BUG" tests pass while the bug exists (the assertion shows the wrong behaviour) and fail once it is fixed:
// then turn them into plain tests. Findings: docs/work/partners-phone/test-functional-r2.md.
import assert from 'node:assert/strict'
import type { PartnerBlock, TheirAsk } from '../src/asks'
import type { Share } from '../src/share'
import { buildPeople, daysLeft, initial, when } from '../src/pages/partners/model'

const share = (id: string, role: 'owner' | 'viewer', partner: string | null, extra: Partial<Share> = {}): Share => ({
  id, role, status: 'active', mine: role === 'owner', partner, code: null, created_at: '2026-11-01T10:00:00Z', accepted_at: '2026-11-02T10:00:00Z', ...extra,
})
const ask = (id: string, who: string): TheirAsk => ({ id, who, where: 'Pixel', action: 'unlock', minutes: 15, asked_at: '2026-11-30T10:00:00Z' })
const tests: [string, () => void | Promise<void>][] = []
const test = (name: string, f: () => void | Promise<void>) => tests.push([name, f])
const knownBug = (name: string, f: () => void) => tests.push([`KNOWN BUG ${name}`, () => {
  let threw = false
  try { f() } catch { threw = true }
  if (!threw) throw new Error('the bug seems fixed: turn this into a plain test')
}])
/** Runs [f] with the process in time zone [tz]. */
const inZone = (tz: string, f: () => void) => { const old = process.env.TZ; process.env.TZ = tz; try { f() } finally { if (old === undefined) delete process.env.TZ; else process.env.TZ = old } }

// ---- R11 dates in several zones (IST, a negative offset, and DST changes)
for (const tz of ['Asia/Calcutta', 'America/Los_Angeles', 'America/Sao_Paulo', 'Pacific/Auckland']) {
  test(`R11 ${tz}: 00:10 today is "Just now"/min, a message from 23:50 the evening before is minutes old, not "Yesterday"`, () => inZone(tz, () => {
    const now = new Date(2026, 10, 15, 0, 10).getTime()
    assert.equal(when(new Date(2026, 10, 14, 23, 50).getTime() && new Date(2026, 10, 14, 23, 50).toISOString(), now), '20 min ago')
  }))
  test(`R11 ${tz}: "Yesterday" is the calendar day before, whatever the hours between`, () => inZone(tz, () => {
    const now = new Date(2026, 10, 15, 0, 30).getTime()
    assert.equal(when(new Date(2026, 10, 14, 0, 5).toISOString(), now), 'Yesterday') // 24 h 25 min
    assert.equal(when(new Date(2026, 10, 14, 23, 0).toISOString(), now), 'Yesterday') // 1.5 h ago, but the day before: by design (calendar days)
    const late = new Date(2026, 10, 15, 23, 50).getTime()
    assert.equal(when(new Date(2026, 10, 14, 0, 5).toISOString(), late), 'Yesterday') // 47 h 45 min is still "Yesterday"
    assert.equal(when(new Date(2026, 10, 13, 23, 59).toISOString(), late), new Date(2026, 10, 13).toLocaleDateString([], { weekday: 'short' }))
  }))
  test(`R11 ${tz}: day 7 back is a date, day 6 back a weekday`, () => inZone(tz, () => {
    const now = new Date(2026, 10, 15, 12, 0).getTime()
    assert.equal(when(new Date(2026, 10, 9, 12, 0).toISOString(), now), new Date(2026, 10, 9).toLocaleDateString([], { weekday: 'short' }))
    assert.equal(when(new Date(2026, 10, 8, 12, 0).toISOString(), now), new Date(2026, 10, 8).toLocaleDateString([], { month: 'short', day: 'numeric' }))
  }))
}
test('R11 DST: the clocks go back (LA, 1 Nov 2026) and forward (8 Mar 2026): calendar days still count whole days', () => inZone('America/Los_Angeles', () => {
  // 25-hour day: 00:30 on the 1st to 00:30 on the 2nd is 25 h, and "Yesterday".
  assert.equal(when(new Date(2026, 10, 1, 0, 30).toISOString(), new Date(2026, 10, 2, 0, 30).getTime()), 'Yesterday')
  // 23-hour day: 00:30 on 8 Mar to 00:30 on 9 Mar is 23 h, and still "Yesterday" (not "23 h ago").
  assert.equal(when(new Date(2026, 2, 8, 0, 30).toISOString(), new Date(2026, 2, 9, 0, 30).getTime()), 'Yesterday')
  assert.equal(when(new Date(2026, 2, 8, 12, 0).toISOString(), new Date(2026, 2, 9, 12, 0).getTime()), 'Yesterday')
}))
test('R11 a time in the future (clock skew) reads "Just now" and never throws', () => {
  assert.equal(when(new Date(Date.now() + 3_600_000).toISOString()), 'Just now')
})
test('daysLeft: exact boundaries (14 at creation, 14 at 1 ms, 13 just past a day, never 0)', () => {
  const t = Date.parse('2026-11-01T10:00:00Z')
  assert.equal(daysLeft('2026-11-01T10:00:00Z', t), 14)
  assert.equal(daysLeft('2026-11-01T10:00:00Z', t + 1), 14)
  assert.equal(daysLeft('2026-11-01T10:00:00Z', t + 86_400_000 + 1), 13)
  assert.equal(daysLeft('2026-11-01T10:00:00Z', t + 13 * 86_400_000 + 1), 1)
  assert.equal(daysLeft('2026-11-01T10:00:00Z', t + 20 * 86_400_000), 1)
})

// ---- R9 / R12 around asks and names
test('R9 two asks from one stranger share one card; names differing only in case/space are the same stranger', () => {
  const { people, asks } = buildPeople([], [ask('a1', 'Zoe '), ask('a2', 'zoe')], [])
  assert.equal(people.length, 1)
  assert.equal(asks[0].personId, asks[1].personId)
})
test('R9 a stranger card and a real person of another name coexist, asks first', () => {
  const { people } = buildPeople([share('1', 'viewer', 'Amy'), share('2', 'viewer', 'Bo')], [ask('a1', 'Nobody')], [])
  assert.deepEqual(people.map((p) => p.name), ['Nobody', 'Amy', 'Bo'])
  assert.equal(people[0].nameOnly, true)
})
test('R12 an ask never attaches to a person only I am seen by (they see me, I do not see them): it is a stranger card', () => {
  const { people, asks } = buildPeople([share('1', 'owner', 'Zoe')], [ask('a1', 'Zoe')], [])
  assert.equal(people.length, 2)
  assert.equal(people.filter((p) => p.nameOnly).length, 1)
  assert.ok(asks[0].personId.startsWith('ask:'))
})
test('blocks of a share that is not listed are dropped, never attached to a stranger', () => {
  const b: PartnerBlock = { id: 'b', share: 'zz', who: 'Zoe', at: '2026-11-30T10:00:00Z', kind: 'site', what: 'x.com', app_name: null, device: null }
  const { blocks } = buildPeople([share('1', 'viewer', 'Zoe')], [], [b])
  assert.equal(blocks.length, 0)
})
test('pending and ended shares never make a person', () => {
  const { people } = buildPeople([share('1', 'viewer', 'Zoe', { status: 'pending' }), share('2', 'owner', 'Yan', { status: 'ended' as Share['status'] })], [], [])
  assert.equal(people.length, 0)
})

// ---- Names
test('initial: plain, accented, lowercase, empty', () => {
  assert.equal(initial('sam'), 'S')
  assert.equal(initial('émile'), 'É')
  assert.equal(initial('   '), '?')
  assert.equal(initial(''), '?')
})
knownBug('F2-01 a name that starts with an emoji gives half a surrogate pair as the avatar letter', () => {
  const l = initial('🎉 Party')
  assert.equal(l, '🎉') // fails today: l is a lone surrogate "\ud83c"
})

let failures = 0
for (const [name, f] of tests) {
  try { await f(); console.log('ok  ', name) } catch (e) { failures++; console.log('FAIL', name, e) }
}
if (failures) process.exit(1)
