/**
 * Block adult content: one switch that blocks porn and other sexual content in every browser.
 *
 * What decides (strongest first):
 *  1. The site is a known adult site (ADULT_DOMAINS in adult-domains.ts, matched as the address's
 *     domain or a parent of it, never as a piece of another name: rk.com doesn't hit park.com).
 *  2. Its name says so: "porn", "xxx", "hentai"… anywhere in the host name (HOST).
 *  3. The address (path and search) or the tab title has an explicit word (STRONG), an adult
 *     site's or performer's name, or two different milder ones (SOFT) in the title.
 *  4. The page labels itself adult (<meta name="rating" content="RTA-…|adult|mature">).
 *  5. The page's text is full of explicit words (several STRONG, or STRONG plus many SOFT).
 *
 * Words are matched as whole words, or as several words written together ("big tits" and
 * "bigtits" both hit), never as pieces of other words, so "Sussex", "analysis", "cockpit",
 * "Scunthorpe" or "summa cum laude" are fine. Only HOST terms, and words in languages written
 * without spaces (Chinese, Japanese, Thai), are matched inside longer text.
 *
 * Started from NopoX 1.0.73's built-in list (963 English + 36 languages), minus what over-blocks
 * there (cnet.com, etsy.com, walmart.com, telegraph.co.uk, reddit.com, "bikini", "clover",
 * "cleavage", ordinary people's names…) and its machine-translated non-English words; extended
 * with our own research. Recovery and SFW uses are allowed (ALLOW): "quit porn", "porn
 * addiction", r/EarthPorn and the other SFW "…porn" communities, Porno Graffitti.
 */
import { ADULT_DOMAINS as LISTED } from './adult-domains'

// ---- Word lists --------------------------------------------------------------------------------

/** Safe inside any host name or word ("pornhub", "freexxxvideos", "hentaihaven"). */
export const HOST: string[] = [
  'porn', 'xxx', 'hentai', 'xvideo', 'xnxx', 'xhamster', 'youporn', 'redtube', 'brazzers', 'bangbros', 'realitykings',
  'naughtyamerica', 'chaturbate', 'livejasmin', 'stripchat', 'bongacams', 'camsoda', 'myfreecams', 'onlyfans', 'fansly',
  'manyvids', 'clips4sale', 'spankbang', 'eporner', 'tnaflix', 'empflix', 'youjizz', 'motherless', 'drtuber', 'sunporno',
  'hqporner', 'rule34', 'nhentai', 'fakku', 'f95zone', 'erome', 'nsfw', 'nudes', 'nudist', 'nudity', 'erotic', 'erotik',
  'erotica', 'fetish', 'bdsm', 'milfs', 'milfhd', 'milfxxx', 'milftube', 'milfsex', 'milfporn', 'camgirl', 'camboy', 'sexcam',
  'webcamsex', 'livesex', 'freesex', 'sexchat', 'sextape', 'sexvid', 'sexmovie', 'sexstories', 'sexdoll', 'sextoy', 'sexshop',
  'gaysex', 'analsex', 'oralsex', 'groupsex', 'blowjob', 'handjob', 'footjob', 'cumshot', 'creampie', 'gangbang', 'bukkake',
  'deepthroat', 'bigtits', 'bigboobs', 'hugetits', 'bigcock', 'bigdick', 'blackcock', 'pussy', 'slut', 'whore', 'fuck',
  'shemale', 'tranny', 'ladyboy', 'futanari', 'upskirt', 'downblouse', 'gloryhole', 'incest', 'adultfriendfinder',
  'jerkmate', 'fleshlight', 'buttplug', 'dildo', 'nudevista', 'pornpics', 'imagefap', 'pichunter', 'thumbzilla', 'spankwire',
  'keezmovies', 'slutload', 'xtube', 'tube8', 'beeg', 'hclips', 'nuvid', 'daftsex', 'noodlemagazine', 'missav', 'supjav',
  'javhd', 'javmost', 'javlibrary', 'javguru', 'tokyomotion', 'hanime', 'hentaihaven', 'gelbooru', 'sankaku', 'fapello',
  'thothub', 'simpcity', 'leakedmodels', 'redgifs', 'efukt', 'xbabe', 'bellesa', 'fetlife', 'adulttime', 'teamskeet',
  'digitalplayground', 'julesjordan', 'evilangel', 'nubiles', 'twistys', 'girlsway', 'sexlikereal', 'badoinkvr', 'wankzvr',
  'czechvr', 'vrbangers',
  // Other languages (host names are plain ASCII; words in other scripts are in STRONG)
  'porrfilm', 'porrsex', 'bokep', 'ngentot', 'phimsex', 'sexviet', 'sikis', 'pornolar',
]

