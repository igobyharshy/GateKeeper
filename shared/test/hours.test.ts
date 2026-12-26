import assert from 'node:assert/strict'
import { clipTo, eventsInWindow, hoursLabel, hoursParam, parseHoursParam, windowMinutes, windowOf, type Hours } from '../hours'
import { unionMs } from '../overlap'

const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).getTime()
const MIN = 60_000
const night: Hours = { from: 20 * 60, to: 8 * 60 }

// A link keeps the hours; the whole day (from === to) and junk are "no hours".
assert.equal(hoursParam(night), '2000-0800')
assert.deepEqual(parseHoursParam('2000-0800'), night)
assert.equal(parseHoursParam('0800-0800'), null)
assert.equal(parseHoursParam('2500-0800'), null)
assert.equal(parseHoursParam('8pm'), null)
assert.equal(hoursParam(null), null)

// 8 PM to 8 AM is 12 hours that end the next morning; 9 AM to 5 PM stays in its day.
assert.deepEqual(windowOf('2026-12-20', night), [at(20, 20), at(21, 8)])
assert.equal(windowMinutes(night), 720)
assert.deepEqual(windowOf('2026-12-20', { from: 540, to: 1020 }), [at(20, 9), at(20, 17)])
assert.equal(windowMinutes({ from: 540, to: 1020 }), 480)

// A session across the edge counts only its inside part: 7:50 PM to 8:10 PM is 10 minutes.
{
  const [a, b] = windowOf('2026-12-20', night)
  const got = clipTo([{ s: at(20, 19, 50), e: at(20, 20, 10) }], a, b)
  assert.equal(got[0].e - got[0].s, 10 * MIN)
  assert.equal(clipTo([{ s: at(20, 12), e: at(20, 13) }], a, b).length, 0, 'midday is outside')
}

// A night takes its evening from its own day and its morning from the next day, never twice.
{
  const byDay = new Map([
    ['2026-12-20', [{ s: at(20, 10), e: at(20, 11) }, { s: at(20, 23), e: at(21, 0) }]],
    ['2026-12-21', [{ s: at(21, 0), e: at(21, 1) }, { s: at(21, 7, 30), e: at(21, 9) }, { s: at(21, 22), e: at(21, 22, 30) }]],
  ])
  const n20 = eventsInWindow(byDay, '2026-12-20', night)
  assert.equal(unionMs(n20) / MIN, 60 + 60 + 30, '11 PM–1 AM, and 7:30–8 AM only')
  const n21 = eventsInWindow(byDay, '2026-12-21', night)
  assert.equal(unionMs(n21) / MIN, 30, 'the next night has only its own 10 PM session')
  assert.equal(eventsInWindow(byDay, '2026-12-19', night).length, 0, 'the night before ends at 8 AM on the 20th')
}

// Daylight saving: the window is still 8 PM to 8 AM on the clock.
{
  process.env.TZ = 'America/New_York'
  const [a, b] = windowOf('2026-03-07', night)
  assert.equal(new Date(a).getHours(), 20)
  assert.equal(new Date(b).getHours(), 8)
}

assert.match(hoursLabel(night), /8/)
console.log('hours: ok')
