// Breakdown inside YouTube, Reddit and Twitter, on rows shaped like real ones (titles and addresses as recorded).
import { appSiteOf, siteBreakdown, socialSite, type PageTime } from '../breakdown'

let fails = 0
const eq = (name: string, a: unknown, b: unknown) => {
  const ok = JSON.stringify(a) === JSON.stringify(b)
  if (!ok) { fails++; console.log(`FAIL ${name}\n  got  ${JSON.stringify(a)}\n  want ${JSON.stringify(b)}`) }
}
const row = (title: string, url: string, seconds: number, ch = ''): PageTime => ({ title, url, ch, seconds })

eq('site youtube', socialSite('youtube.com'), 'youtube')
eq('site www', socialSite('www.reddit.com'), 'reddit')
eq('site x', socialSite('x.com'), 'twitter')
eq('site other', socialSite('example.com'), null)

// YouTube
{
  const b = siteBreakdown('youtube', [
    row('(1) YouTube', 'https://www.youtube.com/', 1999),
    row('YouTube', 'https://www.youtube.com/', 1251, 'kaye.creatives\n@Kaye.creates'),
    row('Directors React to Bad & Great CGi #2 (ft. Brad Bird) - YouTube', 'https://www.youtube.com/watch?v=P8yL0zkQ18E', 1489),
    row('(1) Narayana Packers & Movers | With ChatGPT - YouTube', 'https://www.youtube.com/watch?v=DIq2sI6l5e0', 237, 'ChatGPT India\n@ChatGPTInd'),
    row('Another one - YouTube', 'https://www.youtube.com/watch?v=abcdefghijk&t=5s', 100, 'ChatGPT India'),
    row('The Best Voices In Games - YouTube', 'https://www.youtube.com/shorts/4uUKMZCtFSQ', 179),
    row('gta 6 - YouTube', 'https://www.youtube.com/results?search_query=gta+6', 30),
    row('Subscriptions - YouTube', 'https://www.youtube.com/feed/subscriptions', 20),
    row('ChatGPT India - YouTube', 'https://www.youtube.com/@ChatGPTInd/videos', 15),
  ], (id) => (id === 'P8yL0zkQ18E' ? { name: 'Corridor Crew', handle: '@CorridorCrew' } : undefined))
  eq('yt pages', b.pages.map((n) => [n.label, n.seconds]), [['Home', 3250], ['Search', 30], ['Subscriptions', 20]])
  eq('yt search query', b.pages[1].children.map((c) => c.label), ['gta 6'])
  eq('yt groups', b.groups.map((n) => [n.label, n.sub, n.seconds]), [['Corridor Crew', '@CorridorCrew', 1489], ['ChatGPT India', '@ChatGPTInd', 352]])
  eq('yt videos merged by name and handle', b.groups[1].children.map((c) => c.label), ['Narayana Packers & Movers | With ChatGPT', 'Another one', 'Channel page'])
  eq('yt unknown', [b.unknown?.seconds, b.unknown?.children[0].label, b.unknown?.children[0].sub], [179, 'The Best Voices In Games', 'Short'])
  eq('yt total', b.total, 3250 + 30 + 20 + 1489 + 352 + 179)
}

// A video's first second can carry the previous video's title (YouTube changes the address first),
// or just "YouTube" while it loads: the video is named by the title it showed longest.
{
  const hb = 'Some Channel\n@somechannel'
  const b = siteBreakdown('youtube', [
    row('YouTube', 'https://www.youtube.com/watch?v=vidAAAAAAA1', 1),
    row('First video - YouTube', 'https://www.youtube.com/watch?v=vidAAAAAAA1', 319, hb),
    row('First video - YouTube', 'https://www.youtube.com/watch?v=vidBBBBBBB2', 1, hb),
    row('Second video - YouTube', 'https://www.youtube.com/watch?v=vidBBBBBBB2', 5757, hb),
    row('Second video - YouTube', 'https://www.youtube.com/watch?v=vidCCCCCCC3', 1, hb),
    row('Third video - YouTube', 'https://www.youtube.com/watch?v=vidCCCCCCC3', 133, hb),
  ])
  eq('yt stale titles', b.groups[0].children.map((c) => [c.label, c.seconds]), [['Second video', 5758], ['First video', 319], ['Third video', 134]])
  const only = siteBreakdown('youtube', [row('YouTube', 'https://www.youtube.com/watch?v=abcdefghijk', 5, hb)])
  eq('yt loading title', only.groups[0].children[0].label, 'A video')
}

