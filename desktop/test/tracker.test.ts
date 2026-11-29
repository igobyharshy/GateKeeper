import assert from 'node:assert/strict'
import { Tracker, fileDescription, exeName } from '../src/tracker'

const S = 1000
const code = { app: 'code.exe', appName: 'Visual Studio Code', title: 'main.ts - gatekeeper' }
const chrome = { app: 'chrome.exe', appName: 'Google Chrome', title: 'YouTube' }

// Same window merges; switching ends it at the switch.
let t = new Tracker({ pollMs: 2 * S, afkMs: 180 * S })
let out = [...t.beat(code, 0, 0), ...t.beat(code, 2 * S, 0), ...t.beat(code, 4 * S, 0)]
assert.equal(out.length, 0)
out = t.beat(chrome, 6 * S, 0)
assert.equal(out.length, 1)
assert.equal(out[0].end - out[0].start, 6 * S)
assert.equal(t.cur?.app, 'chrome.exe')

// Away from the keyboard: idle time is taken back off.
t = new Tracker({ pollMs: 2 * S, afkMs: 180 * S })
for (let i = 0; i <= 300; i += 2) t.beat(code, i * S, i > 100 ? (i - 100) * S : 0)
const afk = t.beat(code, 302 * S, 202 * S)
assert.equal(t.cur, null)
// It ended once idle passed 3 minutes (at 280s, idle 180s) -> event 0..100s.
assert.equal(afk.length, 0) // already emitted earlier
t = new Tracker({ pollMs: 2 * S, afkMs: 180 * S })
let all: any[] = []
for (let i = 0; i <= 300; i += 2) all.push(...t.beat(code, i * S, i > 100 ? (i - 100) * S : 0))
assert.equal(all.length, 1)
assert.equal(all[0].end - all[0].start, 100 * S)

// Sleep: a long gap ends the event where it was last seen.
t = new Tracker({ pollMs: 2 * S, afkMs: 180 * S })
t.beat(code, 0, 0)
t.beat(code, 10 * S, 0)
out = t.beat(code, 3600 * S, 0)
assert.equal(out.length, 1)
assert.equal(out[0].end, 10 * S)
assert.equal(t.cur?.start, 3600 * S)

// Locked / nothing in front ends it.
t = new Tracker({ pollMs: 2 * S, afkMs: 180 * S })
t.beat(code, 0, 0)
out = t.beat(null, 4 * S, 0)
assert.equal(out.length, 1)
assert.equal(t.cur, null)

// Version resource parsing.
function str(key: string, value: string) {
  const k = Buffer.from(key + '\0', 'utf16le')
  const head = Buffer.alloc(6)
  head.writeUInt16LE(value.length + 1, 2)
  let b = Buffer.concat([head, k])
  while (b.length % 4) b = Buffer.concat([b, Buffer.alloc(1)])
  b = Buffer.concat([b, Buffer.from(value + '\0', 'utf16le')])
  while (b.length % 4) b = Buffer.concat([b, Buffer.alloc(1)])
  return b
}
const block = Buffer.concat([Buffer.alloc(40), str('CompanyName', 'Microsoft'), str('FileDescription', 'Visual Studio Code')])
assert.equal(fileDescription(block), 'Visual Studio Code')
assert.equal(fileDescription(Buffer.alloc(64)), null)
assert.equal(exeName('C:\\Program Files\\Microsoft VS Code\\Code.exe'), 'code.exe')

console.log('tracker tests passed')
