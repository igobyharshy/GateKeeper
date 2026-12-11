// Run: npx esbuild shared/test/profiles.test.ts --bundle --platform=node --outfile=/tmp/pr.cjs && node /tmp/pr.cjs
import assert from 'node:assert/strict'
import { DEFAULT_BLOCK_CONFIG } from '../model'
import { archivePatch, clockShort, contentsLine, copyName, forDevice, isArchived, onDevice, pauseNeeded, pauseOn, profileLine, restorePatch, whenLine } from '../profiles'

const cfg = (p: Partial<typeof DEFAULT_BLOCK_CONFIG> = {}) => ({ ...DEFAULT_BLOCK_CONFIG, ...p })
const NOW = Date.parse('2026-11-30T16:00:00Z')

// Archive and restore keep the profile as it was.
const on = { enabled: true, config: cfg({ block: [{ field: 'domain', op: 'equals', value: 'reddit.com' }] }) }
const a = archivePatch(on, NOW)
assert.equal(a.enabled, false)
assert.deepEqual(a.config.archived, { at: NOW, wasOn: true })
assert.ok(isArchived(a))
assert.deepEqual(a.config.block, on.config.block)
const r = restorePatch(a)
assert.equal(r.enabled, true)
assert.equal('archived' in r.config, false)
assert.equal(restorePatch(archivePatch({ ...on, enabled: false })).enabled, false)

// The pause: only for a profile that blocks something now, isn't brand new, and only while Strict Mode isn't locked.
const old = { ...on, created_at: '2026-11-01T00:00:00Z' }
assert.equal(pauseNeeded(old, { locked: false, now: NOW }), true)
assert.equal(pauseNeeded(old, { locked: true, now: NOW }), false, 'Strict Mode locked: Strict decides')
assert.equal(pauseNeeded({ ...old, enabled: false }, { locked: false, now: NOW }), false, 'off')
assert.equal(pauseNeeded(old, { locked: false, now: NOW, pauseOff: true }), false, 'pause turned off')
assert.equal(pauseOn(undefined), true, 'on by default')
assert.equal(pauseOn({}), true, 'on by default')
assert.equal(pauseOn({ pause: false }), false)
assert.equal(pauseNeeded({ ...old, ...archivePatch(old) }, { locked: false, now: NOW }), false, 'archived')
assert.equal(pauseNeeded({ ...on, created_at: new Date(NOW - 5 * 60_000).toISOString() }, { locked: false, now: NOW }), false, '5 min old')
assert.equal(pauseNeeded({ ...on, created_at: new Date(NOW - 11 * 60_000).toISOString() }, { locked: false, now: NOW }), true, '11 min old')
assert.equal(pauseNeeded(on, { locked: false, now: NOW }), true, 'no created_at: pause')

// Lines.
assert.equal(clockShort(9 * 60), '9 AM')
assert.equal(clockShort(18 * 60 + 30), '6:30 PM')
assert.equal(clockShort(0), '12 AM')
assert.equal(whenLine(cfg()), 'All day, every day')
assert.equal(whenLine(cfg({ days: [true, true, true, true, true, false, false], from: 540, to: 1080 })), 'Weekdays, 9 AM–6 PM')
assert.equal(whenLine(cfg({ allowanceMinutes: 30 })), '30 min a day · Every day')
assert.equal(whenLine(cfg({ days: [true, false, true, false, true, false, false] })), 'All day, Mon, Wed, Fri')
assert.equal(contentsLine(cfg()), '0 rules')
assert.equal(contentsLine(on.config), '1 rule')
assert.equal(contentsLine(cfg({ phone: { sections: ['ig_reels'], allSites: true } })), '1 app section · every website')
assert.equal(profileLine({ enabled: false, config: on.config }), '1 rule · Off')
assert.equal(profileLine({ ...on, ...archivePatch(on) }), '1 rule · Archived')
assert.equal(copyName('Work', ['Work', 'Copy of Work']), 'Copy of Work 2')

// Per-device profiles: none chosen = everywhere; a computer covers its browsers (the browser passes its parent's id).
assert.equal(onDevice(cfg(), ['phone1']), true)
assert.equal(onDevice(cfg({ devices: [] }), ['phone1']), true)
assert.equal(onDevice(cfg({ devices: ['pc1'] }), ['phone1']), false)
assert.equal(onDevice(cfg({ devices: ['pc1'] }), ['browser1', 'pc1']), true)
assert.equal(onDevice(cfg({ devices: ['pc1'] }), ['browser1', null]), false)
const here = forDevice([{ id: 'a', enabled: true, config: cfg({ devices: ['pc1'] }) }, { id: 'b', enabled: true, config: cfg() }], ['phone1'])
assert.deepEqual(here.map((s) => [s.enabled, !!s.elsewhere]), [[false, true], [true, false]])

console.log('profiles: all passed')
