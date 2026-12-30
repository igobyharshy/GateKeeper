import { adultVerdict } from './adult'

/**
 * Rule matching shared by the web app (categories), the browser extension (block sets) and,
 * in Kotlin form, the Android app. A rule is one condition plus optional "and" conditions:
 * the meta-level AND ("site contains pinterest" AND "page contains anime").
 */

export type Field =
  | 'app' // package name, exe or app name
  | 'title' // window / tab / page title
  | 'domain'
  | 'url'
  | 'page' // page text the extension reads: title, headings, search box, description
  | 'ytChannel' // YouTube channel name or handle (read from the page)
  | 'ytCategory' // YouTube video category, e.g. "Gaming"
  | 'reddit' // Reddit community or user: "r/AskReddit", "u/spez"
  | 'adult' // built-in: a known adult site, or explicit words in the address or title (shared/adult.ts)
  | 'any' // any of the above (not adult)

export type Op = 'contains' | 'equals' | 'prefix' | 'suffix' | 'regex'

export interface Cond {
  field: Field
  op: Op
  value: string
}

export interface Rule extends Cond {
  /** Extra conditions that must all match too (meta-level blocking). */
  and?: Cond[]
  /** What to call it, when the value alone says little (a channel's name for its @handle). */
  label?: string
  /** Adult content: what you said isn't adult (sites, apps or titles, lower case). */
  except?: string[]
}

/** Something to test: an app session, a window, a tab. Missing fields never match. */
export interface Subject {
  app?: string | null
  appName?: string | null
  /** Other names the app answers to: a renamed Windows exe's original file name (App rules match these too). */
  aka?: string[] | null
  title?: string | null
  domain?: string | null
  url?: string | null
  page?: string | null
  ytChannel?: string | null
  ytCategory?: string | null
  /** Reddit: the community and user a post or page belongs to, one per line ("r/x", "u/y"). */
  reddit?: string | null
}

export const FIELD_LABELS: Record<Field, string> = {
  app: 'App',
  title: 'Title',
  domain: 'Site',
  url: 'URL',
  page: 'Page text',
  ytChannel: 'YouTube channel',
  ytCategory: 'YouTube category',
  reddit: 'Subreddit',
  adult: 'Adult content',
  any: 'Anything',
}

export const OP_LABELS: Record<Op, string> = {
  contains: 'contains',
  equals: 'is',
  prefix: 'starts with',
  suffix: 'ends with',
  regex: 'matches regex',
}

const regexCache = new Map<string, RegExp | null>()

function regex(source: string): RegExp | null {
  if (regexCache.has(source)) return regexCache.get(source) ?? null
  let re: RegExp | null = null
  try {
    re = new RegExp(source, 'i')
  } catch {
    re = null
  }
  regexCache.set(source, re)
  return re
}

export function isValidRegex(source: string): boolean {
  return regex(source) !== null
}

function values(s: Subject, field: Field): string[] {
  const pick = (...v: (string | null | undefined)[]) => v.filter((x): x is string => !!x)
  switch (field) {
    case 'app': return pick(s.app, s.appName, ...(s.aka ?? []))
    case 'title': return pick(s.title)
    case 'domain': return pick(s.domain)
    case 'url': return pick(s.url)
    case 'page': return pick(s.page, s.title)
    // The extension sends every name a channel goes by, one per line (name, @handle, UC… id).
    // "@AsmonTV" and "AsmonTV" both match the handle.
    case 'ytChannel': {
      const lines = (s.ytChannel ?? '').split('\n').map((x) => x.trim()).filter(Boolean)
      return pick(...lines, ...lines.filter((x) => x.startsWith('@')).map((x) => x.slice(1)), s.ytChannel)
    }
    case 'ytCategory': return pick(s.ytCategory)
    case 'reddit': return redditValues(s)
    case 'any': return pick(s.app, s.appName, ...(s.aka ?? []), s.title, s.domain, s.url, s.page, s.ytChannel, s.ytCategory, ...redditValues(s))
    default: return [] // 'adult' is decided by adultHit; an unknown kind matches nothing
  }
}

/**
 * "r/AskReddit" and "u/spez", from what the extension read off a post and from the address itself
 * (/r/AskReddit/…, /user/spez/), so a Reddit rule also covers visiting that community or profile.
 * "AskReddit" alone matches too, like a YouTube handle without its "@".
 */
