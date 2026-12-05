import assert from 'node:assert/strict'
import { adultVerdict, safeSearchUrl } from '../adult'

const v = (url: string, title = '', text?: string, extra: object = {}) => adultVerdict({ url, title, text, ...extra })
let n = 0
const blocks = (url: string, title = '', text?: string, extra: object = {}) => {
  n++
  assert.equal(v(url, title, text, extra).block, true, `should block: ${url} | ${title} | ${(text ?? '').slice(0, 60)}`)
}
const passes = (url: string, title = '', text?: string) => {
  n++
  const r = v(url, title, text)
  assert.equal(r.block, false, `should pass: ${url} | ${title} -> ${r.why} ${r.term}`)
}

// ---- Adult: sites, names, addresses, titles, labels ----
blocks('https://www.pornhub.com/')
blocks('https://es.xhamster.com/videos/x')
blocks('https://xhamster.desi/')
blocks('https://chaturbate.com/')
blocks('https://onlyfans.com/someone')
blocks('https://cam4.com/')
blocks('https://www.babepedia.com/babe/x')
blocks('https://e-hentai.org/g/1/')
blocks('https://nhentai.net/g/1/')
blocks('https://www.xvideos.com/video123/big-tits-milf')
blocks('https://rule34.xxx/')
blocks('https://www.freesexvideos.example/')
blocks('https://www.google.com/search?q=porn')
blocks('https://www.google.com/search?q=naked+women')
blocks('https://www.bing.com/search?q=riley+reid')
blocks('https://duckduckgo.com/?q=nude+pics')
blocks('https://www.youtube.com/results?search_query=hentai')
blocks('https://example.com/watch', 'Hot MILF gets a creampie')
blocks('https://example.com/watch', 'Big Tits compilation')
blocks('https://example.com/v', 'Sexy nude girl striptease')
blocks('https://example.com/v', 'चुदाई वीडियो')
blocks('https://example.jp/v', '無修正 動画 まとめ')
blocks('https://example.es/v', 'Videos porno gratis en español')
blocks('https://example.com.br/v', 'Novinha transando')
blocks('https://example.co.id/v', 'Bokep indo terbaru')
blocks('https://example.ru/v', 'Русское порно онлайн')
blocks('https://example.cn/v', '成人视频 在线')
blocks('https://example.com/v', 'Pornô brasileiro')
blocks('https://example.com/gallery', 'Gallery', undefined, { labeled: true })
blocks('https://www.reddit.com/r/x/comments/1/y/', 'post', undefined, { nsfw: true })
blocks('https://example.com/forum/thread', 'Thread', 'milf creampie blowjob gangbang threesome big tits naked pussy sex anal cum xxx porn')

// ---- Must pass: ordinary sites and words that contain or look like adult words ----
passes('https://www.bbc.co.uk/news')
passes('https://www.cnet.com/')
passes('https://www.etsy.com/')
passes('https://www.walmart.com/')
passes('https://www.telegraph.co.uk/')
passes('https://www.reddit.com/')
passes('https://www.reddit.com/r/EarthPorn/', 'EarthPorn: Amazing images of light and landscape')
passes('https://www.reddit.com/r/FoodPorn/')
passes('https://www.reddit.com/r/NoFap/', 'NoFap - how to quit porn')
passes('https://www.google.com/search?q=how+to+quit+porn+addiction')
passes('https://www.google.com/search?q=sex+education+netflix')
passes('https://www.netflix.com/title/80197526', 'Sex Education | Netflix Official Site')
passes('https://en.wikipedia.org/wiki/Sussex', 'Sussex - Wikipedia')
passes('https://www.mdx.ac.uk/', 'Middlesex University London')
passes('https://www.essex.ac.uk/')
passes('https://en.wikipedia.org/wiki/Scunthorpe', 'Scunthorpe - Wikipedia')
passes('https://en.wikipedia.org/wiki/Latin_honors', 'Summa cum laude - Latin honors')
passes('https://en.wikipedia.org/wiki/Moby-Dick', 'Moby-Dick by Herman Melville')
passes('https://example.com/aviation', 'Inside the cockpit of a Boeing 747')
passes('https://example.com/', 'Penistone Grammar School')
passes('https://example.com/', 'Analysis of regional analytics data')
passes('https://www.pussycatdolls.com/')
passes('https://example.com/shop', 'Unisex hoodie, organic cotton')
passes('https://example.com/cars', 'Ford Escort RS Cosworth review')
passes('https://www.imdb.com/title/tt0095705/', 'The Naked Gun (1988)')
passes('https://example.com/tv', 'Naked and Afraid season 17')
passes('https://example.com/', 'Bikini Bottom fan wiki')
passes('https://example.com/', 'Voodoo Doughnut menu')
passes('https://example.com/', 'Four-leaf clover facts')
passes('https://lespetitsplats.fr/', 'Les petits plats de saison')
passes('https://example.com/birds', 'Blue tits and great tits in winter')
passes('https://example.com/health', 'Breast cancer awareness month')
passes('https://www.youtube.com/watch?v=1', 'ポルノグラフィティ - アゲハ蝶')
passes('https://www.thorny.com/')
passes('https://example.com/', 'Sexton Blake detective stories')
passes('https://example.com/', 'Hancock Whitney Bank')
passes('https://example.com/', 'Dick\'s Sporting Goods')
passes('https://www.amazon.in/', 'Amazon.in: Online Shopping')
passes(
  'https://www.theguardian.com/technology/age-checks',
  'UK age checks come into force for adult websites',
  'New rules under the Online Safety Act require websites hosting pornography to check users are over 18. Campaigners say children see explicit material. Sites such as OnlyFans already verify creators.',
)
passes(
  'https://www.nhs.uk/conditions/sexual-health/',
  'Sexual health - NHS',
  'Sexual health covers contraception, sexually transmitted infections, and how to talk about sex with your partner. Condoms protect against infections. Get tested at a sexual health clinic.',
)

// ---- SafeSearch ----
assert.equal(safeSearchUrl('https://www.google.com/search?q=cats'), 'https://www.google.com/search?q=cats&safe=active')
assert.equal(safeSearchUrl('https://www.google.com/search?q=cats&safe=active'), null)
assert.equal(safeSearchUrl('https://www.google.com/search?q=cats&safe=off'), 'https://www.google.com/search?q=cats&safe=active')
assert.equal(safeSearchUrl('https://www.bing.com/search?q=cats'), 'https://www.bing.com/search?q=cats&adlt=strict')
assert.equal(safeSearchUrl('https://duckduckgo.com/?q=cats'), 'https://duckduckgo.com/?q=cats&kp=1')
assert.equal(safeSearchUrl('https://search.brave.com/search?q=cats'), 'https://search.brave.com/search?q=cats&safesearch=strict')
assert.equal(safeSearchUrl('https://www.google.com/maps'), null)
assert.equal(safeSearchUrl('https://mail.google.com/mail/u/0/'), null)
assert.equal(safeSearchUrl('https://example.com/search?q=x'), null)

console.log(`adult tests passed (${n} pages)`)
