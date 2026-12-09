// The phone Partners page's data, as pure functions: no React, no network. The database speaks in
// shares (one per direction); the page speaks in people.
import type { PartnerBlock, TheirAsk } from '../../asks'
import type { Scope } from '../../lens'
import { fullScope, levelOf, type Level, type Share } from '../../share'

/** One direction of a relationship: when it started and what the viewer sees. */
export interface Direction { id: string; since: string; scope: Scope }
/** One person, with either or both directions. */
export interface Person {
  id: string
  name: string
  /** They see my days (what I chose). */
  seesMe?: Direction
  /** I see their days (what they chose). */
  iSee?: Direction
}
/** A link I sent that nobody has used yet. */
export interface Waiting { id: string; dir: 'share' | 'ask'; code: string; at: string; scope?: Scope }
export type PersonAsk = TheirAsk & { personId: string }
export type PersonBlock = PartnerBlock & { personId: string }

/** What a link says about itself (share_peek). */
export interface PeekResult { kind: 'give' | 'ask'; from: string; mine: boolean; scope?: Partial<Scope> }

export const LINK_DAYS = 14
const DAY_MS = 86_400_000
const FALLBACK_NAME = 'Someone'

export const levelKey = (s: Partial<Scope>): Level | 'custom' => levelOf(fullScope(s)) ?? 'custom'

const nameKey = (name: string) => name.trim().toLowerCase()
const nameOf = (s: Share) => s.partner?.trim() || FALLBACK_NAME
const direction = (s: Share): Direction => ({ id: s.id, since: s.accepted_at ?? s.created_at, scope: fullScope(s.scope) })

/** Names that appear exactly once among these shares: only those can be matched across directions. */
function uniqueNames(shares: Share[]): Set<string> {
  const counts = new Map<string, number>()
  for (const s of shares) counts.set(nameKey(nameOf(s)), (counts.get(nameKey(nameOf(s))) ?? 0) + 1)
  return new Set([...counts].filter(([, n]) => n === 1).map(([k]) => k))
}

/**
 * Everyone I share with or see, one entry per person, by name (A to Z), people with an open ask
 * first. The database gives no partner id, so two directions are one person only when the name
 * matches and is unique in each direction; anything ambiguous stays two people, never a wrong merge.
 */
export function buildPeople(shares: Share[], asks: TheirAsk[], blocks: PartnerBlock[]): { people: Person[]; asks: PersonAsk[]; blocks: PersonBlock[] } {
  const active = shares.filter((s) => s.status === 'active')
  const seeingMe = active.filter((s) => s.role === 'owner')
  const seen = active.filter((s) => s.role === 'viewer')
  const uniqueSeeing = uniqueNames(seeingMe)
  const uniqueSeen = uniqueNames(seen)
  const matched = new Map(seen.map((s) => [nameKey(nameOf(s)), s]))

  const people: Person[] = []
  const merged = new Set<string>()
  for (const s of seeingMe) {
    const key = nameKey(nameOf(s))
    const other = uniqueSeeing.has(key) && uniqueSeen.has(key) ? matched.get(key) : undefined
    if (other) merged.add(other.id)
    people.push({ id: other?.id ?? s.id, name: nameOf(s), seesMe: direction(s), ...(other && { iSee: direction(other) }) })
  }
  for (const s of seen) if (!merged.has(s.id)) people.push({ id: s.id, name: nameOf(s), iSee: direction(s) })

  const attachedAsks = asks.flatMap((a) => {
    const owner = people.find((p) => p.iSee && nameKey(p.name) === nameKey(a.who))
    return owner ? [{ ...a, personId: owner.id }] : []
  })
  const attachedBlocks = blocks.flatMap((b) => {
    const owner = people.find((p) => p.iSee?.id === b.share)
    return owner ? [{ ...b, personId: owner.id }] : []
  })
  const asking = new Set(attachedAsks.map((a) => a.personId))
  people.sort((a, b) => Number(asking.has(b.id)) - Number(asking.has(a.id)) || a.name.localeCompare(b.name))
  return { people, asks: attachedAsks, blocks: attachedBlocks }
}

/** The person a share id belongs to, in either direction. */
export const findPerson = (people: Person[], shareId: string) => people.find((p) => p.seesMe?.id === shareId || p.iSee?.id === shareId)

/** Links I made that nobody has opened, newest first. */
export function buildWaiting(shares: Share[]): Waiting[] {
  return shares
    .filter((s) => s.status === 'pending' && s.mine && s.code)
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
    .map((s) => ({ id: s.id, dir: s.role === 'owner' ? 'share' : 'ask', code: s.code!, at: s.created_at, ...(s.role === 'owner' && { scope: fullScope(s.scope) }) }))
}

/** Whole days until a link ends (14 when new, never below 1: it's gone from the list once it has ended). */
export const daysLeft = (createdAt: string, now = Date.now()) => Math.max(1, Math.ceil((Date.parse(createdAt) + LINK_DAYS * DAY_MS - now) / DAY_MS))

/** "Just now", "4 min ago", "3 h ago", "Yesterday", "Tue". */
export function when(iso: string, now = Date.now()): string {
  const minutes = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000))
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes} min ago`
  if (minutes < 60 * 20) return `${Math.round(minutes / 60)} h ago`
  if (minutes < 60 * 40) return 'Yesterday'
  return new Date(iso).toLocaleDateString([], { weekday: 'short' })
}

export const sinceDate = (iso: string) => new Date(iso).toLocaleDateString([], { day: 'numeric', month: 'short' })

/** The code in what someone typed or pasted: a bare code or a link, in any case, with stray characters dropped. */
export function parseCode(typed: string): string {
  const last = typed.trim().split(/[?#]/)[0].replace(/\/+$/, '').split('/').pop() ?? ''
  return last.toUpperCase().replace(/[^A-Z0-9]/g, '')
}
/** Codes are 8 characters; the field checks itself once it has that many. */
export const CODE_LENGTH = 8

export const initial = (name: string) => (name.trim()[0] ?? '?').toUpperCase()

// Errors ---------------------------------------------------------------------------------------------

/** Server messages that already say what happened in plain words. Anything else is replaced. */
const PLAIN_ERRORS = new Set([
  'You already share with them',
  'You already see them',
  'Too many open invites. Cancel some first.',
])
const messageOf = (e: unknown) => (e instanceof Error ? e.message : typeof e === 'string' ? e : '')

/** What to tell someone: a plain server message as it is, else [fallback]. Raw errors ("Not found", "Failed to fetch") never reach the screen. */
export function friendlyError(e: unknown, fallback: string): string {
  const message = messageOf(e)
  return PLAIN_ERRORS.has(message) ? message : fallback
}

/** Why a code check failed: the link is dead (unknown, used or expired), or we couldn't reach the server. */
export const peekFailure = (e: unknown): 'dead' | 'network' => (messageOf(e) === 'This invite is no longer valid' ? 'dead' : 'network')

/** An answer that came too late: the ask had already been answered or had expired. */
export const askEnded = (e: unknown) => messageOf(e).startsWith('Already answered or too old')
