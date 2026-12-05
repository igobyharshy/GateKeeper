/**
 * Export and import of browser profiles (block sets): Gatekeeper's own file, and Dawdle Block's
 * save file ("Dawdle_block_save_….json", from its Options › Export), so a Dawdle list moves over
 * as it is: YouTube channels by their UC… id (with the name as a fallback), categories, URLs.
 */
import type { BlockSet, BlockSetConfig } from './model'
import { DEFAULT_BLOCK_CONFIG, normalizeBlockConfig } from './model'
import { sameRule, type Rule } from './rules'

export const FILE_KIND = 'gatekeeper-browser-profiles'

export interface ProfileFile {
  kind: typeof FILE_KIND
  version: 1
  exportedAt: string
  profiles: { name: string; enabled: boolean; config: BlockSetConfig }[]
}

export interface ImportedProfile {
  name: string
  enabled: boolean
  config: BlockSetConfig
}

export interface ParsedImport {
  source: 'gatekeeper' | 'dawdle'
  profiles: ImportedProfile[]
  /** Things in the file that couldn't be turned into rules, in words. */
  skipped: string[]
}

export function exportProfiles(sets: Pick<BlockSet, 'name' | 'enabled' | 'config'>[], now = new Date()): ProfileFile {
  return {
    kind: FILE_KIND,
    version: 1,
    exportedAt: now.toISOString(),
    profiles: sets.map((s) => ({ name: s.name, enabled: s.enabled, config: normalizeBlockConfig(s.config) })),
  }
}

/** "Blocking - YouTube rabbit holes.gatekeeper.json" */
export function exportFileName(name: string): string {
  const clean = name.replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/\s+/g, ' ').trim() || 'Profiles'
  return `Blocking - ${clean}.gatekeeper.json`
}

const RULE_FIELDS = new Set(['app', 'title', 'domain', 'url', 'page', 'ytChannel', 'ytCategory', 'reddit', 'any'])
const RULE_OPS = new Set(['contains', 'equals', 'prefix', 'suffix', 'regex'])

function cleanRules(list: unknown): Rule[] {
  if (!Array.isArray(list)) return []
  const out: Rule[] = []
  for (const r of list as Rule[]) {
    if (!r || typeof r.value !== 'string' || !r.value.trim() || !RULE_FIELDS.has(r.field) || !RULE_OPS.has(r.op)) continue
    const and = Array.isArray(r.and) ? r.and.filter((c) => c && typeof c.value === 'string' && c.value.trim() && RULE_FIELDS.has(c.field) && RULE_OPS.has(c.op)) : []
    const rule: Rule = { field: r.field, op: r.op, value: r.value.trim(), ...(and.length ? { and } : {}), ...(typeof r.label === 'string' && r.label.trim() ? { label: r.label.trim() } : {}) }
    if (!out.some((x) => sameRule(x, rule))) out.push(rule)
  }
  return out
}

// Dawdle Block -------------------------------------------------------------------------------

interface DawdleItem {
  type: string
  value: string | { name?: string; id?: string | number }
}

interface DawdleSet {
  name?: string
  requireActive?: boolean
  timeAllowed?: number
  resetTime?: number
  activeDays?: boolean[]
  activeTime?: { from?: number; to?: number }
  blacklist?: DawdleItem[]
  whitelist?: DawdleItem[]
}

