// Run: npx esbuild shared/test/anchors.test.ts --bundle --platform=node --outfile=/tmp/an.cjs && node /tmp/an.cjs
import assert from 'node:assert/strict'
import { DEFAULT_BLOCK_CONFIG, type BlockSet } from '../model'
import {
  BREATHE_ID, EPISODE_MS, HELP_MS, LIMITS, STAY_KINDS, anchorLine, anchorTitle, blockedBy, busiestHours, chose, defaultPlan, helpedStats,
  isSetUp, linkInfo, normalizePlan, pickOrder, summarize, timeOfDay, timesLine, usable, weekStart, type Anchor, type AnchorPlan, type JournalEntry,
} from '../anchors'

const at = (h: number, m = 0, day = 7) => new Date(2026, 11, day, h, m) // 7 Dec 2026, local time
const plan = (anchors: Anchor[], p: Partial<AnchorPlan> = {}): AnchorPlan => ({ ...defaultPlan(), anchors, ...p })
const note = (id: string, x: Partial<Anchor> = {}): Anchor => ({ id, kind: 'note', on: true, text: `note ${id}`, ...x })
const entry = (id: string, when: Date, x: Partial<JournalEntry> = {}): JournalEntry => ({ id, at: when.getTime(), what: 'Instagram', ...x })
const ids = (l: Anchor[]) => l.map((a) => a.id)

// Not set up until something is on (the owner's choice: the block screen stays as it is).
assert.equal(isSetUp(defaultPlan()), false, 'default: nothing on')
assert.equal(isSetUp(plan([{ id: BREATHE_ID, kind: 'breathe', on: true }])), true, 'breathe on')
assert.equal(isSetUp(plan([], { ask: true })), true, 'only the feeling question')
assert.equal(isSetUp(plan([note('a', { text: '   ' })])), false, 'an empty note is not set up')

// Normalising: sizes clamped, unknown kinds dropped, Breathe always present, unknown feelings dropped.
const n = normalizePlan({
  anchors: [
    { id: 'x', kind: 'note', on: true, text: 'y'.repeat(900), feelings: ['bored', 'made-up'], times: ['night', 'nope'] },
    { id: 'x', kind: 'note', text: 'duplicate id' },
    { id: 'z', kind: 'teleport' },
    { id: 't', kind: 'think', lines: ['a'] },
    { id: 'b2', kind: 'breathe', minutes: 7 },
  ],
  ask: true, shown: ['bored', 'own-1', 'ghost'], own: [{ id: 'own-1', label: '  Hungry for news  ' }, { id: 'own-2', label: ' ' }],
})
assert.equal(n.anchors[0].id, BREATHE_ID, 'Breathe added first when missing')
const x = n.anchors.find((a) => a.id === 'x')!
assert.equal(x.text!.length, LIMITS.note)
assert.deepEqual(x.feelings, ['bored'])
assert.deepEqual(x.times, ['night'])
assert.equal(n.anchors.filter((a) => a.id === 'x').length, 1, 'duplicate ids dropped')
assert.ok(!n.anchors.some((a) => a.id === 'z'), 'unknown kind dropped')
assert.deepEqual(n.anchors.find((a) => a.id === 't')!.lines, ['a', '', ''])
assert.equal(n.anchors.find((a) => a.id === 'b2')!.minutes, 3, 'odd breathing length back to 3')
assert.deepEqual(n.own, [{ id: 'own-1', label: 'Hungry for news' }])
assert.deepEqual(n.shown, ['bored', 'own-1'])
assert.equal(normalizePlan(null).anchors.length, 1)
assert.equal(normalizePlan({ anchors: [note('all', { times: ['morning', 'afternoon', 'evening', 'night'] })] }).anchors[1].times, undefined, 'all four times = any time')