// Reddit
{
  const b = siteBreakdown('reddit', [
    row('Reddit - The heart of the internet', 'https://www.reddit.com/', 4389),
    row('Lads that you’re in awe at the size of.', 'https://www.reddit.com/r/AbsoluteUnits/top/?t=m', 1927),
    row('JKreacts', 'https://www.reddit.com/r/JKreacts/', 1501),
    row('The downfall of director Shankar started here 💀 : r/KollyGossips', 'https://www.reddit.com/', 837),
    row('Anitha Sampath- Bang On Points : r/JKreacts', 'https://www.reddit.com/r/JKreacts/comments/1yau008/anitha_sampath_bang_on_points/', 198),
    row('Nick is the only streamer who is playing the game like we used to play', 'https://www.reddit.com/r/Indiangamers/comments/1yar1ji/nick_is_the_only', 131),
    row('r/popular', 'https://www.reddit.com/r/popular/', 186),
    row('Reddit - https://preview.redd.it/x', 'https://www.reddit.com/media?url=x', 49),
    row('spez', 'https://www.reddit.com/user/spez/', 10),
  ])
  eq('rd pages', b.pages.map((n) => [n.label, n.seconds]), [['Home', 4389], ['Popular', 186], ['Pictures and videos opened full size', 49]])
  eq('rd groups', b.groups.map((n) => [n.label, n.seconds]), [['r/AbsoluteUnits', 1927], ['r/JKreacts', 1699], ['r/KollyGossips', 837], ['r/Indiangamers', 131], ['u/spez', 10]])
  eq('rd post in community', b.groups[1].children.map((c) => c.label), ['Community page', 'Anitha Sampath- Bang On Points'])
  eq('rd post over feed', b.groups[2].children.map((c) => c.label), ['The downfall of director Shankar started here 💀'])
}

// Twitter
{
  const b = siteBreakdown('twitter', [
    row('Home / X', 'https://x.com/home', 2032),
    row('(4) Home / X', 'https://x.com/home', 83),
    row('Home / X', 'https://x.com/PeakAnim3/status/2129130655254721008', 47),
    row('SLO on X: "NEW OFFICIAL ATTACK ON TITAN 3 OPENING ANIMATION https://t.co/abc" / X', 'https://x.com/SLOplays/status/2128919993509404785', 220),
    row('(4) Foyege on X: "PART IV — SECOND HALF #Malfoy https://t.co/x" / X', 'https://x.com/Foyege24/status/2128381868823511166', 42),
    row('(4) Foyege (@Foyege24) / X', 'https://x.com/Foyege24', 22),
    row('Notifications / X', 'https://x.com/notifications', 12),
    row('Simran Tech on X: "https://t.co/Rrud3XhR2s" / X', 'https://x.com/devfrom_hyd/status/2129093725783810203', 8),
  ])
  eq('tw pages', b.pages.map((n) => [n.label, n.seconds]), [['Home', 2162], ['Notifications', 12]])
  eq('tw groups', b.groups.map((n) => [n.label, n.sub, n.seconds]), [['SLO', '@SLOplays', 220], ['Foyege', '@Foyege24', 64], ['Simran Tech', '@devfrom_hyd', 8]])
  eq('tw post text', b.groups[0].children[0].label, 'NEW OFFICIAL ATTACK ON TITAN 3 OPENING ANIMATION')
  eq('tw profile + post', b.groups[1].children.map((c) => c.label), ['PART IV — SECOND HALF #Malfoy', 'Profile'])
  eq('tw media-only post', b.groups[2].children[0].label, 'A post with a picture or video')
}

// Inside the Instagram app (Build 36): parts, then accounts with their reels.
{
  eq('app site', appSiteOf('com.instagram.android'), 'instagram')
  const b = siteBreakdown('instagram', [
    row('Pasta in 10 minutes', 'app:reels', 20, 'chef.anna'),
    row('Snow day', 'app:reels', 15, 'cats.daily'),
    row('Second pasta', 'app:reels', 30, 'chef.anna'),
    row('', 'app:messages', 60),
    row('', 'app:home', 10, 'friend.one'),
  ])
  eq('ig parts', b.pages.map((n) => [n.label, n.seconds, n.sub ?? '']), [['Reels', 65, '3 reels'], ['Messages', 60, ''], ['Home', 10, '']])
  eq('ig reels by account', b.pages[0].children.map((n) => [n.label, n.seconds]), [['chef.anna', 50], ['cats.daily', 15]])
  eq('ig accounts', b.groups.map((n) => [n.label, n.seconds, n.children.length]), [['chef.anna', 50, 2], ['cats.daily', 15, 1], ['friend.one', 10, 1]])
  const y = siteBreakdown('youtube', [row('Folds three times', 'app:shorts', 12, '@mkbhd'), row('How rockets land', 'app:video', 300, 'Real Engineering')])
  eq('yt app channels', y.groups.map((n) => [n.label, n.sub ?? '']), [['Real Engineering', ''], ['@mkbhd', '']])
}

console.log(fails ? `${fails} failed` : 'breakdown: all passed')
if (fails) process.exit(1)