const withScheme = (v: string) => (/^[a-z][a-z0-9+.-]*:\/\//i.test(v) ? v : `https://${v}`)

/** One Dawdle list item as a Gatekeeper rule. Dawdle matches URLs without "https://". */
function dawdleRule(it: DawdleItem): Rule | string {
  const v = it.value
  if (it.type === 'ytChannel' && v && typeof v === 'object') {
    const id = String(v.id ?? '').trim()
    const name = String(v.name ?? '').trim()
    if (!id && !name) return 'a YouTube channel without a name'
    return { field: 'ytChannel', op: 'equals', value: id || name, ...(name && id ? { label: name } : {}) }
  }
  if (it.type === 'ytCategory' && v && typeof v === 'object') {
    const name = String(v.name ?? '').trim()
    return name ? { field: 'ytCategory', op: 'equals', value: name } : `YouTube category ${v.id}`
  }
  if (typeof v !== 'string' || !v.trim()) return `an empty ${it.type} rule`
  const s = v.trim()
  switch (it.type) {
    case 'urlEquals': return { field: 'url', op: 'equals', value: withScheme(s) }
    case 'urlPrefix': return { field: 'url', op: 'prefix', value: withScheme(s) }
    case 'urlSuffix': return { field: 'url', op: 'suffix', value: s }
    case 'urlContains': return { field: 'url', op: 'contains', value: s }
    // Dawdle tests regexes against the address without "https://"; let a leading ^ allow it.
    case 'urlRegexp': return { field: 'url', op: 'regex', value: s.startsWith('^') && !/^\^https?/i.test(s) ? `^(?:https?://)?${s.slice(1)}` : s }
    default: return `“${s}” (${it.type})`
  }
}

const msToMin = (ms: unknown, fallback: number) => (typeof ms === 'number' && isFinite(ms) ? Math.round(ms / 60_000) % 1440 : fallback)

function fromDawdle(set: DawdleSet, skipped: string[]): ImportedProfile {
  const list = (items: DawdleItem[] | undefined) => {
    const out: Rule[] = []
    for (const it of items ?? []) {
      const r = dawdleRule(it)
      if (typeof r === 'string') skipped.push(r)
      else if (!out.some((x) => sameRule(x, r))) out.push(r)
    }
    return out
  }
  // Dawdle's days start on Sunday (JavaScript's getDay), Gatekeeper's on Monday.
  const d = set.activeDays?.length === 7 ? set.activeDays : DEFAULT_BLOCK_CONFIG.days
  const allowMs = typeof set.timeAllowed === 'number' ? set.timeAllowed : 0
  return {
    name: (set.name ?? '').trim() || 'From Dawdle Block',
    enabled: true,
    config: {
      days: [1, 2, 3, 4, 5, 6, 0].map((i) => !!d[i]),
      from: msToMin(set.activeTime?.from, 0),
      to: msToMin(set.activeTime?.to, 0),
      allowanceMinutes: Math.max(0, Math.min(1440, Math.round(allowMs / 60_000))),
      resetMinute: msToMin(set.resetTime, 0),
      activeOnly: !!set.requireActive,
      block: list(set.blacklist),
      allow: list(set.whitelist),
    },
  }
}

/** Reads a Gatekeeper export or a Dawdle Block save file. Throws with a readable message. */
export function parseImport(text: string): ParsedImport {
  let data: any
  try {
    data = JSON.parse(text.replace(/^﻿/, ''))
  } catch {
    throw new Error("That file isn't a Gatekeeper or Dawdle Block export (it isn't JSON).")
  }
  if (data?.kind === FILE_KIND && Array.isArray(data.profiles)) {
    const profiles = data.profiles.map((p: any): ImportedProfile => {
      const c = normalizeBlockConfig(p?.config)
      return { name: String(p?.name ?? '').trim() || 'Imported profile', enabled: p?.enabled !== false, config: { ...c, block: cleanRules(c.block), allow: cleanRules(c.allow) } }
    })
    return { source: 'gatekeeper', profiles, skipped: [] }
  }
  if (data?.blocksetDatas && typeof data.blocksetDatas === 'object') {
    const skipped: string[] = []
    const sets = Object.values(data.blocksetDatas as Record<string, DawdleSet>)
    return { source: 'dawdle', profiles: sets.map((s) => fromDawdle(s, skipped)), skipped }
  }
  throw new Error("That file isn't a Gatekeeper or Dawdle Block export.")
}

/** Adds the imported rules to a profile's lists, skipping ones it already has. */
export function mergeRules(into: BlockSetConfig, from: Pick<BlockSetConfig, 'block' | 'allow'>): { config: BlockSetConfig; addedBlock: number; addedAllow: number } {
  const add = (have: Rule[], more: Rule[]) => {
    const out = [...have]
    for (const r of more) if (!out.some((x) => sameRule(x, r))) out.push(r)
    return out
  }
  const block = add(into.block, from.block)
  const allow = add(into.allow, from.allow)
  return { config: { ...into, block, allow }, addedBlock: block.length - into.block.length, addedAllow: allow.length - into.allow.length }
}