// Times of day.
assert.equal(timeOfDay(at(4, 59)), 'night')
assert.equal(timeOfDay(at(5)), 'morning')
assert.equal(timeOfDay(at(12)), 'afternoon')
assert.equal(timeOfDay(at(17)), 'evening')
assert.equal(timeOfDay(at(22)), 'night')
assert.equal(timesLine(['night']), 'Night is 10 PM to 5 AM.')
assert.equal(timesLine([]), '')

// Words.
assert.equal(anchorTitle({ id: BREATHE_ID, kind: 'breathe', on: true, minutes: 1 }), 'Breathe for 1 minute')
assert.equal(anchorTitle({ id: 'l', kind: 'link', on: true, url: 'https://www.youtube.com/@SomeChannel' }), '@SomeChannel')
assert.equal(anchorLine(note('a', { times: ['evening', 'night'], feelings: ['bored', 'tired', 'lonely'] }), defaultPlan()), 'Note to self · Evening, Night · When bored, tired or lonely')
assert.equal(anchorLine({ id: 'l', kind: 'link', on: true, url: 'youtube.com/watch?v=abc' }, defaultPlan()), 'YouTube video')

// Links.
assert.equal(linkInfo('example.com/page')!.url, 'https://example.com/page', 'bare address gets https')
assert.equal(linkInfo('javascript:alert(1)'), null)
assert.equal(linkInfo('ftp://example.com'), null)
assert.equal(linkInfo('not a link'), null)
assert.equal(linkInfo('localhost'), null)
assert.equal(linkInfo('https://m.youtube.com/@Kurz')!.kind, 'youtube-channel')
assert.equal(linkInfo('https://youtu.be/abc')!.kind, 'youtube-video')
assert.equal(linkInfo('https://www.youtube.com/shorts/abc')!.kind, 'youtube-short')
assert.equal(linkInfo('https://www.example.org/')!.domain, 'example.org')
assert.equal(usable({ id: 'l', kind: 'link', on: true, url: 'nope' }), false)

// Never a bypass: a link or app blocked by an on profile of this phone is refused, with the profile's name.
const set = (name: string, cfg: Partial<BlockSet['config']>, x: Partial<BlockSet> = {}): BlockSet =>
  ({ id: name, name, enabled: true, position: 0, config: { ...DEFAULT_BLOCK_CONFIG, ...cfg }, ...x })
const sets = [
  set('Social', { block: [{ field: 'domain', op: 'equals', value: 'instagram.com' }, { field: 'app', op: 'equals', value: 'com.instagram.android' }] }),
  set('Channels', { block: [{ field: 'ytChannel', op: 'equals', value: '@dramachannel' }] }),
  set('Off one', { block: [{ field: 'domain', op: 'equals', value: 'example.com' }] }, { enabled: false }),
  set('Other phone', { block: [{ field: 'domain', op: 'equals', value: 'news.example' }], devices: ['someone-else'] }),
  set('Shorts', { block: [], phone: { sections: ['yt_shorts'] } }),
]
const link = (url: string): Anchor => ({ id: 'l', kind: 'link', on: true, url })
assert.equal(blockedBy(link('https://www.instagram.com/explore'), sets, ['me']), 'Social')
assert.equal(blockedBy(link('https://www.youtube.com/@DramaChannel'), sets, ['me']), 'Channels')
assert.equal(blockedBy(link('https://www.youtube.com/@calm'), sets, ['me']), null)
assert.equal(blockedBy(link('https://example.com'), sets, ['me']), null, 'off profile ignored')
assert.equal(blockedBy(link('https://news.example/'), sets, ['me']), null, 'profile for another device ignored')
assert.equal(blockedBy(link('https://youtube.com/shorts/x'), sets, ['me']), 'Shorts')
assert.equal(blockedBy({ id: 'a', kind: 'app', on: true, pkg: 'com.instagram.android' }, sets, ['me']), 'Social')
assert.equal(blockedBy({ id: 'a', kind: 'app', on: true, pkg: 'org.reader' }, sets, ['me']), null)
assert.equal(blockedBy(link('https://anything.org'), [set('Everything', { block: [], phone: { allSites: true } })]), 'Everything')
assert.equal(blockedBy(link('https://www.youtube.com/watch?v=x'), [set('YT app', { block: [{ field: 'app', op: 'equals', value: 'com.google.android.youtube' }] })]), 'YT app', 'a YouTube link opens the YouTube app')
assert.equal(blockedBy({ id: 'a', kind: 'app', on: true, pkg: 'org.reader' }, [set('Focus', { block: [{ field: 'app', op: 'equals', value: 'org.notes' }], phone: { allowOnly: true } })]), 'Focus', 'allow-only blocks the rest')
assert.equal(blockedBy({ id: 'a', kind: 'app', on: true, pkg: 'org.notes' }, [set('Focus', { block: [{ field: 'app', op: 'equals', value: 'org.notes' }], phone: { allowOnly: true } })]), null)
assert.equal(blockedBy(link('https://www.instagram.com'), [{ ...sets[0], config: { ...sets[0].config, archived: { at: 1, wasOn: true } } }]), null, 'archived ignored')

