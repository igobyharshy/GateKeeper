// Run: npx esbuild shared/test/overlap.test.ts --bundle --platform=node --outfile=/tmp/t.cjs && node /tmp/t.cjs
import assert from 'node:assert/strict'
import { indexCategories } from '../stats'
import { activityOf, type Ev } from '../overlap'
import type { Category, Device } from '../model'

const cats: Category[] = [
  { id: 'rot', parent_id: null, name: 'Brain Rot', rating: 0, rules: [{ field: 'domain', op: 'equals', value: 'youtube.com' }, { field: 'app', op: 'equals', value: 'YouTube' }], position: 0 },
  { id: 'work', parent_id: null, name: 'Productive', rating: 9, rules: [{ field: 'app', op: 'equals', value: 'code.exe' }, { field: 'app', op: 'equals', value: 'Teams' }], position: 1 },
]
const idx = indexCategories(cats, 5)
const dev = (id: string, kind: Device['kind'], parent: string | null = null, browser: string | null = null): Device => ({ id, kind, name: id, parent_id: parent, browser })
const devices = new Map<string, Device>([
  ['pc', dev('pc', 'windows')],
  ['phone', dev('phone', 'android')],
  ['oldvivaldi', dev('oldvivaldi', 'chrome', 'pc', 'vivaldi.exe')],
  ['newvivaldi', dev('newvivaldi', 'chrome')], // reinstalled, not linked yet
])
const M = 60_000
const ev = (o: Partial<Ev> & { s: number; e: number }): Ev => ({ device_id: 'pc', source: 'window', app: 'code.exe', app_name: null, title: null, domain: null, url: null, ...o, s: o.s * M, e: o.e * M })
const mins = (s: number) => Math.round(s / 60)

// 1. Tonight's bug: an unlinked browser's sites on top of the PC's browser window.
{
  const a = activityOf([
    ev({ app: 'vivaldi.exe', s: 0, e: 60 }),
    ev({ device_id: 'newvivaldi', source: 'web', app: 'chrome', domain: 'github.com', s: 0, e: 50 }),
    ev({ app: 'claude.exe', s: 60, e: 120 }),
  ], idx, devices)
  assert.equal(mins(a.stats.totalS), 120, 'two hours, not two hours fifty')
  assert.equal(a.machine.get('newvivaldi'), 'pc', 'the new browser is inferred onto the PC')
  assert.equal(mins(a.stats.byMachine.get('pc')!), 120)
  assert.equal(mins(a.stats.items.find((i) => i.domain === 'github.com')!.seconds), 50)
  assert.equal(mins(a.stats.items.find((i) => i.app === 'vivaldi.exe')!.seconds), 10, 'only the minutes the sites don’t cover')
  assert.equal(a.stats.sameTimeS, 0)
}

// 2. Another app in front: the browser tab stops counting meanwhile.
{
  const a = activityOf([
    ev({ device_id: 'oldvivaldi', source: 'web', app: 'chrome', domain: 'github.com', s: 0, e: 50 }),
    ev({ app: 'vivaldi.exe', s: 0, e: 30 }),
    ev({ app: 'code.exe', s: 30, e: 40 }),
    ev({ app: 'vivaldi.exe', s: 40, e: 50 }),
  ], idx, devices)
  assert.equal(mins(a.stats.totalS), 50)
  assert.equal(mins(a.stats.items.find((i) => i.domain === 'github.com')!.seconds), 40)
  assert.equal(mins(a.stats.items.find((i) => i.app === 'code.exe')!.seconds), 10)
}