function redditValues(s: Subject): string[] {
  const lines = (s.reddit ?? '').split('\n').map((x) => x.trim()).filter(Boolean)
  lines.push(...redditOf(s.url ?? ''))
  const norm = [...new Set(lines.map(normReddit).filter(Boolean))]
  return [...norm, ...norm.filter((x) => /^[ru]\//.test(x)).map((x) => x.slice(2))]
}

/** "/r/x", "R/x", "reddit.com/u/x", "user/x" -> "r/x" / "u/x"; anything else as typed. */
export function normReddit(v: string): string {
  const t = v.trim().replace(/^https?:\/\/[^/]*reddit\.com/i, '').replace(/^\/+|\/+$/g, '')
  const m = t.match(/^(r|u|user)\/([\w-]+)$/i)
  if (!m) return t
  return `${m[1].toLowerCase() === 'r' ? 'r' : 'u'}/${m[2]}`
}

/** The community and/or user a reddit.com address is about. */
export function redditOf(url: string): string[] {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return []
  }
  if (!/(^|\.)reddit\.com$/i.test(u.hostname)) return []
  const m = u.pathname.match(/^\/(r|u|user)\/([\w-]+)/i)
  if (!m || /^(popular|all)$/i.test(m[2]) && m[1].toLowerCase() === 'r') return []
  return [`${m[1].toLowerCase() === 'r' ? 'r' : 'u'}/${m[2]}`]
}

export function testCond(c: Cond, s: Subject): boolean {
  if (c.field === 'adult') return adultHit(s)
  const needle = c.field === 'reddit' && c.op !== 'regex' ? normReddit(c.value) : c.value.trim()
  if (!needle) return false
  const hay = values(s, c.field)
  if (hay.length === 0) return false
  if (c.op === 'regex') {
    const re = regex(needle)
    return !!re && hay.some((h) => re.test(h))
  }
  const n = needle.toLowerCase()
  return hay.some((raw) => {
    const h = raw.toLowerCase()
    switch (c.op) {
      case 'contains': return h.includes(n)
      case 'equals': return h === n
      case 'prefix': return h.startsWith(n)
      case 'suffix': return h.endsWith(n)
      default: return false
    }
  })
}

export function ruleMatches(r: Rule, s: Subject): boolean {
  if (r.field === 'adult' && notAdult(r, s)) return false
  return (testCond(r, s) || channelByName(r, s)) && (r.and ?? []).every((c) => testCond(c, s))
}

// ---- Adult content -----------------------------------------------------------------------------

/**
 * The built-in "Adult content" rule: the same detector as Block adult content (shared/adult.ts),
 * run here on what was tracked: the site (a known adult site, or an adult word in its name), and
 * explicit words in the address or the title. Conservative: one mild word is never enough. It runs
 * where the rule is checked (this device, or your account's own server function for partners);
 * nothing is sent anywhere else.
 */
export function adultHit(s: Subject): boolean {
  const url = /^https?:\/\//i.test(s.url ?? '') ? s.url! : s.domain ? `https://${s.domain}/` : 'https://app.invalid/'
  return adultVerdict({ url, title: s.title ?? s.appName ?? '' }).block
}

/** What "This isn't adult" remembers for a moment: its site, else its app, else its title. */
export function adultKey(s: Subject): string {
  return (s.domain?.replace(/^www\./, '') || s.app || s.title || '').trim().toLowerCase()
}

function notAdult(r: Rule, s: Subject): boolean {
  if (!r.except?.length) return false
  const keys = [s.domain?.replace(/^www\./, ''), s.app, s.appName, s.title].filter(Boolean).map((x) => x!.trim().toLowerCase())
  // A site you cleared covers its subdomains too.
  return r.except.some((e) => keys.includes(e) || (!!s.domain && s.domain.toLowerCase().endsWith('.' + e)))
}

/** The value an Adult content rule stores (rules need one). */
export const ADULT_RULE: Rule = { field: 'adult', op: 'equals', value: 'detected' }

/**
 * "YouTube channel is UC… (Asmongold TV)": YouTube doesn't always show a channel's UC… id or
 * @handle on the page (after moving from video to video), but always its name, so a channel rule
 * with a name also matches by that name.
 */
function channelByName(r: Rule, s: Subject): boolean {
  return r.field === 'ytChannel' && r.op === 'equals' && !!r.label && r.label.trim() !== r.value.trim() && testCond({ field: 'ytChannel', op: 'equals', value: r.label }, s)
}

export function anyRuleMatches(rules: Rule[] | undefined, s: Subject): Rule | undefined {
  return (rules ?? []).find((r) => ruleMatches(r, s))
}

/**
 * How specific a rule is, so the most specific match wins: page text, titles, URLs and YouTube
 * details beat a whole site, which beats a whole app. Extra "and" conditions add to it.
 */
// Adult content sits between a whole site and a title: it beats "Site is reddit.com" but a rule
// you wrote for a title or channel still wins.
const FIELD_WEIGHT: Record<Field, number> = { app: 1, domain: 2, adult: 2.5, any: 3, title: 3, url: 3, page: 3, ytChannel: 3, ytCategory: 3, reddit: 3 }

export function specificity(r: Rule): number {
  return (FIELD_WEIGHT[r.field] ?? 0) * 10 + (r.op === 'equals' ? 2 : 0) + (r.and ?? []).length * 5
}

export function describeCond(c: Cond): string {
  return `${FIELD_LABELS[c.field]} ${OP_LABELS[c.op]} “${c.value}”`
}

export function describeRule(r: Rule): string {
  if (r.field === 'adult') return ['Adult content (built in)', ...(r.and ?? []).map(describeCond)].join(' and ')
  const first = r.label && r.label !== r.value ? `${FIELD_LABELS[r.field]} ${OP_LABELS[r.op]} “${r.label}” (${r.value})` : describeCond(r)
  return [first, ...(r.and ?? []).map(describeCond)].join(' and ')
}

/** Same rule, ignoring case, labels and the order of its "and" conditions. */
export function sameRule(a: Rule, b: Rule): boolean {
  const key = (c: Cond) => `${c.field}|${c.op}|${c.value.trim().toLowerCase()}`
  const ands = (r: Rule) => (r.and ?? []).map(key).sort().join(',')
  return key(a) === key(b) && ands(a) === ands(b)
}

/** "https://www.reddit.com/r/x" -> "reddit.com" */
/**
 * The site of an address. Like the phone app (Pages.kt), "www.", "m." and "mobile." are dropped,
 * so m.youtube.com in Firefox on a phone is youtube.com: the same rules block it, the same line counts it.
 */
export function domainOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^(www|m|mobile)\./, '')
  } catch {
    return ''
  }
}
