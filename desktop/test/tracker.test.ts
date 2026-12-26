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

// ---- Build 24: background apps -----------------------------------------------------------------
import { BackgroundTracker, seenApps } from '../src/tracker'
import { Flow, FLOW_DEFAULTS } from '../src/flow'
import { Blocker, appSets, protectedApp, type AppWindow } from '../src/blocker'
{
  const M = 60 * S
  const discord = (visible: boolean, title = 'Voice - Discord') => ({ app: 'discord.exe', appName: 'Discord', title, visible })
  const bg = new BackgroundTracker({ pollMs: 2 * S, idleMs: 30 * M })
  const chosen = [{ app: 'discord.exe', when: 'visible' as const }]
  let out: any[] = []
  // Visible on the second monitor while you code: counts.
  for (let t = 0; t <= 10 * M; t += 2 * S) out.push(...bg.beat(chosen, seenApps([discord(true)]), 'code.exe', t, 0))
  assert.equal(out.length, 0)
  assert.equal(bg.cur.get('discord.exe')!.end, 10 * M)
  assert.equal(bg.cur.get('discord.exe')!.source, 'background')
  // In front: the foreground tracker has it, so the background event ends.
  out.push(...bg.beat(chosen, seenApps([discord(true)]), 'discord.exe', 10 * M + 2 * S, 0))
  assert.equal(out.length, 1)
  assert.equal(out[0].end - out[0].start, 10 * M + 2 * S)
  // Minimized: "visible" stops counting, "running" goes on.
  const run = (from: number, to: number, c: any, vis: boolean, idleFrom = Infinity) => {
    const o: any[] = []
    for (let t = from; t <= to; t += 2 * S) o.push(...bg.beat(c, seenApps([discord(vis)]), 'code.exe', t, t > idleFrom ? t - idleFrom : 0))
    return o
  }
  run(10 * M + 4 * S, 11 * M, chosen, false)
  assert.equal(bg.cur.size, 0)
  const running = [{ app: 'discord.exe', when: 'running' as const }]
  run(11 * M + 2 * S, 12 * M, running, false)
  assert.equal(bg.cur.size, 1)
  // No mouse for a while still counts (a call), up to 30 minutes after the last touch.
  out = run(12 * M + 2 * S, 50 * M, running, false, 12 * M)
  assert.equal(out.length, 1)
  assert.equal(out[0].end, 42 * M, 'ends 30 minutes into the idle stretch')
  // Not chosen, never counted.
  const none = new BackgroundTracker({ pollMs: 2 * S, idleMs: 30 * M })
  none.beat([], seenApps([discord(true)]), 'code.exe', 0, 0)
  assert.equal(none.cur.size, 0)
}

// ---- Opens a day on Windows: the third open of a 2-a-day profile is refused ---------------------------
{
  const cfg = { days: [true, true, true, true, true, true, true], from: 0, to: 0, allowanceMinutes: 120, resetMinute: 0, activeOnly: true, allow: [],
    block: [{ field: 'app', op: 'equals', value: 'steam.exe' }], phone: { opens: 2 } }
  const sets = [{ id: 'o', name: 'Games', enabled: true, position: 0, config: cfg }] as any
  const steam: AppWindow = { handle: 3, pid: 9, app: 'steam.exe', appName: 'Steam', title: 'Steam', visible: true }
  const b = new Blocker()
  const t0 = new Date(2026, 11, 6, 20, 0).getTime()
  const at = (m: number) => new Date(t0 + m * 60_000)
  b.opened(sets, steam, at(0))
  b.opened(sets, steam, at(0.5)) // still the same open
  b.opened(sets, null, at(1))
  b.opened(sets, steam, at(5)) // second open
  assert.equal(b.check(sets, [steam], at(5)).close.length, 0)
  b.opened(sets, steam, at(30)) // third: refused
  const act = b.check(sets, [steam], at(30))
  assert.deepEqual(act.close.map((w) => w.app), ['steam.exe'])
  assert.equal(act.blocked[0].rule, '2 opens a day, all used')
  console.log('opens tests passed')
  // Blocked for now: a quick block closes the app with no profile at all, and lets it be once it ends.
  const q = [{ kind: 'app' as const, id: 'steam.exe', name: 'Steam', until: t0 + 3_600_000 }]
  const qb = new Blocker()
  let qa = qb.check([], [steam], at(0), q)
  assert.deepEqual(qa.close.map((w) => w.app), ['steam.exe'])
  assert.equal(qa.blocked[0].setName, 'Blocked for now')
  assert.equal(qa.blocked[0].until, t0 + 3_600_000)
  qa = new Blocker().check([], [steam], at(61), q)
  assert.equal(qa.close.length, 0)
  console.log('quick block tests passed')
}

