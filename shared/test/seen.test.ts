import { countsLabel, seenInside, seenSlots, seenSummary, type SeenRow } from '../seen'
const ok = (c: boolean, m: string) => { if (!c) { console.error('FAIL', m); process.exit(1) } else console.log('ok', m) }
const r = (app: string, seen: 'reel' | 'post', url: string, who: string | null, at = 0): SeenRow => ({ device_id: 'p', app, app_name: app === 'com.reddit.frontpage' ? 'Reddit' : 'Instagram', url, yt_channel: who, title: null, seen, at })
const rows = [r('com.instagram.android', 'reel', 'app:reels', '@a', 10), r('com.instagram.android', 'reel', 'app:reels', '@a', 20), r('com.instagram.android', 'post', 'app:home', '@b', 30),
  r('com.reddit.frontpage', 'post', 'app:home', 'r/GTA6', 40), r('com.reddit.frontpage', 'post', 'app:community', 'r/gta6', 50), r('com.reddit.frontpage', 'post', 'app:home', null, 60)]
const s = seenSummary(rows)
ok(s.reels === 2 && s.posts === 4, 'totals by kind')
ok(s.apps[0].label === 'Instagram' && s.apps[1].posts === 3, 'apps, most first, ties by name')
const rd = seenInside(rows, 'com.reddit.frontpage')!
ok(rd.parts.get('home')!.posts === 2 && rd.parts.get('community')!.posts === 1, 'by part')
ok(rd.groups.get('r/gta6')!.posts === 2 && rd.groups.size === 1, 'by community, case folded, unnamed left out')
ok(seenInside(rows, 'com.twitter.android') === null, 'nothing counted: null')
const sl = seenSlots(rows, 0, 0, 2, [0, 35])
ok(sl[0].reels === 2 && sl[0].posts === 1 && sl[1].posts === 3, 'slots by edges')
ok(countsLabel({ reels: 1, posts: 0 }) === '1 reel' && countsLabel({ reels: 2, posts: 1200 }) === '2 reels · 1,200 posts', 'labels')
