// Build 38: a renamed exe is still the app it was (identity.ts), and still blocked.
import assert from 'node:assert/strict'
import { Identities, broadFolder, generic, originalName, versionKey, versionStrings, type ExeFile, type VersionInfo } from '../src/identity'
import { Blocker, protectedWindow, trusted, type AppWindow } from '../src/blocker'

const file = (path: string, print: string | null, ver: VersionInfo | null = null): ExeFile => ({ path, size: 1000, ver, fingerprint: () => print })

const photoshop: VersionInfo = { originalFilename: 'Photoshop.exe', internalName: 'Photoshop', fileDescription: 'Adobe Photoshop 2026', productName: 'Adobe Photoshop', companyName: 'Adobe Inc.' }
const unity: VersionInfo = { fileDescription: 'Unity', productName: 'Unity', companyName: 'Unity Technologies ApS', originalFilename: 'UnityPlayer', internalName: 'UnityPlayer' }

// Generic values never count as an identity.
assert.ok(generic('UnityPlayer') && generic('Electron') && generic('') && generic('Java(TM) Platform SE binary') && generic('UE4Game-Win64-Shipping'))
assert.ok(!generic('Adobe Photoshop 2026'))
assert.equal(originalName(photoshop), 'photoshop.exe')
assert.equal(originalName(unity), null)
assert.equal(originalName({ originalFilename: 'electron.exe' }), null)
assert.equal(versionKey(unity), null)
assert.ok(versionKey(photoshop))
assert.ok(broadFolder('c:\\users\\sam\\downloads') && broadFolder('d:\\steamlibrary\\steamapps\\common') && broadFolder('c:\\program files') && broadFolder('e:'))
assert.ok(broadFolder('c:\\windows\\system32') && broadFolder('c:\\users\\sam'))
assert.ok(!broadFolder('d:\\steamlibrary\\steamapps\\common\\sky quest') && !broadFolder('c:\\program files\\adobe\\adobe photoshop 2026'))

const ps = 'C:\\Program Files\\Adobe\\Adobe Photoshop 2026\\'
{
  const ids = new Identities()
  // Seen under its own name first: nothing changes for it.
  assert.deepEqual(ids.resolve(file(ps + 'Photoshop.exe', 'P1', photoshop)), { app: 'photoshop.exe', aka: [] })
  assert.ok(ids.dirty)
  // Renamed in place, or copied to the desktop: still Photoshop (by its fingerprint).
  assert.deepEqual(ids.resolve(file(ps + 'notes.exe', 'P1', photoshop)), { app: 'photoshop.exe', aka: ['notes.exe'] })
  assert.equal(ids.resolve(file('C:\\Users\\sam\\Desktop\\homework.exe', 'P1', photoshop)).app, 'photoshop.exe')
  // A newer build (new fingerprint) renamed before it ever ran: still Photoshop, by its built-in identity.
  assert.equal(ids.resolve(file('D:\\x\\calc2.exe', 'P2', photoshop)).app, 'photoshop.exe')
  // Saved and loaded again (identities.json).
  const again = new Identities(JSON.parse(JSON.stringify(ids.table)))
  assert.equal(again.resolve(file('D:\\y\\a.exe', 'P1', null)).app, 'photoshop.exe')
}
{
  // Never seen, but renamed: keeps its new name for usage, and answers to its original one.
  const ids = new Identities()
  assert.deepEqual(ids.resolve(file('D:\\x\\notes.exe', 'P9', photoshop)), { app: 'notes.exe', aka: ['photoshop.exe'] })
}

