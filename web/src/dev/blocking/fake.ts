// Fake data for the /dev/blocking pages: made-up profiles and rules, never anyone's real ones.
import { normalizeBlockConfig, type BlockSet, type BlockSetConfig } from '../../../../shared/model'
import type { Rule } from '../../../../shared/rules'

const site = (value: string): Rule => ({ field: 'domain', op: 'equals', value })
const channel = (value: string): Rule => ({ field: 'ytChannel', op: 'equals', value })

export const SITES: Rule[] = ['example-videos.com', 'example-news.com', 'example-social.com', 'example-forum.com', 'example-shop.com'].map(site)
export const MANY_SITES: Rule[] = Array.from({ length: 14 }, (_, i) => site(`site-${String(i + 1).padStart(2, '0')}.example.com`))
export const CHANNELS: Rule[] = ['Example Gaming', 'Daily Example Clips', '@example_reacts'].map(channel)
/** A long channel list: a name and its @handle each, some long, all made up. */
export const MANY_CHANNELS: Rule[] = [
  ['Example Gaming', 'examplegaming'], ['Daily Example Clips', 'dailyexampleclips'], ['Sample Reacts', 'sample_reacts'],
  ['The Very Long Example Channel Name That Keeps Going', 'theverylongexamplechannelnamethatkeepsgoing'],
  ['Placeholder Podcast', 'placeholderpod'], ['Test Pattern TV', 'testpatterntv'], ['Lorem Ipsum Live', 'loremipsumlive'],
  ['Demo Drama', 'demodrama'], ['Mock News Now', 'mocknewsnow'], ['Stub Shorts', 'stubshorts'], ['Fixture Films', 'fixturefilms'],
  ['Dummy Debates', 'dummydebates'], ['Generic Gadgets', 'genericgadgets'], ['Filler Facts', 'fillerfacts'],
  ['Sandbox Streams', 'sandboxstreams'], ['Draft Daily', 'draftdaily'], ['Proto Pranks', 'protopranks'], ['Beta Bites', 'betabites'],
].map(([label, handle]) => ({ ...channel(`@${handle}`), label }))

let n = 0
const HOUR = 3_600_000
function set(name: string, enabled: boolean, c: Partial<BlockSetConfig>, ageHours = 24 * 30): BlockSet {
  n++
  return { id: `dev-${n}`, name, enabled, position: n, config: normalizeBlockConfig(c), created_at: new Date(Date.now() - ageHours * HOUR).toISOString() }
}

export const LONG_NAME = 'Everything that pulls me away from deep work in the mornings, on every device'

/** The list in each state the dev page offers. */
export function profiles(state: string): BlockSet[] {
  n = 0
  const one = [set('Short videos', true, { block: SITES.slice(0, 3), allowanceMinutes: 30 })]
  const some = [
    ...one,
    set('Work hours', true, { block: SITES, days: [true, true, true, true, true, false, false], from: 9 * 60, to: 18 * 60 }),
    set('Late night', false, { block: CHANNELS }),
  ]
  switch (state) {
    case 'empty': return []
    case 'one': return one
    case 'many': return [...some, ...['Games', 'Shopping', 'News', 'Forums', 'Weekends', 'Study time'].map((x, i) => set(x, i % 2 === 0, { block: SITES.slice(0, i + 1) }))]
    case 'long': return [set(LONG_NAME, true, { block: MANY_SITES }), ...some.slice(1)]
    case 'archived': return [...some, { ...set('Exam season', false, { block: SITES.slice(0, 2) }), config: normalizeBlockConfig({ block: SITES.slice(0, 2), archived: { at: Date.now() - 48 * HOUR, wasOn: true } }) }]
    default: return some
  }
}