// 3. Phone and computer at once: counted once, and the overlap goes to the worse thing.
{
  const a = activityOf([
    ev({ app: 'code.exe', s: 0, e: 60 }),
    ev({ device_id: 'phone', source: 'app', app: 'com.google.android.youtube', app_name: 'YouTube', s: 10, e: 30 }),
    ev({ device_id: 'phone', source: 'app', app: 'com.microsoft.teams', app_name: 'Teams', s: 40, e: 70 }),
  ], idx, devices)
  assert.equal(mins(a.stats.totalS), 70, 'an hour and ten minutes of your life, not one fifty')
  assert.equal(mins(a.stats.lowS), 20, 'YouTube on the phone wins its 20 minutes over coding')
  assert.equal(mins(a.stats.goodS), 50)
  assert.equal(mins(a.stats.sameTimeS!), 40)
  // Each app still shows all of its own time.
  assert.equal(mins(a.stats.items.find((i) => i.label === 'code')?.seconds ?? a.stats.items.find((i) => i.app === 'code.exe')!.seconds), 60)
  assert.equal(mins(a.stats.byMachine.get('phone')!), 50)
}

// 4. Apps counted in the background (Build 24): their own lane, the computer's day stays as long as it was.
{
  const a = activityOf([
    ev({ app: 'code.exe', s: 0, e: 60 }),
    ev({ source: 'background', app: 'discord.exe', app_name: 'Discord', s: 0, e: 60 }),
    ev({ source: 'background', app: 'mpv.exe', app_name: 'YouTube', s: 0, e: 30 }),
  ], idx, devices)
  assert.equal(mins(a.stats.totalS), 60)
  assert.equal(mins(a.stats.byMachine.get('pc')!), 60, 'background apps run alongside, not after')
  assert.equal(mins(a.stats.items.find((i) => i.app === 'discord.exe')!.seconds), 60, 'Discord gets its full hour')
  assert.equal(mins(a.stats.items.find((i) => i.app === 'code.exe')!.seconds), 60)
  assert.equal(mins(a.stats.lowS), 30, 'the video wins the half hour it played')
  assert.equal(mins(a.stats.goodS), 0, 'then Discord (neutral) is lower than coding')
  assert.equal(a.stats.sameTimeS, 0)
}

// 6. Sites in a phone browser (Build 29): YouTube watched in Firefox counts as youtube.com, the
//    browser keeps only the minutes no page covered, and the phone's day stays as long as it was.
{
  const ff = 'org.mozilla.firefox'
  const a = activityOf([
    ev({ device_id: 'phone', source: 'app', app: ff, app_name: 'Firefox', s: 0, e: 30 }),
    ev({ device_id: 'phone', source: 'web', app: ff, app_name: 'Firefox', domain: 'youtube.com', s: 0, e: 25 }),
  ], idx, devices)
  assert.equal(mins(a.stats.totalS), 30)
  assert.equal(mins(a.stats.items.find((i) => i.domain === 'youtube.com')!.seconds), 25)
  assert.equal(mins(a.stats.items.find((i) => i.app === ff && !i.domain)!.seconds), 5)
  assert.equal(mins(a.stats.lowS), 25, 'the video is Brain Rot, whatever app showed it')
  assert.equal(mins(a.stats.byMachine.get('phone')!), 30)
}

// 7. On a phone, an ordinary site (not social, not sorted) is part of its browser's line, by title.
{
  const ff = 'org.mozilla.firefox'
  const a = activityOf([
    ev({ device_id: 'phone', source: 'app', app: ff, app_name: 'Firefox', s: 0, e: 30 }),
    ev({ device_id: 'phone', source: 'web', app: ff, app_name: 'Firefox', domain: 'example.com', title: 'Example', s: 0, e: 20 }),
    ev({ device_id: 'phone', source: 'web', app: ff, app_name: 'Firefox', domain: 'youtube.com', title: 'A video - YouTube', s: 20, e: 25 }),
  ], idx, devices)
  const fx = a.stats.items.find((i) => i.label === 'Firefox')!
  assert.equal(mins(fx.seconds), 25, 'browser line = its own time + ordinary sites')
  assert.ok(fx.titles.has('Example · example.com'))
  assert.equal(mins(a.stats.items.find((i) => i.domain === 'youtube.com')!.seconds), 5)
  assert.equal(a.stats.items.find((i) => i.domain === 'example.com'), undefined)
}

console.log('overlap: all passed')