// Games with generic version info ("Unity").
const game = 'D:\\SteamLibrary\\steamapps\\common\\Sky Quest\\'
const other = 'D:\\SteamLibrary\\steamapps\\common\\Moon Farm\\'
{
  const ids = new Identities()
  assert.equal(ids.resolve(file(game + 'SkyQuest.exe', 'G1', unity)).app, 'skyquest.exe')
  assert.equal(ids.resolve(file(other + 'MoonFarm.exe', 'M1', unity)).app, 'moonfarm.exe', 'two Unity games stay two apps')
  // Renamed in its folder, or moved anywhere: same fingerprint.
  assert.equal(ids.resolve(file(game + 'homework.exe', 'G1', unity)).app, 'skyquest.exe')
  assert.equal(ids.resolve(file('C:\\Users\\sam\\Downloads\\x.exe', 'G1', unity)).app, 'skyquest.exe')
  // Changed (new fingerprint) but still in the game's folder: answers to the game's name too.
  assert.deepEqual(ids.resolve(file(game + 'study.exe', 'G2', unity)), { app: 'study.exe', aka: ['skyquest.exe'] })
  // A different Unity game elsewhere is never taken for it.
  assert.deepEqual(ids.resolve(file('D:\\Games\\Pond\\Pond.exe', 'X1', unity)), { app: 'pond.exe', aka: [] })
  // Broad folders don't count: two unrelated exes in Downloads stay unrelated.
  ids.resolve(file('C:\\Users\\sam\\Downloads\\a.exe', 'D1', null))
  assert.deepEqual(ids.resolve(file('C:\\Users\\sam\\Downloads\\b.exe', 'D2', null)), { app: 'b.exe', aka: [] })
  // An unreadable file falls back to its name.
  assert.equal(ids.resolve(file('C:\\Tools\\Thing\\t.exe', null, null)).app, 't.exe')
}

// Version resource parsing (the strings Task Manager shows).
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
const block = Buffer.concat([Buffer.alloc(40), str('CompanyName', 'Adobe Inc.'), str('FileDescription', 'Adobe Photoshop 2026'), str('OriginalFilename', 'Photoshop.exe')])
assert.deepEqual(versionStrings(block), { originalFilename: 'Photoshop.exe', internalName: undefined, fileDescription: 'Adobe Photoshop 2026', productName: undefined, companyName: 'Adobe Inc.' })
assert.equal(versionStrings(Buffer.alloc(64)), null)

// Blocking: an existing block on photoshop.exe catches the renamed copy, profile and quick block alike.
{
  const cfg = { days: [true, true, true, true, true, true, true], from: 0, to: 0, allowanceMinutes: 0, resetMinute: 0, activeOnly: true, allow: [],
    block: [{ field: 'app', op: 'equals', value: 'photoshop.exe' }] }
  const sets = [{ id: 'p', name: 'Focus', enabled: true, position: 0, config: cfg }] as any
  const now = new Date(2026, 11, 30, 12, 0)
  const renamed: AppWindow = { handle: 1, pid: 5, app: 'notes.exe', appName: 'Adobe Photoshop 2026', title: 'Untitled', visible: true, aka: ['photoshop.exe'], path: 'D:\\x\\notes.exe' }
  assert.deepEqual(new Blocker().check(sets, [renamed], now).close.map((w) => w.pid), [5])
  const plain: AppWindow = { ...renamed, aka: undefined, appName: 'Notes' }
  assert.equal(new Blocker().check(sets, [plain], now).close.length, 0, 'an unrelated notes.exe is left alone')
  const q = [{ kind: 'app' as const, id: 'photoshop.exe', name: 'Photoshop', until: now.getTime() + 60_000 }]
  assert.equal(new Blocker().check([], [renamed], now, q).close.length, 1)

  // Renamed after something Gatekeeper never closes: not protected any more.
  trusted.windowsDir = 'c:\\windows\\'
  trusted.selfDir = 'c:\\users\\sam\\appdata\\local\\programs\\gatekeeper-desktop\\'
  const fake = (app: string, path: string, aka?: string[]) => ({ app, path, aka })
  assert.ok(protectedWindow(fake('explorer.exe', 'C:\\Windows\\explorer.exe')))
  assert.ok(!protectedWindow(fake('explorer.exe', 'D:\\Games\\Sky Quest\\explorer.exe')))
  assert.ok(!protectedWindow(fake('taskmgr.exe', 'D:\\x\\taskmgr.exe', ['photoshop.exe'])))
  assert.ok(protectedWindow(fake('gatekeeper.exe', 'C:\\Users\\sam\\AppData\\Local\\Programs\\gatekeeper-desktop\\Gatekeeper.exe')))
  assert.ok(!protectedWindow(fake('gatekeeper.exe', 'D:\\x\\gatekeeper.exe')))
  assert.ok(protectedWindow(fake('chrome.exe', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe')))
  assert.ok(!protectedWindow(fake('chrome.exe', 'D:\\x\\chrome.exe', ['photoshop.exe'])))
  const asExplorer: AppWindow = { ...renamed, app: 'explorer.exe', path: 'D:\\x\\explorer.exe' }
  assert.equal(new Blocker().check(sets, [asExplorer], now).close.length, 1)
}

console.log('identity tests passed')