/** Known adult sites whose names hold no adult word, added to the generated domain list. */
export const EXTRA_DOMAINS: string[] = [
  'jav.guru', 'jable.tv', 'e621.net', 'danbooru.donmai.us', 'exhentai.org', 'e-hentai.org', 'luscious.net', 'coomer.su',
  'coomer.st', 'kemono.su', 'kemono.party', 'kink.com', 'vixen.com', 'tushy.com', 'blacked.com', 'blackedraw.com',
  'deeper.com', 'babes.com', 'metart.com', 'met-art.com', 'mofos.com', 'erome.com', 'heavy-r.com', 'heavyr.com',
  'playboy.com', 'playboyplus.com', 'beeg.com', 'txxx.com', 'porntrex.com', 'rule34video.com',
]

/** HOST words that are also inside harmless names. */
const HOST_EXCEPT: Record<string, string[]> = {
  pussy: ['pussycat', 'pussywillow', 'pussyfoot'],
  beeg: ['beegee'],
  slut: ['sluttybrownie', 'slutty-brownie'],
}

/** One of these in the address or title blocks. Whole words, or words written together. */
export const STRONG: string[] = [
  // English
  'porn', 'porno', 'pornos', 'porns', 'pornography', 'pornographic', 'porny', 'pornstar', 'pornstars', 'xxx', 'xxxx', 'nsfw',
  'nudes', 'hentai', 'ecchi', 'futanari', 'futa', 'rule34', 'r34', 'blowjob', 'blowjobs', 'handjob', 'handjobs', 'footjob',
  'rimjob', 'titjob', 'titfuck', 'boobjob', 'cumshot', 'cumshots', 'creampie', 'creampies', 'gangbang', 'gangbangs',
  'gangbanged', 'bukkake', 'deepthroat', 'deepthroating', 'milf', 'milfs', 'gilf', 'gilfs', 'dildo', 'dildos', 'buttplug',
  'fleshlight', 'sextoy', 'sextoys', 'sexdoll', 'sexdolls', 'sextape', 'sextapes', 'sexvideo', 'sexvideos', 'sexvid',
  'sexmovie', 'sexmovies', 'sexcam', 'sexcams', 'sexchat', 'livesex', 'freesex', 'camsex', 'cybersex', 'gaysex', 'analsex',
  'oralsex', 'groupsex', 'lesbiansex', 'teensex', 'pornhub', 'xvideos', 'xnxx', 'xhamster', 'youporn', 'redtube', 'brazzers',
  'bangbros', 'realitykings', 'onlyfans', 'fansly', 'manyvids', 'chaturbate', 'livejasmin', 'stripchat', 'bongacams',
  'camsoda', 'myfreecams', 'spankbang', 'eporner', 'tnaflix', 'youjizz', 'nhentai', 'camgirl', 'camgirls', 'camboy',
  'camboys', 'camshow', 'bigtits', 'bigboobs', 'hugetits', 'bigcock', 'bigdick', 'blackcock', 'monstercock', 'hairypussy',
  'shavedpussy', 'wetpussy', 'tightpussy', 'cuminmouth', 'cumonpussy', 'cumontits', 'cumswallow', 'facefuck', 'assfuck',
  'analfuck', 'analgape', 'doublepenetration', 'doggystyle', 'reversecowgirl', 'facesitting', 'cunnilingus', 'fellatio',
  'fisting', 'rimming', 'gloryhole', 'gloryholes', 'upskirt', 'upskirts', 'downblouse', 'jerkoff', 'jackoff', 'jerkingoff',
  'fap', 'fapping', 'xrated', 'adultvideo', 'adultvideos', 'adultmovie', 'adultmovies', 'adultfilm', 'adultfilms',
  'eroticvideo', 'eroticvideos', 'nudevideo', 'nudevideos', 'nudegirls', 'nakedgirls', 'nakedwomen', 'nudewomen', 'nudepics',
  'nudephotos', 'leakednudes', 'nudeleaks', 'stepsis', 'shemale', 'shemales', 'tranny', 'ladyboy', 'ladyboys', 'bdsm',
  'femdom', 'threesome', 'threesomes', 'orgyvideo', 'masturbating', 'pussylicking',
  'asslicking', 'balllicking', 'cocksucking', 'dicksucking', 'eatingpussy', 'bigblackcock', 'jav', 'javhd',
  'uncensoredjav', 'hentaivideo', 'hentaimanga', 'lewds', 'thotleak', 'thotleaks', 'clips4sale', 'adultfriendfinder',
  'jerkmate', 'nudify', 'undressai', 'deepnude', 'aiporn', 'nsfwai',
  // Spanish / Portuguese
  'follar', 'follando', 'follada', 'chupapollas', 'xxxespañol',
  'videosporno', 'peliculasporno', 'putaria', 'buceta', 'bucetas', 'punheta', 'boquete', 'transando', 'fodendo', 'foda',
  'novinhas', 'xvideosbrasil', 'pornô', 'pornografia',
  // French / Italian / German / Dutch
  'branlette', 'fellation', 'levrette', 'partouze', 'salopes', 'grossesbites', 'pompino', 'pompini',
  'sborra', 'scopata', 'ficken', 'gefickt', 'fickt', 'fotze', 'wichsen', 'bumsen', 'nacktbilder', 'sexfilm', 'sexfilme',
  'pornofilm', 'pornofilme', 'erotikfilm', 'neuken', 'pijpen', 'pijpbeurt', 'sexfilmpjes',
  // Nordic / Central & Eastern Europe / Turkish / Greek
  'porr', 'porrfilm', 'porrfilmer', 'knulla', 'knulle', 'fitta', 'pillu', 'nussiminen', 'ruchanie', 'cipka', 'pornosy',
  'šukání', 'sukani', 'mrdání', 'mrdani', 'kundička', 'kundicka', 'baszás', 'baszas', 'punci', 'futai', 'sikiş', 'sikis',
  'yarrak', 'pornolar', 'πορνό', 'πορνο',
  // Russian / Ukrainian
  'порно', 'порнуха', 'порнушка', 'порево', 'трахает', 'трахнул', 'трахать', 'трахнули', 'трахают', 'ебля', 'выебал',
  'минет', 'дрочит', 'дрочка', 'дрочить', 'шлюхи',
  // Arabic / Persian / Urdu / Hebrew
  'سكس', 'نيك', 'نياكة', 'إباحي', 'اباحي', 'إباحية', 'اباحية', 'سکس', 'پورن', 'پورنو', 'سیکس', 'פורנו',
  // Hindi / Bengali / Hinglish
  'पोर्न', 'चुदाई', 'चोदना', 'चोदा', 'चूत', 'পর্ন', 'চোদা', 'চোদাচুদি', 'chudai', 'chodna', 'chudne', 'chudwai',
  'bfvideo', 'bluefilm', 'sexyvideo', 'xxxvideo', 'xxxvideos', 'desisex', 'indiansex', 'mmsscandal',
  // Indonesian / Malay / Filipino / Vietnamese
  'bokep', 'ngentot', 'ngewe', 'memek', 'colmek', 'kantutan', 'kantot', 'jakol', 'pinayscandal', 'phimsex',
  'phimheo', 'khiêudâm', 'khieudam', 'sexviet',
  // Written without spaces (matched inside text)
  'ポルノ', 'エロ動画', 'アダルト動画', '無修正', '中出し', '巨乳', 'フェラチオ', 'av女優', 'オナニー', '色情', '成人视频', '成人影片',
  '黄色网站', '黄色视频', '做爱', '性爱', '口交', '乳交', '无码', '三级片', '约炮', '啪啪啪', '야동', '포르노', '보지', '자지',
  'หนังโป๊', 'เย็ด', 'หนังxxx',
]

