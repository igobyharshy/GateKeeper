// Run: npx esbuild shared/test/transfer.test.ts --bundle --platform=node --outfile=/tmp/tr.cjs && node /tmp/tr.cjs
import assert from 'node:assert/strict'
import { exportProfiles, mergeRules, parseImport } from '../transfer'
import { ruleMatches } from '../rules'
import { DEFAULT_BLOCK_CONFIG } from '../model'

// A Dawdle Block save file, as its Options › Export writes it.
const dawdle = JSON.stringify({
  blocksetDatas: {
    0: {
      name: 'Distraction blockers', requireActive: true, annoyMode: false, timeAllowed: 300000, resetTime: 3 * 3600000, lastReset: 0,
      activeDays: [false, true, true, true, true, true, false], activeTime: { from: 9 * 3600000, to: 18 * 3600000 },
      blacklist: [
        { type: 'ytChannel', value: { name: 'MrBeast', id: 'UCX6OQ3DkcsbYNE6H8uQQuVA' } },
        { type: 'ytCategory', value: { name: 'Movies', id: 30 } },
        { type: 'urlEquals', value: 'www.youtube.com/@DJPeachCobbler' },
        { type: 'urlPrefix', value: 'www.reddit.com' },
        { type: 'urlRegexp', value: '^www\\.youtube\\.com/shorts' },
        { type: 'somethingNew', value: 'x' },
        { type: 'ytChannel', value: { name: 'MrBeast', id: 'UCX6OQ3DkcsbYNE6H8uQQuVA' } },
      ],
      whitelist: [{ type: 'ytChannel', value: { name: '3Blue1Brown', id: 'UCYO_jab_esuFRV4b17AJtAw' } }],
    },
  },
  generalOptions: { darkTheme: true },
})
const p = parseImport(dawdle)
assert.equal(p.source, 'dawdle')
assert.equal(p.profiles.length, 1)
const c = p.profiles[0].config
assert.equal(p.profiles[0].name, 'Distraction blockers')
assert.deepEqual(c.days, [true, true, true, true, true, false, false]) // Sunday-first → Monday-first
assert.equal(c.from, 540)
assert.equal(c.to, 1080)
assert.equal(c.allowanceMinutes, 5)
assert.equal(c.resetMinute, 180)
assert.equal(c.activeOnly, true)
assert.equal(c.block.length, 5) // duplicate channel and unknown type dropped
assert.deepEqual(c.block[0], { field: 'ytChannel', op: 'equals', value: 'UCX6OQ3DkcsbYNE6H8uQQuVA', label: 'MrBeast' })
assert.deepEqual(c.block[1], { field: 'ytCategory', op: 'equals', value: 'Movies' })
assert.deepEqual(c.block[2], { field: 'url', op: 'equals', value: 'https://www.youtube.com/@DJPeachCobbler' })
assert.deepEqual(c.block[3], { field: 'url', op: 'prefix', value: 'https://www.reddit.com' })
assert.equal(c.allow.length, 1)
assert.equal(p.skipped.length, 1)

// Channel rules match by UC id, and by name when the page didn't show the id.
const mr = c.block[0]
assert.ok(ruleMatches(mr, { ytChannel: 'MrBeast\n@MrBeast\nUCX6OQ3DkcsbYNE6H8uQQuVA' }))
assert.ok(ruleMatches(mr, { ytChannel: 'MrBeast\n@MrBeast' }))
assert.ok(!ruleMatches(mr, { ytChannel: 'MrBeast Gaming\n@MrBeastGaming' }))
assert.ok(ruleMatches(c.block[4], { url: 'https://www.youtube.com/shorts/abc' }))
assert.ok(ruleMatches(c.block[2], { url: 'https://www.youtube.com/@DJPeachCobbler' }))

// Gatekeeper's own file round-trips.
const own = exportProfiles([{ name: 'YouTube', enabled: false, config: { ...DEFAULT_BLOCK_CONFIG, block: [mr], allow: [] } }])
const back = parseImport(JSON.stringify(own))
assert.equal(back.source, 'gatekeeper')
assert.equal(back.profiles[0].name, 'YouTube')
assert.equal(back.profiles[0].enabled, false)
assert.deepEqual(back.profiles[0].config.block, [mr])

// Merging skips what's already there.
const m = mergeRules({ ...DEFAULT_BLOCK_CONFIG, block: [mr], allow: [] }, c)
assert.equal(m.addedBlock, 4)
assert.equal(m.addedAllow, 1)

assert.throws(() => parseImport('not json'), /isn't JSON/)
assert.throws(() => parseImport('{"a":1}'), /isn't a Gatekeeper or Dawdle/)
console.log('transfer tests passed')
