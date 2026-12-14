import { channelIndex, redditIndex, searchIndex } from '../valueIndex'
let n = 0
function eq(a: unknown, b: unknown, what: string) {
  const x = JSON.stringify(a), y = JSON.stringify(b)
  if (x !== y) throw new Error(`${what}\n  got  ${x}\n  want ${y}`)
  n++
}
const rows = [
  { raw: 'Example Science\n@examplesci\nUCaaaaaaaaaaaaaaaaaaaaaa', seconds: 600 },
  { raw: '@examplesci', seconds: 60 },
  { raw: 'Example Science', seconds: 30 }, // name only (YouTube hid the handle): folds in
  { raw: 'Cooking Daily\n@cookdaily', seconds: 1200 },
  { raw: 'Small Channel', seconds: 5 },
  { raw: null, seconds: 99 },
]
const idx = channelIndex(rows, [{ value: '@ruleonly', label: 'Rule Only Channel' }, { value: '@cookdaily' }])
eq(idx.length, 4, 'deduped by handle; name-only folded; rule-only added')
const sci = idx.find((e) => e.key === '@examplesci')!
eq([sci.seconds, sci.name, sci.value], [690, 'Example Science', '@examplesci'], 'time adds up, keeps name and handle')
eq(searchIndex(idx, 'EXAMPLE').map((e) => e.value), ['@examplesci'], 'case-insensitive')
eq(searchIndex(idx, '@cook').map((e) => e.value), ['@cookdaily'], 'handle with @')
eq(searchIndex(idx, 'daily').map((e) => e.value), ['@cookdaily'], 'a word in the name')
eq(searchIndex(idx, 'ienc').map((e) => e.value), ['@examplesci'], 'substring anywhere')
eq(searchIndex(idx, 'channel').map((e) => e.value), ['Small Channel', '@ruleonly'], 'word prefix, then by time')
eq(searchIndex(idx, '').map((e) => e.value).slice(0, 2), ['@cookdaily', '@examplesci'], 'empty: most time first')
eq(searchIndex(idx, 'zzz'), [], 'no match')
// Limit and speed: 20k channels, a search well under 50 ms
const big = channelIndex(Array.from({ length: 20000 }, (_, i) => ({ raw: `Channel ${i}\n@ch${i}`, seconds: i })))
const t = Date.now()
const hits = searchIndex(big, 'ch19', 8)
eq(hits.length, 8, 'limited')
eq(hits[0].value, '@ch19', 'exact first')
if (Date.now() - t > 50) throw new Error(`slow: ${Date.now() - t} ms`)
// Subreddits
const rIdx = redditIndex([
  { url: 'https://www.reddit.com/r/AskScience/comments/x/y', seconds: 100 },
  { url: 'https://old.reddit.com/r/askscience/', seconds: 20 },
  { url: 'https://www.reddit.com/', title: 'Popular', seconds: 50 },
  { title: 'r/Gardening · Tomato help', seconds: 30 },
  { url: 'https://www.reddit.com/r/all/', seconds: 9 },
], [{ value: 'r/NoTimeYet' }])
eq(rIdx.map((e) => [e.value, e.seconds]), [['r/AskScience', 120], ['r/Gardening', 30], ['r/NoTimeYet', 0]], 'subreddits deduped by name, any case; r/all skipped')
eq(searchIndex(rIdx, 'r/garden').map((e) => e.value), ['r/Gardening'], 'r/ prefix optional')
console.log(`valueIndex: ok (${n})`)