/** Milder: two different ones in a title, or many on a page, block. */
export const SOFT: string[] = [
  'sex', 'sexy', 'nude', 'naked', 'nudity', 'topless', 'tits', 'titties', 'boobs', 'boobies', 'pussy', 'cock', 'cocks',
  'penis', 'vagina', 'clit', 'clitoris', 'anal', 'cum', 'orgasm', 'orgasms', 'horny', 'slut', 'sluts', 'whore', 'whores',
  'fuck', 'fucked', 'fucking', 'erotic', 'erotica', 'fetish', 'kinky', 'masturbate', 'masturbation', 'stripper',
  'strippers', 'striptease', 'escort', 'escorts', 'busty', 'orgy', 'incest', 'voyeur', 'hiddencam', 'stepsister',
  'stepbro', 'softcore', 'bondage', 'spanking', 'wank', 'wanking', 'wanker', 'lewd', 'nipples', 'sexting', 'squirting',
  'mamada', 'cogiendo', 'baise',
  // Other languages
  'sexo', 'desnuda', 'desnudas', 'tetas', 'culo', 'puta', 'putas', 'polla', 'coño', 'verga', 'nua', 'nuas', 'pelada',
  'peladas', 'gostosa', 'safada', 'safadas', 'novinha', 'sexe', 'nue', 'nues', 'seins', 'salope', 'chatte', 'sesso', 'nuda',
  'nude', 'tette', 'troia', 'figa', 'nackt', 'titten', 'muschi', 'schlampe', 'geil', 'erotik', 'seks', 'naakt', 'tieten',
  'kut', 'geile', 'naken', 'nøgen', 'pupper', 'seksi', 'alaston', 'nagie', 'cycki', 'seksu', 'nahé', 'nahá', 'prsa', 'szex',
  'meztelen', 'çıplak', 'ciplak', 'σεξ', 'γυμνές', 'секс', 'голые', 'сиськи', 'шлюха', 'эротика', 'хуй', 'пизда', 'عارية',
  'سكسي', 'زب', 'שרמוטה', 'סקס', 'עירום', 'सेक्स', 'सेक्सी', 'नंगी', 'लंड', 'সেক্স', 'নগ্ন', 'نگی', 'ننگی', 'bugil', 'telanjang',
  'toket', 'kontol', 'mesum', 'hubad', 'pokpok', 'chut', 'lund', 'randi', 'gaand', 'nangi', 'セックス', 'エロ', 'エッチ', 'おっぱい',
  '裸体', '自慰', '偷拍', '섹스', '야한', 'เซ็กซ์', 'โป๊', 'คลิปหลุด',
]

