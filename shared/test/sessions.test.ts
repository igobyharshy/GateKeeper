// Run: npx esbuild shared/test/sessions.test.ts --bundle --platform=node --outfile=/tmp/t.cjs && node /tmp/t.cjs
import assert from 'node:assert/strict'
import { byDay, hourly, joinSpans, JOIN_MS } from '../sessions'

const M = 60_000
const H = 60 * M

// 1. Three viewings of the same title: two close together join, one an hour later is its own.
{
  const s = joinSpans([[0, 10 * M], [10 * M + 30_000, 20 * M], [90 * M, 100 * M]])
  assert.equal(s.length, 2)
  assert.deepEqual([s[0].s, s[0].e], [0, 20 * M])
  // The 30 s gap isn't time in front.
  assert.equal(s[0].ms, 20 * M - 30_000)
  assert.equal(s[1].ms, 10 * M)
}

// 2. Order doesn't matter; overlapping spans (two devices at once) count once.
{
  const s = joinSpans([[5 * M, 15 * M], [0, 10 * M]])
  assert.equal(s.length, 1)
  assert.equal(s[0].ms, 15 * M)
}

// 3. A gap of exactly the join limit starts a new session; just under joins.
{
  assert.equal(joinSpans([[0, M], [M + JOIN_MS, 2 * M + JOIN_MS]]).length, 2)
  assert.equal(joinSpans([[0, M], [M + JOIN_MS - 1, 2 * M + JOIN_MS]]).length, 1)
}

// 4. Empty and zero-length spans.
{
  assert.deepEqual(joinSpans([]), [])
  assert.deepEqual(joinSpans([[5, 5]]), [])
}

// 5. The sessions add up to the row's total.
{
  const spans: [number, number][] = [[0, 3 * M], [4 * M, 6 * M], [30 * M, 31 * M], [31 * M + 10_000, 40 * M]]
  const total = spans.reduce((a, [s, e]) => a + e - s, 0)
  assert.equal(joinSpans(spans).reduce((a, x) => a + x.ms, 0), total)
}

// 6. By day (the dashboard's day start): a session counts on the day it started.
{
  const day = (ms: number) => (ms < 24 * H ? 'd1' : 'd2')
  const g = byDay(joinSpans([[25 * H, 26 * H], [23 * H, 24 * H + 30 * M], [H, 2 * H]]), day)
  assert.deepEqual(g.map(([k, l]) => [k, l.length]), [['d1', 2], ['d2', 1]])
}

// 7. Hourly: 90 minutes from 21:30 over two days is 15 + 30 a day on average... over [days].
{
  const h = hourly([[21 * H + 30 * M, 23 * H]], 1, () => 0)
  assert.equal(h[21], 30)
  assert.equal(h[22], 60)
  assert.equal(hourly([[21 * H + 30 * M, 23 * H]], 2, () => 0)[22], 30)
  // Past midnight goes into the next day's first hour.
  const two = hourly([[23 * H + 30 * M, 24 * H + 15 * M]], 1, (t) => (t < 24 * H ? 0 : 24 * H))
  assert.equal(two[23], 30)
  assert.equal(two[0], 15)
}

console.log('sessions: ok')
