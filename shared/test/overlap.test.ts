// Run: npx esbuild shared/test/overlap.test.ts --bundle --platform=node --outfile=/tmp/t.cjs && node /tmp/t.cjs
import assert from 'node:assert/strict'
import { siteBreakdown } from '../breakdown'
import { indexCategories, learnTitleSites, siteOfTitle, withTitleSite } from '../stats'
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

// 6–7. A phone's browser: a page whose site was read is that site's line, the same as on a computer
//    (youtube.com is youtube.com, whichever browser showed it); the minute a page covers is rated
//    by that page (youtube.com = Brain Rot); only the unread part stays the browser's line. Nothing
//    is lost or counted twice: the lines add up to the browser's whole time.
{
  const ff = 'org.mozilla.firefox'
  const a = activityOf([
    ev({ device_id: 'phone', source: 'app', app: ff, app_name: 'Firefox', s: 0, e: 40 }),
    ev({ device_id: 'phone', source: 'web', app: ff, app_name: 'Firefox', domain: 'example.com', title: 'Example', s: 0, e: 10 }),
    ev({ device_id: 'phone', source: 'web', app: ff, app_name: 'Firefox', domain: 'youtube.com', title: 'A video - YouTube', s: 10, e: 35 }),
  ], idx, devices)
  assert.equal(mins(a.stats.totalS), 40)
  const line = (k: string) => mins(a.stats.items.find((i) => i.key === k)?.seconds ?? 0)
  assert.equal(line('web:youtube.com'), 25, 'the site is its own line')
  assert.equal(line('web:example.com'), 10)
  const fx = a.stats.items.find((i) => i.label === 'Firefox')!
  assert.equal(mins(fx.seconds), 5, 'the browser keeps only what no page was read for')
  assert.equal(a.stats.items.reduce((x, i) => x + i.seconds, 0), a.stats.totalS, 'adds up')
  assert.equal(mins(a.stats.lowS), 25, 'the video is Brain Rot, whatever app showed it')
  const yt = a.stats.items.find((i) => i.key === 'web:youtube.com')!
  assert.equal(yt.domain, 'youtube.com')
  assert.equal(mins(yt.pages!.reduce((x, p) => x + p.seconds, 0)), 25, "the site's pages are inside it")
  const b = siteBreakdown('browser', fx.pages!)
  assert.deepEqual(Object.fromEntries(b.groups.map((n) => [n.label, mins(n.seconds)])), { 'Page not read': 5 })
}

// 6b. What the phone app really sends (Builds 36–37): its browser's time cut into pieces, each an
//     "app" row naming the page's site; a piece with no site is the browser's own. Sites are lines.
{
  const ff = 'org.mozilla.firefox'
  const a = activityOf([
    ev({ device_id: 'phone', source: 'app', app: ff, app_name: 'Firefox', domain: 'youtube.com', url: 'https://youtube.com/watch?v=1', title: 'A video', s: 0, e: 30 }),
    ev({ device_id: 'phone', source: 'app', app: ff, app_name: 'Firefox', domain: 'x.com', url: 'https://x.com/home', title: 'Home', s: 30, e: 39 }),
    ev({ device_id: 'phone', source: 'app', app: ff, app_name: 'Firefox', s: 39, e: 42 }),
  ], idx, devices)
  const line = (k: string) => mins(a.stats.items.find((i) => i.key === k)?.seconds ?? 0)
  assert.equal(line('web:youtube.com'), 30, 'a phone page is its site\'s line')
  assert.equal(line('web:x.com'), 9)
  assert.equal(line('app:firefox'), 3, 'only the unread piece is Firefox')
  assert.equal(mins(a.stats.totalS), 42, 'adds up, nothing twice')
  assert.equal(mins(a.stats.lowS), 30)
}

// 6c. A PC browser without the extension: a window whose title names its site is that site's line
//     (read when the Dashboard loads); where the extension reported the site, its report wins.
{
  const w = (title: string, s: number, e: number) => withTitleSite(ev({ app: 'librewolf.exe', app_name: 'LibreWolf', title, s, e }))
  const a = activityOf([
    w('A video - YouTube \u2014 LibreWolf', 0, 20),
    w('Home / X \u2014 LibreWolf', 20, 26),
    w('example.org/page \u2014 LibreWolf', 26, 30),
    w('Some article \u2014 LibreWolf', 30, 34),
  ], idx, devices)
  const line = (k: string) => mins(a.stats.items.find((i) => i.key === k)?.seconds ?? 0)
  assert.equal(line('web:youtube.com'), 20)
  assert.equal(line('web:x.com'), 6)
  assert.equal(line('web:example.org'), 4)
  assert.equal(line('app:librewolf'), 4, 'a title naming no site stays the browser\'s')
  assert.equal(mins(a.stats.lowS), 20, 'rated by the site')
  assert.equal(mins(a.stats.totalS), 34)
  assert.equal(siteOfTitle('Inbox (3) - someone@example.com - Gmail - Google Chrome'), 'mail.google.com')
  assert.equal(siteOfTitle('(2) Watch this - YouTube - Personal - Microsoft\u200b Edge'), 'youtube.com')
  assert.equal(siteOfTitle('Part 1 - X \u2014 Mozilla Firefox'), null, 'an "X" that is not after a slash is not x.com')
  assert.equal(siteOfTitle('New Tab \u2014 LibreWolf'), null)
  // The extension in the same browser on the same computer wins over the title.
  const b = activityOf([
    w('A video - YouTube \u2014 LibreWolf', 0, 20),
    ev({ device_id: 'oldvivaldi', source: 'web', app: 'firefox', domain: 'm.example.net', title: 'x', s: 0, e: 20 }),
  ], idx, devices)
  assert.equal(mins(b.stats.items.find((i) => i.key === 'web:m.example.net')?.seconds ?? 0), 20)
  assert.equal(mins(b.stats.totalS), 20)
}

// 6d. A site the Dashboard doesn't know by name: a title ending that comes back on different pages is
//     that site's line ("…Episode 13 | Aniwatch"), its front page too ("Aniwatch | Watch anime…").
{
  const raw = [
    ev({ app: 'vivaldi.exe', app_name: 'Vivaldi', title: 'Show Episode 13 English Subbed | Aniwatch - Vivaldi', s: 0, e: 20 }),
    ev({ app: 'vivaldi.exe', app_name: 'Vivaldi', title: 'Show Episode 11 English Subbed | Aniwatch - Vivaldi', s: 20, e: 30 }),
    ev({ app: 'vivaldi.exe', app_name: 'Vivaldi', title: 'Aniwatch | Watch Anime Online Free HD Streaming - Vivaldi', s: 30, e: 32 }),
    ev({ app: 'vivaldi.exe', app_name: 'Vivaldi', title: 'Some one-off page - Vivaldi', s: 32, e: 36 }),
    ev({ app: 'vivaldi.exe', app_name: 'Vivaldi', title: 'Inbox - Mail - Vivaldi', s: 36, e: 40 }),
  ]
  const names = learnTitleSites(raw)
  assert.deepEqual([...names.values()], ['Aniwatch'], 'a name seen on one page only is not learned')
  const a = activityOf(raw.map((r) => withTitleSite(r, names)), idx, devices)
  const line = (k: string) => mins(a.stats.items.find((i) => i.key === k)?.seconds ?? 0)
  assert.equal(line('web:Aniwatch'), 32, 'episodes and the front page are one line')
  assert.equal(line('app:vivaldi'), 8, 'the rest stays the browser\'s')
  assert.equal(mins(a.stats.totalS), 40)
}

console.log('overlap: all passed')