// ---- Build 24: app blocking ---------------------------------------------------------------------
{
  const M = 60 * S
  const cfg = (o: object) => ({ days: [true, true, true, true, true, true, true], from: 0, to: 0, allowanceMinutes: 0, resetMinute: 0, activeOnly: true, block: [], allow: [], ...o })
  const games = { id: 'g', name: 'Games', enabled: true, position: 0, config: cfg({ allowanceMinutes: 60, block: [{ field: 'app', op: 'equals', value: 'eldenring.exe' }, { field: 'any', op: 'contains', value: 'drama' }] }) }
  const sites = { id: 's', name: 'Sites', enabled: true, position: 1, config: cfg({ block: [{ field: 'domain', op: 'equals', value: 'reddit.com' }] }) }
  const sets = [games, sites] as any
  // Only App rules apply on the computer; a profile with none is ignored.
  assert.deepEqual(appSets(sets).map((s) => s.id), ['g'])
  assert.equal(appSets(sets)[0].config.block.length, 1)
  assert.ok(protectedApp('chrome.exe') && protectedApp('vivaldi.exe') && protectedApp('explorer.exe') && !protectedApp('eldenring.exe'))
  const er: AppWindow = { handle: 1, pid: 42, app: 'eldenring.exe', appName: 'ELDEN RING', title: 'ELDEN RING', visible: true }
  const doc: AppWindow = { handle: 2, pid: 7, app: 'notepad.exe', appName: 'Notepad', title: 'drama.txt - Notepad', visible: true }
  const now = new Date(2026, 11, 6, 20, 0)
  const b = new Blocker({}, { graceMs: 8000, warnS: 300 })
  // 56 minutes played: a warning, nothing closed. The "drama" title rule never closes Notepad.
  for (let i = 0; i < 56 * 30; i++) b.count(sets, [er], 2, now)
  let act = b.check(sets, [er, doc], now)
  assert.equal(act.close.length, 0)
  assert.equal(act.notices.length, 1)
  assert.match(act.notices[0].title, /4 min left/)
  // Hour used: closed politely, told once.
  for (let i = 0; i < 4 * 30; i++) b.count(sets, [er], 2, now)
  act = b.check(sets, [er, doc], now)
  assert.deepEqual(act.close.map((w) => w.app), ['eldenring.exe'])
  assert.equal(act.end.length, 0)
  assert.equal(act.notices.filter((n) => /blocked/.test(n.title)).length, 1)
  // The block window's words: profile, the matched App rule, the hour used, opens again at the reset.
  assert.equal(act.blocked.length, 1)
  assert.equal(act.blocked[0].setName, 'Games')
  assert.match(act.blocked[0].rule, /eldenring\.exe/)
  assert.equal(act.blocked[0].allowanceMinutes, 60)
  assert.ok(act.blocked[0].usedS >= 3600)
  assert.ok((act.blocked[0].until ?? 0) > now.getTime())
  // Still open 8 seconds later: ended.
  act = b.check(sets, [er], new Date(now.getTime() + 9000))
  assert.deepEqual(act.end.map((p) => p.pid), [42])
  // Next day: the allowance is back.
  act = b.check(sets, [er], new Date(2026, 11, 7, 20, 0))
  assert.equal(act.close.length, 0)
  // Allowance 0: closed on sight; a Store app's shared host process is never ended.
  const block = [{ ...games, config: cfg({ block: [{ field: 'app', op: 'equals', value: 'uwp:solitaire' }] }) }] as any
  const sol: AppWindow = { handle: 3, pid: 9, app: 'uwp:solitaire', appName: 'Solitaire', title: 'Solitaire', visible: true, host: true }
  const b2 = new Blocker()
  assert.equal(b2.check(block, [sol], now).close.length, 1)
  assert.equal(b2.check(block, [sol], new Date(now.getTime() + 20_000)).end.length, 0)
}
console.log('background + blocker tests passed')