/** Adult performers' stage names, matched as names written together ("riley reid" -> "rileyreid"). */
export const NAMES: string[] = [
  'rileyreid', 'miakhalifa', 'sashagrey', 'lanarhoades', 'johnnysins', 'abelladanger', 'alexistexas', 'roccosiffredi',
  'jennajameson', 'asaakira', 'toriblack', 'evaelfie', 'miamalkova', 'adrianachechik', 'valentinanappi', 'dillionharper',
  'lenatheplug', 'gabbiecarter', 'elsajean', 'evalovia', 'keiranlee', 'jamesdeen', 'manuelferrara', 'nachovidal', 'ronjeremy',
  'maitlandward', 'kendralust', 'brandilove', 'alexisfawx', 'madisonivy', 'miamelano', 'kaliroses', 'brandibae',
  'cheriedeville', 'xevbellringer', 'janicegriffith', 'avaaddams', 'leahgotti', 'corychase', 'kimmygranger', 'baileybrooke',
  'hollyhendrix', 'derrickpierce', 'markusdupree', 'erikeverhard', 'princeyahshua', 'shanediesel', 'jessicajaymes',
  'nicoleaniston', 'lexsteele', 'jessarhodes', 'giapaige', 'adriarae', 'ellaknox', 'lelastar',
  'lenapaul', 'violetmyers', 'angelawhitexxx', 'emilywillisxxx', 'lisaannxxx', 'sophiedee', 'aidenashley', 'blakeblossom',
  'skybri', 'bonnieblue', 'lilyphillips', 'elizaibarra', 'kenziereeves',
  'lexilore', 'vinaskyy', 'veronicaleal', 'piperperri', 'ashlynnbrooke', 'brookebanner', 'kaydenkross',
  'remylacroix', 'yuamikami', 'eimifukada', 'tsukasaaoi', 'soraaoi', 'hitomitanaka',
]

/**
 * Allowed even with a word above: recovery and help, and SFW uses of "porn". A match here stops
 * steps 3 and 5 (words), not 1, 2 or 4 (a known adult site or an adult label).
 */
