/**
 * Strict Mode per computer (strict_computers): what a locked computer does with a sync. Like a locked
 * phone (app/.../cloud/LockedMerge.kt), it takes anything that adds blocking and nothing that takes
 * blocking away, so a change made on another device can't loosen it. The Windows app and the
 * extension keep this held copy on disk until the computer is unlocked. Pure logic, unit tested.
 *
 * "Stricter", as the rule engine reads a profile:
 *  - Block rules only block more when there are more of them: the held profile keeps all it had and
 *    gains every new one. Allow rules and allow-only lists turn that round: fewer is stricter.
 *  - Days and hours: the account's change is taken when it covers at least the same time.
 *  - A daily allowance or a count limit (opens, Reels, posts, scrolls) is stricter when smaller; none is loosest.
 *  - Turned off, put away, deleted or moved to other devices elsewhere: still on here.
 */
import { strictLocked, type BlockSet, type BlockSetConfig, type PhoneExtras, type StrictSettings } from './model'
import type { Rule } from './rules'
import { activeQuick, addQuick, type QuickBlock } from './quickBlocks'
import type { Distractions } from './declutter'

/** One computer's Strict Mode, as strict_computers holds it. */
export interface StrictComputerRow { device_id: string; strict: StrictSettings | null }

/** What a locked computer enforces until it is unlocked. */
export interface Held { sets: BlockSet[]; quick: QuickBlock[]; distractions: Distractions }

/**
 * This computer's Strict Mode: its own row ([machine] is the Windows PC, or the browser when it isn't on one).
 * The old account-wide one (settings.strict) still counts wherever it is on, so it never ends early.
 */
export function computerLocked(rows: StrictComputerRow[] | null | undefined, machine: string | null | undefined, account?: StrictSettings | null, now = new Date()): boolean {
  if (strictLocked(account, now)) return true
  const own = machine ? (rows ?? []).find((r) => r.device_id === machine)?.strict : null
  return strictLocked(own, now)
}

const active = (b: BlockSet) => b.enabled && !b.config?.archived
const key = (r: Rule) => JSON.stringify([r.field, r.op, (r.value ?? '').toLowerCase(), r.and ?? null, r.except ?? null])
const union = (a: Rule[] = [], b: Rule[] = []) => { const seen = new Set(a.map(key)); return [...a, ...b.filter((r) => !seen.has(key(r)))] }
const both = (a: Rule[] = [], b: Rule[] = []) => { const keep = new Set(b.map(key)); return a.filter((r) => keep.has(key(r))) }
/** The smaller limit; 0 (or none) is no limit at all. */
const limit = (a = 0, b = 0) => (a > 0 && b > 0 ? Math.min(a, b) : a > 0 ? a : b > 0 ? b : 0)
const allDay = (c: BlockSetConfig) => c.from === c.to

/** The account's hours when they block at least where the held ones do; the held ones otherwise. */
function hours(o: BlockSetConfig, p: BlockSetConfig): Pick<BlockSetConfig, 'days' | 'from' | 'to'> {
  const daysCover = o.days.every((d, i) => !d || p.days[i])
  const timeCovers = allDay(p) || (p.from === o.from && p.to === o.to)
  return daysCover && timeCovers ? { days: p.days, from: p.from, to: p.to } : { days: o.days, from: o.from, to: o.to }
}

function extras(o: PhoneExtras | undefined, p: PhoneExtras | undefined): PhoneExtras | undefined {
  if (!o && !p) return undefined
  const a = o ?? {}, b = p ?? {}
  const out: PhoneExtras = {
    ...b,
    sections: [...new Set([...(b.sections ?? []), ...(a.sections ?? [])])],
    allSites: !!(a.allSites || b.allSites) || undefined,
    opens: limit(a.opens, b.opens) || undefined,
    reels: limit(a.reels, b.reels) || undefined,
    posts: limit(a.posts, b.posts) || undefined,
    scrolls: limit(a.scrolls, b.scrolls) || undefined,
  }
  if (!out.sections?.length) delete out.sections
  for (const k of ['allSites', 'opens', 'reels', 'posts', 'scrolls'] as const) if (out[k] === undefined) delete out[k]
  return out
}

/** [o] is what this computer enforces now, [p] what the account says: one that blocks at least as much as both. */
function tighten(o: BlockSet, p: BlockSet): BlockSet {
  if (!active(o)) return p
  const oc = o.config, pc = p.config
  // Allow-only and blocking mean opposite things for the same list: a switch waits for the unlock.
  const allowOnly = !!oc.phone?.allowOnly
  if (allowOnly !== !!pc.phone?.allowOnly) return { ...o, name: p.name, position: p.position }
  const config: BlockSetConfig = {
    ...pc,
    ...hours(oc, pc),
    // A daily allowance of 0 blocks right away, so 0 on either side wins.
    allowanceMinutes: Math.min(oc.allowanceMinutes, pc.allowanceMinutes),
    resetMinute: oc.resetMinute,
    activeOnly: oc.activeOnly && pc.activeOnly,
    block: allowOnly ? both(pc.block, oc.block) : union(pc.block, oc.block),
    allow: both(pc.allow, oc.allow),
    phone: extras(oc.phone, pc.phone),
  }
  delete config.archived
  if (!config.phone) delete config.phone
  const out: BlockSet & { elsewhere?: boolean } = { ...p, enabled: true, config }
  delete out.elsewhere
  return out
}

/** The profiles this computer blocks with while locked: [held] as it was, tightened by the account's [fresh] copy. */
export function holdSets(held: BlockSet[], fresh: BlockSet[]): BlockSet[] {
  const old = new Map(held.map((b) => [b.id, b]))
  const ids = new Set(fresh.map((b) => b.id))
  const merged = fresh.map((p) => { const o = old.get(p.id); return o ? tighten(o, p) : p })
  // Deleted elsewhere: keeps blocking here while it was blocking.
  return [...merged, ...held.filter((b) => !ids.has(b.id) && active(b))]
}

/** Quick blocks: none taken away or shortened. */
export function holdQuick(held: QuickBlock[] | null | undefined, fresh: QuickBlock[] | null | undefined, now = Date.now()): QuickBlock[] {
  return activeQuick(held, now).reduce((list, q) => addQuick(list, q, now), activeQuick(fresh, now))
}

/** Hide distractions and Block adult content: nothing that was on is turned off. */
export function holdDistractions(held: Distractions | null | undefined, fresh: Distractions | null | undefined): Distractions {
  const out: Distractions = JSON.parse(JSON.stringify(fresh ?? {}))
  for (const [site, opts] of Object.entries(held ?? {}) as [keyof Distractions, Record<string, boolean> | undefined][]) {
    if (!opts || typeof opts !== 'object') continue
    const cur = { ...(out[site] ?? {}) }
    // A site is on unless it says on: false.
    if (opts.on !== false && cur.on === false) cur.on = true
    for (const [k, v] of Object.entries(opts)) if (v === true) cur[k] = true
    out[site] = cur
  }
  return out
}

/**
 * One step of a sync: locked, the held copy tightened by the account's (the first time, what it enforced
 * just before it locked); unlocked, the account's as it is and nothing held.
 */
export function nextHeld(locked: boolean, held: Held | null | undefined, before: Held, fresh: Held, now = Date.now()): Held | null {
  if (!locked) return null
  const base = held ?? before
  return { sets: holdSets(base.sets, fresh.sets), quick: holdQuick(base.quick, fresh.quick, now), distractions: holdDistractions(base.distractions, fresh.distractions) }
}
