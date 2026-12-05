// Run with: npm test
import assert from 'node:assert/strict'
import { inSchedule, scheduleEnds, periodStart, evaluate, usageKey } from '../src/engine.ts'
import { DEFAULT_BLOCK_CONFIG, type BlockSet } from '../../shared/model.ts'
import { describeRule, ruleMatches, sameRule } from '../../shared/rules.ts'

const d = (s: string) => new Date(s) // local time
const cfg = (o: object) => ({ ...DEFAULT_BLOCK_CONFIG, ...o })

// Schedules. 2026-11-30 is a Monday.
assert.equal(inSchedule(cfg({}), d('2026-11-30T10:00')), true)
assert.equal(inSchedule(cfg({ from: 540, to: 1020 }), d('2026-11-30T08:59')), false)
assert.equal(inSchedule(cfg({ from: 540, to: 1020 }), d('2026-11-30T09:00')), true)
assert.equal(inSchedule(cfg({ from: 540, to: 1020 }), d('2026-11-30T17:00')), false)
const weekdays = [true, true, true, true, true, false, false]
assert.equal(inSchedule(cfg({ days: weekdays }), d('2026-12-05T10:00')), false) // Saturday
// Overnight 22:00–06:00 belongs to the day it starts: Friday night on, Saturday night off.
const night = cfg({ from: 1320, to: 360, days: weekdays })
assert.equal(inSchedule(night, d('2026-12-05T02:00')), true) // Sat 2am = Friday's night
assert.equal(inSchedule(night, d('2026-12-05T23:00')), false)
assert.equal(scheduleEnds(night, d('2026-12-04T23:00')), d('2026-12-05T06:00').getTime())

// Allowance periods.
assert.equal(periodStart(240, d('2026-11-30T03:00')), d('2026-11-29T04:00').getTime())
assert.equal(periodStart(240, d('2026-11-30T05:00')), d('2026-11-30T04:00').getTime())

// Verdicts, including the meta-level AND.
const anime: BlockSet = {
  id: 'a', name: 'Anime on Pinterest', enabled: true, position: 0,
  config: cfg({ block: [{ field: 'domain', op: 'contains', value: 'pinterest', and: [{ field: 'page', op: 'contains', value: 'anime' }] }] }),
}
const yt: BlockSet = {
  id: 'y', name: 'YouTube', enabled: true, position: 1,
  config: cfg({ allowanceMinutes: 30, block: [{ field: 'domain', op: 'equals', value: 'youtube.com' }], allow: [{ field: 'ytChannel', op: 'contains', value: '@3blue1brown' }] }),
}
const now = d('2026-11-30T12:00')
const pin = (page: string) => evaluate([anime], { domain: 'pinterest.com', url: 'https://pinterest.com/search', page }, {}, now)
assert.equal(pin('cute anime wallpapers')[0]?.blocked, true)
assert.equal(pin('kitchen ideas').length, 0)
assert.equal(evaluate([anime], { domain: 'google.com', page: 'anime' }, {}, now).length, 0)

const ytS = { domain: 'youtube.com', url: 'https://www.youtube.com/watch?v=1', ytChannel: 'Some Channel @somechannel' }
assert.equal(evaluate([yt], ytS, {}, now)[0].blocked, false)
const used = { [usageKey('y', 0, now)]: 1800 }
const v = evaluate([yt], ytS, used, now)[0]
assert.equal(v.blocked, true)
assert.equal(v.until, d('2026-12-01T00:00').getTime())
assert.equal(evaluate([yt], { ...ytS, ytChannel: '3Blue1Brown @3blue1brown' }, used, now).length, 0)

// The popup's "Block this channel": an exact @handle matches whichever line the page sends.
const byHandle = { field: 'ytChannel' as const, op: 'equals' as const, value: '@AsmonTV', label: 'Asmongold TV' }
assert.equal(ruleMatches(byHandle, { ytChannel: 'Asmongold TV\n@AsmonTV\nUC8ZQ5Ow' }), true)
assert.equal(ruleMatches(byHandle, { ytChannel: 'Asmongold Clips\n@AsmonClips' }), false)
assert.equal(ruleMatches({ ...byHandle, value: 'Asmongold TV' }, { ytChannel: 'Asmongold TV\n@AsmonTV' }), true)
assert.equal(describeRule(byHandle), 'YouTube channel is “Asmongold TV” (@AsmonTV)')
assert.equal(sameRule(byHandle, { field: 'ytChannel', op: 'equals', value: '@asmontv ' }), true)
assert.equal(sameRule(byHandle, { field: 'ytChannel', op: 'contains', value: '@AsmonTV' }), false)

console.log('engine tests passed')