// Choosing: on, usable, right time of day.
const p1 = plan([
  { id: BREATHE_ID, kind: 'breathe', on: true, minutes: 3 },
  note('night', { times: ['night'] }),
  note('off', { on: false }),
  note('empty', { text: '' }),
  { id: 'do1', kind: 'do', on: true, text: 'Drink a glass of water' },
])
assert.deepEqual(ids(pickOrder(p1, { now: at(23), journal: [] })), ['night', BREATHE_ID, 'do1'], 'night note fits and is more specific')
assert.deepEqual(ids(pickOrder(p1, { now: at(10), journal: [] })), [BREATHE_ID, 'do1'], 'night note waits for the night')
assert.deepEqual(ids(pickOrder(p1, { now: at(10), journal: [], kinds: ['do'] })), ['do1'])
assert.deepEqual(ids(pickOrder(p1, { now: at(10), journal: [], blocked: (a) => a.id === 'do1' })), [BREATHE_ID])
assert.deepEqual(pickOrder(plan([note('n', { times: ['night'] })]), { now: at(10), journal: [] }), [], 'nothing fits: no card')

// A feeling: its anchors first, anchors only for other feelings drop out, any-feeling ones stay.
const p2 = plan([note('any'), note('bored', { feelings: ['bored'] }), note('tired', { feelings: ['tired'] })])
assert.deepEqual(ids(pickOrder(p2, { now: at(15), journal: [], feeling: 'bored' })), ['bored', 'any'])
assert.deepEqual(ids(pickOrder(p2, { now: at(15), journal: [] })), ['any', 'bored', 'tired'], 'no feeling yet: all, plan order')

// Same episode: the same anchor stays first (retrying never deals a new card).
const p3 = plan([note('a'), note('b'), note('c')])
const prev = entry('e1', at(15, 0), { anchor: 'c', closedAt: at(15, 1).getTime() })
assert.equal(pickOrder(p3, { now: at(15, 5), journal: [prev] })[0].id, 'c', '4 minutes after closing: same episode')
// A new episode: not the previous episode's anchor first again.
assert.notEqual(pickOrder(p3, { now: at(16), journal: [entry('e2', at(15), { anchor: 'a', closedAt: at(15, 1).getTime() })] })[0].id, 'a')
// …unless a feeling tapped now brings an anchor made for it.
const p4 = plan([note('a'), note('b'), note('lonely', { feelings: ['lonely'] })])
assert.deepEqual(ids(pickOrder(p4, { now: at(15, 5), journal: [prev2()], feeling: 'lonely' })), ['lonely', 'a', 'b'])
assert.equal(pickOrder(p4, { now: at(15, 5), journal: [prev2()], feeling: 'bored' })[0].id, 'b', 'a feeling with nothing of its own: same anchor')
function prev2() { return entry('e9', at(15, 0), { anchor: 'b', closedAt: at(15, 1).getTime() }) }
// The current entry isn't read as the previous one.
assert.equal(pickOrder(p3, { now: at(15, 5), journal: [prev, entry('cur', at(15, 5))], currentId: 'cur' })[0].id, 'c')

