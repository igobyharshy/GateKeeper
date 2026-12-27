// Inside YouTube, Reddit and Twitter: Home and the other feeds, then channels / communities /
// accounts with their videos and posts. Shared by the reports and Categories.
import { useEffect, useMemo, useState } from 'react'
import { SOCIAL_LABEL, siteBreakdown, youTubeVideoId, type BNode, type ChannelGuess, type PageTime, type SocialSite } from '../../../shared/breakdown'
import { fmtDuration } from '../../../shared/stats'
import { Icon, type IconName } from '../ui/Icon'
import { IBtn, cx } from '../ui/kit'
import type { InsideOpen } from '../activity/InsideWhen'
import { useSeenIn } from '../activity/Seen'
import { countOf, countsLabel, wordsFor } from '../../../shared/seen'

// YouTube channels for videos recorded without one (extension builds that missed it), from
// YouTube's public oEmbed (it allows this page to ask). Remembered in this browser.
const KEY = 'gk-yt-channels'
type Cache = Record<string, { n: string; h: string } | 0>
let cache: Cache | null = null
const load = (): Cache => {
  if (cache) return cache
  try { cache = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Cache } catch { cache = {} }
  return cache!
}
const store = () => {
  try {
    const c = load()
    const keys = Object.keys(c)
    if (keys.length > 4000) for (const k of keys.slice(0, keys.length - 4000)) delete c[k]
    localStorage.setItem(KEY, JSON.stringify(c))
  } catch { /* private window, full storage */ }
}
const inFlight = new Set<string>()

