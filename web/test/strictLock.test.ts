// Pure logic of the Strict Mode lock. Run from the repo root:
//   npx esbuild web/test/strictLock.test.ts --bundle --platform=node --format=esm --outfile=/tmp/t.mjs && node /tmp/t.mjs
import assert from 'node:assert/strict'
import type { Device } from '../../shared/model'
import { lockedBy, otherLockLine, otherLockedPhones } from '../src/strictLock'

const phone = (id: string, name: string, strict: { on: boolean; locked: boolean } | undefined, seen = '2026-12-01T10:00:00Z'): Device =>
  ({ id, kind: 'android', name, last_seen_at: seen, meta: strict ? { strict } : null }) as Device
const NOW = Date.parse('2026-12-02T10:00:00Z')

const tests: [string, () => void][] = [
  ['a computer the dashboard knows: its own lock counts', () => assert.equal(lockedBy({ account: false, inPhoneApp: false, computer: true }), 'computer')],
  ['the old lock for every computer still counts on any computer', () => assert.equal(lockedBy({ account: true, inPhoneApp: false, computer: false }), 'account')],
  ['a phone is never a computer', () => assert.equal(lockedBy({ account: false, inPhoneApp: true, computer: true, phone: { on: true, locked: false } }), null)],
  ['in the phone app, this phone locked: locked', () => assert.equal(lockedBy({ account: false, inPhoneApp: true, phone: { on: true, locked: true } }), 'phone')],
  ['in the phone app, this phone unlocked or off: free', () => {
    assert.equal(lockedBy({ account: false, inPhoneApp: true, phone: { on: true, locked: false } }), null)
    assert.equal(lockedBy({ account: false, inPhoneApp: true, phone: { on: false, locked: false } }), null)
    assert.equal(lockedBy({ account: false, inPhoneApp: true, phone: null }), null)
  }],
  ['the computers lock holds in the phone app too (the database refuses the write)', () => assert.equal(lockedBy({ account: true, inPhoneApp: true, phone: { on: true, locked: false } }), 'account')],
  ['the phone wins when both are locked (its Unlock is the one on this device)', () => assert.equal(lockedBy({ account: true, inPhoneApp: true, phone: { on: true, locked: true } }), 'phone')],
  ['on a computer a phone lock does not lock it', () => assert.equal(lockedBy({ account: false, inPhoneApp: false, phone: { on: true, locked: true } }), null)],
  ['on a computer the account lock holds', () => assert.equal(lockedBy({ account: true, inPhoneApp: false }), 'account')],
  ['nothing locked: free', () => assert.equal(lockedBy({ account: false, inPhoneApp: true, phone: undefined }), null)],
  ['other locked phones: this phone is left out, unlocked and off ones too', () => {
    const list = [phone('a', 'Pixel', { on: true, locked: true }), phone('b', 'Old', { on: true, locked: false }), phone('c', 'Off', { on: false, locked: true }), phone('d', 'Silent', undefined)]
    assert.deepEqual(otherLockedPhones(list, 'x', NOW).map((d) => d.id), ['a'])
    assert.deepEqual(otherLockedPhones(list, 'a', NOW).map((d) => d.id), [])
  }],
  ['a phone not seen for a month no longer counts', () => assert.deepEqual(otherLockedPhones([phone('a', 'P', { on: true, locked: true }, '2026-10-01T00:00:00Z')], null, NOW), [])],
  ['one phone: "Your phone"', () => {
    const p = phone('a', 'Pixel 9a', { on: true, locked: true })
    assert.equal(otherLockLine([p], [p]), 'Your phone is locked. It keeps blocking until you unlock it there.')
  }],
  ['several phones, one locked: it is named', () => {
    const p = phone('a', 'Pixel 9a', { on: true, locked: true })
    assert.equal(otherLockLine([p], [p, phone('b', 'Galaxy', undefined)]), 'Pixel 9a is locked. It keeps blocking until you unlock it there.')
  }],
  ['two locked: counted', () => {
    const a = phone('a', 'A', { on: true, locked: true }), b = phone('b', 'B', { on: true, locked: true })
    assert.equal(otherLockLine([a, b], [a, b]), '2 of your phones are locked. They keep blocking until you unlock them there.')
  }],
  ['none locked: no line', () => assert.equal(otherLockLine([], []), null)],
]

let failed = 0
for (const [name, f] of tests) {
  try { f(); console.log('PASS', name) } catch (e) { failed++; console.log('FAIL', name, (e as Error).message) }
}
console.log(`\n${tests.length - failed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)

