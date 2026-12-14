import { ADULT_RULE, adultKey, describeRule, ruleMatches, type Rule } from '../rules'
import { categorize, indexCategories } from '../stats'
import type { Category } from '../model'
let n = 0
function eq(a: unknown, b: unknown, what: string) {
  const x = JSON.stringify(a), y = JSON.stringify(b)
  if (x !== y) throw new Error(`${what}\n  got  ${x}\n  want ${y}`)
  n++
}
const rule: Rule = { ...ADULT_RULE }
const web = (domain: string, title = '', path = '/') => ({ domain, url: `https://${domain}${path}`, title })
// Sites and pages
eq(ruleMatches(rule, web('pornhub.com')), true, 'a listed adult site')
eq(ruleMatches(rule, web('www.xvideos.com')), true, 'listed, with www')
eq(ruleMatches(rule, web('freexxxtube.example')), true, 'an adult word in the host name')
eq(ruleMatches(rule, web('example.com', 'Hardcore porn videos')), true, 'explicit word in the title')
eq(ruleMatches(rule, web('example.com', '', '/search?q=porn')), true, 'explicit word in the address')
// Conservative: ordinary pages never
for (const [d, t] of [['bbc.co.uk', 'Sussex weather'], ['wikipedia.org', 'Analysis of variance'], ['example.com', 'Summa cum laude'], ['reddit.com', 'r/EarthPorn: mountains'], ['youtube.com', 'Bikini bottom compilation']])
  eq(ruleMatches(rule, web(d, t)), false, `not adult: ${d} ${t}`)
eq(ruleMatches(rule, web('example.com', 'sexy')), false, 'one mild word is not enough')
// Apps: only the title can tell
eq(ruleMatches(rule, { app: 'com.example.player', appName: 'Player', title: 'Hentai collection' }), true, 'an app showing an explicit title')
eq(ruleMatches(rule, { app: 'com.example.player', appName: 'Player', title: 'Holiday photos' }), false, 'an ordinary app')
// "This isn't adult": per site (and its subdomains), app or title
const cleared: Rule = { ...rule, except: [adultKey(web('freexxxtube.example'))] }
eq(cleared.except, ['freexxxtube.example'], 'the key is the site')
eq(ruleMatches(cleared, web('freexxxtube.example')), false, 'cleared site')
eq(ruleMatches(cleared, web('m.freexxxtube.example')), false, 'cleared site covers subdomains')
eq(ruleMatches(cleared, web('pornhub.com')), true, 'others still caught')
// In any category, and it ranks between a site rule and a title rule
const cat = (id: string, rules: Rule[], position: number): Category => ({ id, name: id, parent_id: null, position, rating: null, color: null, rules } as unknown as Category)
const idx = indexCategories([cat('sites', [{ field: 'domain', op: 'equals', value: 'reddit.com' }], 0), cat('private', [rule], 1), cat('docs', [{ field: 'title', op: 'contains', value: 'documentary' }], 2)])
eq(categorize(web('pornhub.com'), idx), 'private', 'adult rule in a category of your choosing')
eq(categorize(web('reddit.com', 'nsfw porn gifs'), idx), 'private', 'beats a whole-site rule')
eq(categorize(web('pornhub.com', 'A documentary about the industry'), idx), 'docs', 'a title rule you wrote still wins')
eq(categorize(web('reddit.com', 'Cooking'), idx), 'sites', 'ordinary page on that site: the site rule')
eq(describeRule(rule), 'Adult content (built in)', 'says what it is')
// An unknown kind (an older app meeting a newer rule) matches nothing instead of throwing
eq(ruleMatches({ field: 'future' as never, op: 'equals', value: 'x' }, web('example.com')), false, 'unknown kind is harmless')
console.log(`adultRule: ok (${n})`)
