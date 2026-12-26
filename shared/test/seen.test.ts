import { countsLabel, isSiteKey, seenInside, seenPartOf, seenSlots, seenSummary, type SeenRow } from '../seen'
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
ok(countsLabel({ reels: 1, posts: 0 }) === '1 Reel' && countsLabel({ reels: 2, posts: 1200 }) === '2 Reels · 1,200 posts', 'labels')

// Browsers' rows (Build 53) are filed under their site, with the same parts and communities.
const web = (seen: 'reel' | 'post', url: string, who: string | null): SeenRow => ({ device_id: 'b', app: 'chrome', app_name: 'Chrome', url, yt_channel: who, title: null, seen, at: 70, source: 'web', domain: 'www.reddit.com' })
const both = seenSummary([...rows, web('post', 'app:community', 'r/GTA6'), web('post', 'app:home', 'r/pics')])
ok(both.apps.some((a) => a.app === 'reddit.com' && a.label === 'reddit.com' && a.posts === 2), 'a browser site is its own line, not Chrome')
const wr = seenInside([web('post', 'app:community', 'r/GTA6')], 'reddit.com')!
ok(wr.groups.get('r/gta6')!.posts === 1 && wr.parts.get('community')!.posts === 1, 'a site keeps its parts and communities')
ok(isSiteKey('reddit.com') && isSiteKey('youtube.com') && !isSiteKey('com.reddit.frontpage') && !isSiteKey('org.schabi.newpipe') && !isSiteKey('chrome'), 'sites told from packages')
ok(seenPartOf('https://www.reddit.com/r/gta6/') === 'community' && seenPartOf('https://www.reddit.com/') === 'home' && seenPartOf('https://www.reddit.com/r/x/comments/ab/t/') === 'post', 'reddit parts')
ok(seenPartOf('https://www.youtube.com/shorts/abc') === 'shorts' && seenPartOf('https://x.com/home') === 'home' && seenPartOf('https://x.com/someone') === 'profile' && seenPartOf('https://www.instagram.com/reels/abc/') === 'reels', 'other parts')