async function lookUp(id: string): Promise<void> {
  const c = load()
  try {
    const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`)
    if (r.ok) {
      const j = await r.json()
      c[id] = { n: String(j.author_name ?? ''), h: String(j.author_url ?? '').match(/\/(@[^/?#]+)/)?.[1] ?? '' }
    } else if (r.status === 404 || r.status === 401 || r.status === 403 || r.status === 400) c[id] = 0 // private, removed
  } catch { /* offline: try again next time */ }
}

/** Fills in channels for up to 60 unknown videos at a time, 4 at once; re-renders as they arrive. */
export function useYtGuesses(pages: PageTime[] | undefined, on: boolean) {
  const [, bump] = useState(0)
  const missing = useMemo(() => {
    if (!on || !pages) return []
    const c = load()
    const secs = new Map<string, number>()
    for (const p of pages) {
      if (p.ch) continue
      const id = youTubeVideoId(p.url)
      if (id && !(id in c)) secs.set(id, (secs.get(id) ?? 0) + p.seconds)
    }
    return [...secs.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id).slice(0, 60)
  }, [pages, on])
  useEffect(() => {
    if (!missing.length) return
    let alive = true
    const queue = missing.filter((id) => !inFlight.has(id))
    queue.forEach((id) => inFlight.add(id))
    const worker = async () => {
      while (alive && queue.length) {
        const id = queue.shift()!
        await lookUp(id)
        inFlight.delete(id)
      }
    }
    const t = window.setInterval(() => alive && bump((x) => x + 1), 1200)
    Promise.all([worker(), worker(), worker(), worker()]).then(() => { window.clearInterval(t); store(); if (alive) bump((x) => x + 1) })
    return () => { alive = false; window.clearInterval(t); queue.forEach((id) => inFlight.delete(id)); store() }
  }, [missing])
  return (id: string): ChannelGuess | undefined => {
    const g = load()[id]
    return g ? { name: g.n, handle: g.h } : undefined
  }
}

const GROUP_ICON: Record<SocialSite, IconName> = { youtube: 'video', reddit: 'forum', twitter: 'at', instagram: 'person', pinterest: 'person', music: 'person', browser: 'globe', app: 'apps' }
const PAGE_ICON: Record<string, IconName> = { home: 'dashboard', search: 'search', explore: 'globe', popular: 'up', all: 'globe', notifications: 'bell', messages: 'forum', inbox: 'forum',
  reels: 'play', shorts: 'play', video: 'video', stories: 'clock', profile: 'person', post: 'forum', community: 'group', communities: 'group', subscriptions: 'video', library: 'person', pin: 'flag', playing: 'play', grok: 'science', answers: 'forum', other: 'apps' }

/** The breakdown for one site's pages. `limit` groups show before "Show all". */
/** When a node last happened (its own moments and its children's), ms; 0 when not known. */
const lastOf = (n: BNode): number => Math.max(0, ...(n.spans ?? []).map((x) => x[1]), ...n.children.map(lastOf))

export function SiteBreakdown({ site, pages, app, limit = 8, onLocate, latest, onOpen }: { site: SocialSite; pages: PageTime[]; limit?: number
  /** A phone app's package: its reels and posts counted (activity/Seen.tsx) show on its parts and accounts. */
  app?: string; onLocate?: (spans: [number, number][] | null) => void; latest?: (ms?: number) => string
  /** Every row opens when it was used (activity/InsideWhen.tsx); a row's videos or posts open from its own button. */
  onOpen?: (o: InsideOpen) => void }) {
  const guess = useYtGuesses(pages, site === 'youtube')
  const seen = useSeenIn(app)
  const words = wordsFor(site)
  const b1 = siteBreakdown(site, pages, guess)
  // Whose reels and posts were counted without time of their own (a feed shows several at once): listed too, after those with time.
  const b0 = useMemo(() => {
    if (!seen) return b1
    const have = new Set(b1.groups.map((g) => g.key))
    const extra = [...seen.groups.entries()].filter(([k]) => !have.has(k)).sort((a, b) => countOf(b[1]) - countOf(a[1]))
      .map(([key, g]): BNode => ({ key, label: g.label, seconds: 0, children: [] }))
    return extra.length ? { ...b1, groups: [...b1.groups, ...extra] } : b1
  }, [b1, seen])
  // "Latest first": channels, feeds and videos by when they were last watched.
  const byLast = (l: BNode[]): BNode[] => [...l].map((n) => ({ ...n, children: byLast(n.children) })).sort((x, y) => lastOf(y) - lastOf(x))
  const b = latest ? { ...b0, pages: byLast(b0.pages), groups: byLast(b0.groups), unknown: b0.unknown && { ...b0.unknown, children: byLast(b0.unknown.children) } } : b0
  const [open, setOpen] = useState<string | null>(null)
  const [all, setAll] = useState(false)
  const L = SOCIAL_LABEL[site]
  const hover = (spans?: [number, number][]) => (onLocate && spans?.length ? { onMouseEnter: () => onLocate(spans), onMouseLeave: () => onLocate(null), onFocus: () => onLocate(spans), onBlur: () => onLocate(null) } : {})
  const groups = all ? b.groups : b.groups.slice(0, limit)
  const max = Math.max(1, ...b.pages.map((n) => n.seconds), ...b.groups.map((n) => n.seconds), b.unknown?.seconds ?? 0)
  const row = (n: BNode, icon: IconName, kind: 'page' | 'group' | 'unknown') => {
    const id = `${kind}:${n.key}`
    const kids = n.children.filter((c) => !(n.children.length === 1 && c.key === 'page'))
    const isOpen = open === id
    // Counted reels and posts when the phone counts them (Build 53); otherwise how many were opened.
    const counted = seen && (kind === 'page' ? seen.parts.get(n.key) : seen.groups.get(n.key))
    const count = !seen && kind !== 'page' ? n.children.filter((c) => c.key !== 'page').length : 0
    const sub = [seen && kind === 'page' ? '' : n.sub, counted ? countsLabel(counted, words) : count ? `${count} ${count === 1 ? L.item : L.items}` : ''].filter(Boolean).join(' · ')
    const toggle = () => kids.length && setOpen(isOpen ? null : id)
    const inner = (
      <>
        <Icon name={icon} size={18} className="c-muted" />
        <span className="text"><span className="t-bm ellipsis">{n.label}</span>{sub && <span className="t-bs c-muted ellipsis">{sub}</span>}</span>
        <span className="bar">{n.seconds > 0 && <i style={{ width: `${Math.max(2, (n.seconds / max) * 100)}%` }} />}</span>
        <span className="t-bs t-num c-muted time">{latest && lastOf(n) > 0 && <span className="c-faint last-in">{latest(lastOf(n))}</span>}{n.seconds > 0 ? fmtDuration(n.seconds) : ''}</span>
      </>
    )
    // Counted only, no time of its own: nothing to open.
    if (n.seconds === 0) return <div key={id} className="bd-node"><div className="bd-row">{inner}<span style={{ width: 18 }} /></div></div>
    if (onOpen) {
      const where = kind === 'page' ? 'pages' : kind === 'unknown' ? 'unknown' : 'groups'
      return (
        <div key={id} className="bd-node">
          <div className="bd-line">
            <button type="button" className="bd-row opens click state" {...hover(n.spans)}
              onClick={() => onOpen({ ref: { kind: 'node', site, where, key: n.key }, label: n.label, sub: n.sub ?? (kind === 'group' ? L.group[0].toUpperCase() + L.group.slice(1) : undefined), href: n.href })}>
              {inner}
            </button>
            {kids.length > 0 ? <IBtn className="bd-tog" icon={isOpen ? 'chevUp' : 'chevDown'} label={`${isOpen ? 'Hide' : 'Show'} ${L.items} in ${n.label}`} aria-expanded={isOpen} onClick={toggle} />
              : <span className="bd-tog-gap" />}
          </div>
          {isOpen && <Kids n={n} hover={hover} latest={latest} onOpen={onOpen && ((c) => onOpen({ ref: { kind: 'node', site, where, key: n.key, child: c.key }, label: c.label, sub: [c.sub, n.label].filter(Boolean).join(' · '), href: c.href }))} />}
        </div>
      )
    }
    return (
      <div key={id} className="bd-node">
        <button type="button" className={cx('bd-row', kids.length > 0 && 'click')} aria-expanded={kids.length ? isOpen : undefined} onClick={toggle}
          {...hover(n.spans)}>
          {inner}
          {kids.length > 0 ? <Icon name={isOpen ? 'chevUp' : 'chevDown'} size={18} className="c-faint" /> : <span style={{ width: 18 }} />}
        </button>
        {isOpen && <Kids n={n} hover={hover} latest={latest} />}
      </div>
    )
  }
  if (!b.total) return null
  return (
    <div className="bd" onMouseLeave={() => onLocate?.(null)}>
      {b.pages.length > 0 && (
        <div className="col">
          <span className="bd-head">{pages.every((p) => p.url.startsWith('app:')) ? 'In the app' : 'Feeds and pages'}</span>
          {b.pages.map((n) => row(n, PAGE_ICON[n.key] ?? 'web', 'page'))}
        </div>
      )}
      {(b.groups.length > 0 || b.unknown) && (
        <div className="col">
          <span className="bd-head">{L.groups}</span>
          {groups.map((n) => row(n, GROUP_ICON[site], 'group'))}
          {b.groups.length > limit && (
            <button type="button" className="btn text bd-more" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${b.groups.length}`}</button>
          )}
          {b.unknown && row({ ...b.unknown, sub: 'Channel not noted at the time' }, 'info', 'unknown')}
        </div>
      )}
    </div>
  )
}