export const ALLOW: string[] = [
  'quitporn', 'quittingporn', 'stopporn', 'stopwatchingporn', 'stoppingporn', 'pornaddiction', 'pornaddict', 'pornaddicts',
  'pornrecovery', 'pornfree', 'nofap', 'nofapchallenge', 'yourbrainonporn', 'fightthenewdrug', 'rebootnation', 'pornblocker',
  'blockporn', 'pornfilter', 'overcomeporn', 'overcomingporn', 'escapingporn', 'beatporn', 'pornographyaddiction',
  'sexaddiction', 'sexaddict', 'sexeducation', 'sexualhealth', 'sexualassault', 'pornograffitti', 'ポルノグラフィティ',
  'covenanteyes',
]

/** Hosts never blocked by words (recovery sites and the like); a listed adult domain still is. */
const ALLOW_HOSTS = ['yourbrainonporn.com', 'fightthenewdrug.org', 'nofap.com', 'rebootnation.org', 'covenanteyes.com', 'gatekeeper-ten-mocha.vercel.app']

/** The SFW "…porn" communities and their kin: EarthPorn, FoodPorn, CabinPorn… */
const SFW_PORN = /^(earth|city|space|food|cabin|history|map|architecture|infrastructure|machine|sky|water|village|room|animal|botanical|design|exposure|house|destruction|abandoned|ad|geology|military|book|culinary|ruin|ruins|gear|car|wood|art|beach|lake|winter|autumn|desert|fire|ocean|weather|aerial|bridge|skyscraper|travel|data|instrument|movie|album|comic|uniform|cozy|organization|cable|setup|battlestation|nature|flower|tree|mushroom|insect|bird|mineral|fossil|lego|sneaker|watch|knife|gun|tool|bike|boat|train|plane|rocket|ship|tank|weapon|dessert|coffee|tea|beer|wine|cocktail|bread|pizza|burger|sushi|ramen|cheese|meat|bacon|steak|cake|chocolate|garden|plant|succulent|terrarium|aquarium|interior|kitchen|bathroom|bedroom|office|desk|cat|dog|puppy|kitten)porn$/

// ---- Matching ----------------------------------------------------------------------------------

/** Scripts written without spaces between words: their terms are matched inside text. */
const NO_SPACES = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}\p{Script=Hangul}]/u

const key = (s: string) => s.toLowerCase().normalize('NFD').replace(/(?<=\p{Script=Latin})\p{M}+/gu, '').normalize('NFC').replace(/[\s.-]+/g, '')

interface Lists {
  strong: Set<string>
  soft: Set<string>
  names: Set<string>
  allow: Set<string>
  /** Terms matched inside text (no-space scripts). */
  inside: { term: string; strong: boolean }[]
  host: string[]
  maxJoin: number
}
let lists: Lists | null = null
function L(): Lists {
  if (lists) return lists
  const strong = new Set<string>()
  const soft = new Set<string>()
  const inside: Lists['inside'] = []
  for (const w of STRONG) (NO_SPACES.test(w) ? inside.push({ term: key(w), strong: true }) : strong.add(key(w)))
  for (const w of SOFT) (NO_SPACES.test(w) ? inside.push({ term: key(w), strong: false }) : soft.add(key(w)))
  for (const w of strong) soft.delete(w)
  lists = { strong, soft, names: new Set(NAMES.map(key)), allow: new Set(ALLOW.map(key)), inside, host: HOST.map((h) => h.toLowerCase()), maxJoin: 3 }
  return lists
}

/** Words of a text, lowercased, accents off Latin letters (pornô -> porno). */
export function words(text: string): string[] {
  const t = text.toLowerCase().normalize('NFD').replace(/(?<=\p{Script=Latin})\p{M}+/gu, '').normalize('NFC')
  return t.match(/[\p{L}\p{M}\p{N}]+/gu) ?? []
}

export interface Scan {
  strong: Set<string>
  soft: Set<string>
  /** An allowed phrase was there (recovery, SFW "…porn"). */
  allowed: boolean
}

