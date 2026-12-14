// Categories on a phone: the shapes the screens take (the pages build them from the store; the dev
// pages from fake data) and the words for rules.
import type { Field, Op, Rule } from '../../../../shared/rules'
import type { IconName } from '../../ui/Icon'

export const NEW = 'new'

/** One category in the list, in tree order. */
export interface CatRow {
  id: string
  name: string
  parentId: string | null
  depth: number
  color: string
  /** Its feeling ("Bad"), and the category it takes it from when it has none of its own. */
  feeling: string
  inheritedFrom?: string
  /** Seconds in the last 7 days, with what's inside it; null while usage loads. */
  seconds: number | null
}

export interface NotSortedSummary { seconds: number | null; feeling: string }

/** "Where would this go?": the category that wins (and its rule), and the others that also match. */
export interface TestResult {
  winner: { id: string; path: string; rule: string; feeling: string; color: string
    /** The built-in Adult content rule decided: say it isn't (the category remembers). */
    notAdult?: () => void } | null
  others: { path: string; rule: string; why: string }[]
}

/** A category being edited. id null: new, not saved yet. */
export interface CatDraft { id: string | null; name: string; rating: number | null; color: string; parentId: string | null; rules: Rule[] }

/** A category to pick (Inside, Move to…, Put … in). */
export interface CatOption { id: string; label: string; depth: number; color: string; feeling: string }

/** What lands in a category, or what's not sorted. */
export interface ItemRow {
  key: string
  label: string
  /** Its address or app id; "YouTube channel". */
  sub?: string
  icon: IconName
  seconds: number
  /** A YouTube channel inside a site: listed under it. */
  nested?: boolean
  /** Pages inside it (YouTube, Reddit, X), shown when the row opens. */
  detail?: React.ReactNode
  detailLabel?: string
}

/** Kinds of rule offered on a phone, most used first. */
export const KINDS: Field[] = ['any', 'app', 'domain', 'title', 'url', 'ytChannel', 'ytCategory', 'reddit', 'adult']
export const OPS: Op[] = ['equals', 'contains', 'prefix', 'suffix', 'regex']
/** A new rule's match: apps and sites are matched whole, the rest by a word in them. */
export const defaultOp = (f: Field): Op => (f === 'domain' || f === 'app' ? 'equals' : 'contains')

export function placeholder(f: Field): string {
  switch (f) {
    case 'domain': return 'example.com'
    case 'url': return 'youtube.com/shorts'
    case 'app': return 'com.example.app or Example.exe'
    case 'title': return 'podcast'
    case 'ytChannel': return '@handle'
    case 'ytCategory': return 'Gaming'
    case 'reddit': return 'r/AskReddit'
    case 'adult': return ''
    default: return 'A word or name'
  }
}