// ---- The flow timer and the check -------------------------------------------------------------
{
  const M = 60_000
  const cfg = (o: object) => ({ days: [true, true, true, true, true, true, true], from: 0, to: 0, allowanceMinutes: 0, resetMinute: 0, activeOnly: true, block: [], allow: [], ...o })
  const games = [{ id: 'g', name: 'Games', enabled: true, position: 0, config: cfg({ allowanceMinutes: 60, block: [{ field: 'app', op: 'equals', value: 'eldenring.exe' }] }) }] as any
  const er = { app: 'eldenring.exe', appName: 'ELDEN RING', title: 'ELDEN RING' }
  const code = { app: 'code.exe', appName: 'Visual Studio Code', title: 'main.ts' }
  const t0 = new Date(2026, 11, 6, 20, 0).getTime()
  const f = new Flow({ ...FLOW_DEFAULTS })
  // A limit: what's left, coloured by how much is used.
  let r = f.step(er, false, games, {}, new Date(t0))
  assert.ok(r.view && /left$/.test(r.view.text))
  assert.equal(r.view.timer.text, '1:00:00')
  assert.equal(r.view.timer.word, 'left')
  // No limit, Apps with a daily limit: nothing; Every app: the time in it.
  assert.equal(f.step(code, false, games, {}, new Date(t0)).view, null)
  f.prefs = { ...FLOW_DEFAULTS, apps: 'all', check: true, checkMinutes: 30 }
  r = f.step(code, false, games, {}, new Date(t0))
  assert.equal(r.view?.text, '0:00:00')
  // Today's time in the app grows with each look (20 s apart) and the pill says so.
  assert.equal(f.step(code, false, games, {}, new Date(t0 + 20_000)).view?.timer.seconds, 20)
  // Browsers and Gatekeeper never get a timer.
  assert.equal(f.step({ app: 'chrome.exe', appName: 'Chrome', title: '' }, false, games, {}, new Date(t0)).view, null)
  // 30 minutes in VS Code (polled every 20 s) asks once.
  const S20 = 20_000
  for (let t = t0 + S20; t < t0 + 30 * M; t += S20) assert.equal(f.step(code, false, games, {}, new Date(t)).ask, null)
  r = f.step(code, false, games, {}, new Date(t0 + 30 * M))
  assert.equal(r.ask?.app, 'code.exe')
  assert.equal(r.view?.frac, 1)
  const walk = (from: number, to: number) => { let asked = 0; for (let t = from; t <= to; t += S20) if (f.step(code, false, games, {}, new Date(t)).ask) asked++; return asked }
  assert.equal(walk(t0 + 30 * M + S20, t0 + 31 * M), 0)
  // "5 more min" asks again 5 minutes later.
  f.answer('code.exe', 5, t0 + 31 * M)
  assert.equal(walk(t0 + 31 * M + S20, t0 + 36 * M - S20), 0)
  assert.equal(walk(t0 + 36 * M, t0 + 36 * M), 1)
  // "Close it" ends the run: the next 30 minutes start from scratch.
  f.answer('code.exe', null, t0 + 36 * M)
  assert.equal(f.minutesIn(t0 + 36 * M), 0)
  // A short glance at a browser keeps the run going.
  f.step(code, false, games, {}, new Date(t0 + 40 * M))
  f.step({ app: 'chrome.exe', appName: 'Chrome', title: '' }, false, games, {}, new Date(t0 + 40 * M + 10_000))
  f.step(code, false, games, {}, new Date(t0 + 40 * M + 20_000))
  assert.ok(f.minutesIn(t0 + 40 * M + 20_000) > 0)
  // Never show in this app, and hidden for a while.
  f.prefs.hidden = ['code.exe']
  assert.equal(f.step(code, false, games, {}, new Date(t0 + 40 * M + 40_000)).view, null)
  f.prefs.hidden = []
  f.hiddenUntil = t0 + 50 * M
  assert.equal(f.step(code, false, games, {}, new Date(t0 + 40 * M + 60_000)).view, null)
  console.log('flow tests passed')
}