function Kids({ n, hover, latest, onOpen }: { n: BNode; hover: (spans?: [number, number][]) => object; latest?: (ms?: number) => string; onOpen?: (c: BNode) => void }) {
  const [all, setAll] = useState(false)
  const list = all ? n.children : n.children.slice(0, 12)
  return (
    <div className="bd-kids">
      {list.map((c) => onOpen ? (
        <button key={c.key} type="button" className="bd-kid opens state" {...hover(c.spans)} onClick={() => onOpen(c)}>
          <span className="ellipsis" title={c.label}>{c.label}</span>
          {c.sub ? <span className="t-bs c-faint">{c.sub}</span> : <span />}
          <span className="t-num">{latest && lastOf(c) > 0 && <span className="c-faint last-in">{latest(lastOf(c))}</span>}{fmtDuration(c.seconds)}</span>
        </button>
      ) : (
        <div key={c.key} className="bd-kid" {...hover(c.spans)}>
          {c.href ? <a href={c.href} target="_blank" rel="noreferrer" className="ellipsis" title={c.label}>{c.label}</a> : <span className="ellipsis" title={c.label}>{c.label}</span>}
          {c.sub && <span className="t-bs c-faint">{c.sub}</span>}
          <span className="t-num">{latest && lastOf(c) > 0 && <span className="c-faint last-in">{latest(lastOf(c))}</span>}{fmtDuration(c.seconds)}</span>
        </div>
      ))}
      {n.children.length > 12 && <button type="button" className="btn text bd-more" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${n.children.length}`}</button>}
    </div>
  )
}