/** Which listed words are in a text: single words and up to three words written together. */
export function scan(text: string): Scan {
  const l = L()
  const out: Scan = { strong: new Set(), soft: new Set(), allowed: false }
  if (!text) return out
  const ws = words(text)
  for (let i = 0; i < ws.length; i++) {
    let joined = ''
    for (let n = 0; n < l.maxJoin && i + n < ws.length; n++) {
      joined += ws[i + n]
      if (l.allow.has(joined) || (n === 0 && SFW_PORN.test(joined))) out.allowed = true
      if (l.strong.has(joined) || l.names.has(joined)) out.strong.add(joined)
      else if (n === 0 && l.soft.has(joined)) out.soft.add(joined)
      // One word with an adult word inside it, like "pornvideos" or "freexxx" (not "earthporn").
      if (n === 0 && joined.length > 4 && !SFW_PORN.test(joined)) {
        for (const h of ['porn', 'xxx', 'hentai', 'xvideo', 'xnxx', 'xhamster', 'pornhub', 'onlyfans', 'chaturbate', 'blowjob', 'creampie', 'gangbang', 'bukkake', 'cumshot', 'milfs', 'nudes', 'sextape']) {
          if (joined !== h && joined.includes(h) && !l.allow.has(joined)) out.strong.add(h)
        }
      }
    }
  }
  const flat = key(text)
  for (const { term, strong } of l.inside) if (flat.includes(term)) (strong ? out.strong : out.soft).add(term)
  // "ポルノグラフィティ" (the band) contains "ポルノ".
  if (out.strong.has('ポルノ') && flat.includes('ポルノグラフィティ')) out.strong.delete('ポルノ')
  return out
}

/** The listed adult domain this host is, or is under. */
let domains: Set<string> | null = null
export function adultDomain(host: string): string | null {
  domains ??= new Set([...LISTED, ...EXTRA_DOMAINS])
  let h = host.toLowerCase().replace(/^www\./, '').replace(/\.$/, '')
  while (h.includes('.')) {
    if (domains.has(h)) return h
    h = h.slice(h.indexOf('.') + 1)
  }
  return null
}

/** A HOST term inside a host name, unless it is part of a harmless name. */
export function adultHostTerm(host: string): string | null {
  const h = host.toLowerCase()
  if (ALLOW_HOSTS.some((a) => h === a || h.endsWith('.' + a))) return null
  for (const t of L().host) {
    if (!h.includes(t)) continue
    if ((HOST_EXCEPT[t] ?? []).some((x) => h.includes(x))) continue
    if (t === 'porn' && h.split(/[.-]/).some((p) => SFW_PORN.test(p) || L().allow.has(p))) continue
    return t
  }
  // "sex" is inside Sussex, Essex, unisex, sextant…: only as its own part or at the start of one.
  for (const part of h.split('.').slice(0, -1)) {
    for (const piece of part.split('-')) {
      if (/^(sex|sexy|sexo|sexe|seks|secks)(?!ual|ism|ist|ton|tant|tet|agen|tuple|ta|to|tile)/.test(piece) || /(sex|seks)(cam|chat|video|vid|movie|tube|tape|doll|toy|shop|stories|story|game|pics|clips)/.test(piece)) {
        if (!/(essex|sussex|wessex|unisex|middlesex)/.test(piece)) return 'sex'
      }
    }
  }
  return null
}

export type AdultWhy = 'site' | 'name' | 'address' | 'title' | 'label' | 'page' | 'reddit'

export interface AdultInput {
  url: string
  title?: string
  /** Visible text of the page (content script). */
  text?: string
  /** The page labels itself adult (RTA label, rating=adult/mature). */
  labeled?: boolean
  /** Reddit: the post you're reading is marked NSFW. */
  nsfw?: boolean
}

export interface AdultVerdict {
  block: boolean
  why?: AdultWhy
  /** The word or site that decided it, for the block page. */
  term?: string
}

const SEARCH_HOSTS = /(^|\.)(google\.[a-z.]+|bing\.com|duckduckgo\.com|search\.yahoo\.com|yandex\.[a-z]+|search\.brave\.com|ecosia\.org|startpage\.com|baidu\.com|naver\.com)$/