// Learning: an anchor followed by 10 quiet minutes rises; one followed by quick blocks sinks.
const journal: JournalEntry[] = []
for (let d = 1; d <= 4; d++) {
  journal.push(entry(`a${d}`, at(9, 0, d), { anchor: 'a', closedAt: at(9, 1, d).getTime() }), entry(`x${d}`, at(9, 3, d)))
  journal.push(entry(`b${d}`, at(13, 0, d), { anchor: 'b', closedAt: at(13, 1, d).getTime() }))
}
journal.push(entry('last', at(9, 0, 5))) // the latest block showed no card, so no rotation applies
const st = helpedStats(journal, at(20, 0, 6).getTime())
assert.deepEqual(st.get('a'), { shown: 4, helped: 0 })
assert.deepEqual(st.get('b'), { shown: 4, helped: 4 })
assert.equal(pickOrder(plan([note('a'), note('b')]), { now: at(20, 0, 6), journal })[0].id, 'b')
// …but never the previous episode's anchor first again, even when it rates best.
assert.deepEqual(ids(pickOrder(plan([note('a'), note('b')]), { now: at(20, 0, 6), journal: journal.slice(0, -1) })), ['a', 'b'])
// Too soon to tell: not counted.
assert.equal(helpedStats([entry('s', at(9), { anchor: 'a', closedAt: at(9).getTime() })], at(9, 5).getTime()).get('a'), undefined)
assert.equal(helpedStats([entry('s', at(9), { anchor: 'a', closedAt: at(9).getTime() })], at(9).getTime() + HELP_MS).get('a')!.helped, 1)
assert.ok(EPISODE_MS > 0)

// What counts as choosing something else.
assert.equal(chose(entry('c1', at(9), { acted: 'did' })), true)
assert.equal(chose(entry('c2', at(9), { acted: 'opened' })), true)
assert.equal(chose(entry('c3', at(9), { breathedS: 59 })), false)
assert.equal(chose(entry('c4', at(9), { breathedS: 60 })), true)
assert.equal(chose(entry('c5', at(9), { feeling: 'bored' })), false, 'naming a feeling is not choosing something else')

// Summary and busiest hours.
const week = [
  entry('w1', at(22, 10), { feeling: 'bored', acted: 'did', anchor: 'do1' }),
  entry('w2', at(23, 5), { feeling: 'bored' }),
  entry('w3', at(23, 40), { feeling: 'tired', breathedS: 180, anchor: BREATHE_ID }),
  entry('w4', at(0, 20, 8)),
  entry('w5', at(14, 0)),
  entry('old', at(14, 0, 1), { feeling: 'sad' }),
]
const s = summarize(week, weekStart(at(12)), weekStart(at(12)) + 7 * 86_400_000)
assert.equal(s.blocks, 5)
assert.equal(s.chose, 2)
assert.deepEqual(s.feelings, [{ id: 'bored', count: 2 }, { id: 'tired', count: 1 }])
assert.equal(s.none, 2)
assert.equal(s.hours[23], 2)
assert.deepEqual(s.chosen, [{ id: BREATHE_ID, count: 1 }, { id: 'do1', count: 1 }])
assert.equal(busiestHours(s.hours), '10 PM – 1 AM')
assert.equal(busiestHours([1, 0, 0, ...Array(21).fill(0)]), null, 'too few blocks to say')
assert.equal(new Date(weekStart(at(12, 0, 13))).getDay(), 1, 'weeks start on Monday')
assert.deepEqual(STAY_KINDS, ['breathe', 'note', 'think', 'do'])

console.log('anchors: all good')