export function adultVerdict(input: AdultInput): AdultVerdict {
  let u: URL
  try {
    u = new URL(input.url)
  } catch {
    return { block: false }
  }
  if (!/^https?:$/.test(u.protocol)) return { block: false }
  const host = u.hostname.toLowerCase()
  if (ALLOW_HOSTS.some((a) => host === a || host.endsWith('.' + a))) return { block: false }
  const site = adultDomain(host)
  if (site) return { block: true, why: 'site', term: site }
  const ht = adultHostTerm(host)
  if (ht) return { block: true, why: 'name', term: ht }
  if (input.labeled) return { block: true, why: 'label' }
  if (input.nsfw) return { block: true, why: 'reddit' }

  let path = ''
  try {
    path = decodeURIComponent(u.pathname + ' ' + u.search.replace(/\+/g, ' '))
  } catch {
    path = u.pathname + ' ' + u.search
  }
  // Search results: only the query counts (result pages are full of other words).
  const addr = scan(path)
  const title = scan(input.title ?? '')
  const allowed = addr.allowed || title.allowed
  if (!allowed) {
    const a = [...addr.strong][0]
    if (a) return { block: true, why: 'address', term: a }
    const t = [...title.strong][0]
    if (t) return { block: true, why: 'title', term: t }
    if (title.soft.size >= 2) return { block: true, why: 'title', term: [...title.soft].slice(0, 2).join(' + ') }
    if (addr.soft.size >= 3) return { block: true, why: 'address', term: [...addr.soft].slice(0, 3).join(' + ') }
  }
  if (input.text && !SEARCH_HOSTS.test(host)) {
    const p = scan(input.text)
    if (!p.allowed || p.strong.size >= 4) {
      const s = p.strong.size
      const m = p.soft.size
      if (s >= 4 || (s >= 2 && m >= 5) || m >= 10) return { block: true, why: 'page', term: [...p.strong, ...p.soft].slice(0, 3).join(', ') }
    }
  }
  return { block: false }
}

// ---- SafeSearch --------------------------------------------------------------------------------

/** The same search with SafeSearch forced on, or null when it already is (or isn't a search). */
export function safeSearchUrl(url: string): string | null {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return null
  }
  const h = u.hostname.toLowerCase()
  const set = (k: string, v: string) => (u.searchParams.get(k) === v ? false : (u.searchParams.set(k, v), true))
  let changed = false
  if (/(^|\.)google\.[a-z.]+$/.test(h) && /^\/(search|webhp|images|$)/.test(u.pathname) && (u.searchParams.has('q') || u.pathname.startsWith('/search'))) changed = set('safe', 'active')
  else if (/(^|\.)bing\.com$/.test(h) && /^\/(search|images|videos)/.test(u.pathname)) changed = set('adlt', 'strict')
  else if (/(^|\.)duckduckgo\.com$/.test(h) && u.searchParams.has('q')) changed = set('kp', '1')
  else if (/^search\.yahoo\.com$/.test(h) || (/(^|\.)yahoo\.com$/.test(h) && u.pathname.startsWith('/search'))) changed = set('vm', 'r')
  else if (/^search\.brave\.com$/.test(h) && u.searchParams.has('q')) changed = set('safesearch', 'strict')
  else if (/(^|\.)yandex\.[a-z]+$/.test(h) && u.pathname.startsWith('/search')) changed = set('family', 'yes')
  else if (/(^|\.)startpage\.com$/.test(h) && /search/.test(u.pathname)) changed = set('qadf', 'heavy')
  else if (/(^|\.)ecosia\.org$/.test(h) && u.pathname.startsWith('/search')) changed = set('sfs', 'true')
  return changed ? u.toString() : null
}

/** settings.distractions.adult: off unless switched on. */
export interface AdultSettings {
  on?: boolean
  safeSearch?: boolean
  redditNsfw?: boolean
}
export const adultOn = (d: { adult?: AdultSettings } | null | undefined) => d?.adult?.on === true
export const adultPart = (d: { adult?: AdultSettings } | null | undefined, k: 'safeSearch' | 'redditNsfw') => adultOn(d) && d?.adult?.[k] !== false

/** What the Android app needs to block adult sites the same way (tools/adult/phone-asset.mjs writes it out). */
export function phoneAdultLists() {
  return {
    domains: [...new Set([...LISTED, ...EXTRA_DOMAINS])].sort(),
    hostTerms: HOST,
    hostExcept: HOST_EXCEPT,
    allowHosts: ALLOW_HOSTS,
    /** Words that make a search adult on their own. */
    strong: STRONG.filter((w) => !/\s/.test(w)).map((w) => w.toLowerCase()),
  }
}
