// Shared parts of the Partners prototype (/dev/partners-a): fake data, the phone
// frame, a stand-in navigation bar and the demo controls. No network, no database: every person here
// is made up and every change lives in memory until the page reloads.
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as KeyEvent, type ReactNode } from 'react'
import { useStore } from '../../store'
import { Icon, type IconName } from '../../ui/Icon'
import { createPortal } from 'react-dom'
import { SnackbarHost, Stars, Switch, cx, useEsc, useNarrow } from '../../ui/kit'
import { FULL_SCOPE, type Scope } from '../../lens'
import { LEVELS, levelOf, type Level } from '../../share'
import { haptic } from './haptic'
import './proto.css'

export { FULL_SCOPE, LEVELS, levelOf, haptic }
export type { Scope, Level }

// Data --------------------------------------------------------------------------------------------

/** One person, with either or both directions. */
export interface Person {
  id: string
  name: string
  /** They see my days (what I chose). */
  seesMe?: { since: string; scope: PScope }
  /** I see their days (what they chose). */
  iSee?: { since: string; scope: Scope }
}
/** A link I sent that nobody has used yet. */
export interface Waiting { id: string; dir: 'share' | 'ask'; code: string; at: string; scope?: PScope; /** Who it's for (variation B asks for a name). */ to?: string }
/** A partner asking me to unlock their Strict Mode. */
export interface Ask { id: string; personId: string; device: string; action: 'unlock' | 'off'; minutes?: number; at: string }
/** A partner hit a block. */
export interface Block { id: string; personId: string; at: string; what: string; kind: 'site' | 'app' | 'limit'; category: string; device: string; times: number; seen?: boolean }

/**
 * What a block notice may show: never more than the partner chose to share. Apps on: the site or app
 * (a page address only if addresses are on). Categories only: the category. Score only: nothing.
 */
export function blockShown(b: Block, s: Scope): { what: string | null; limit: boolean } {
  const limit = b.kind === 'limit'
  if (s.apps) return { what: b.kind === 'site' && !s.addresses ? b.what.split('/')[0] : b.what, limit }
  return { what: s.categories ? b.category : null, limit }
}
/** Someone else's link, opened on this phone. */
export interface Incoming { code: string; from: string; dir: 'share' | 'ask'; scope?: Scope }

export interface Data { people: Person[]; waiting: Waiting[]; asks: Ask[]; blocks: Block[]; failed?: boolean }

export const LONG_NAME = 'Maximilian Alexander Featherstonehaugh-Wolfeschlegel'
const NOW = Date.now()
const ago = (min: number) => new Date(NOW - min * 60_000).toISOString()
const days = (d: number) => ago(d * 24 * 60)

const sam = (): Person => ({ id: 'p-sam', name: 'Sam', seesMe: { since: days(12), scope: scopeOf('categories') }, iSee: { since: days(11), scope: FULL_SCOPE } })

export const DATA_SETS: Record<string, { label: string; data: () => Data }> = {
  none: { label: 'No one', data: () => ({ people: [], waiting: [], asks: [], blocks: [] }) },
  one: { label: 'One', data: () => ({ people: [{ id: 'p-sam', name: 'Sam', seesMe: { since: days(12), scope: scopeOf('categories') } }], waiting: [], asks: [], blocks: [] }) },
  many: {
    label: 'Many',
    data: () => ({
      people: [
        sam(),
        { id: 'p-priya', name: 'Priya', seesMe: { since: days(30), scope: scopeOf('score', false) } },
        { id: 'p-alex', name: 'Alex Rivera', iSee: { since: days(22), scope: LEVELS.categories } },
        { id: 'p-mia', name: 'Mia', iSee: { since: days(40), scope: FULL_SCOPE } },
        { id: 'p-jordan', name: 'Jordan', seesMe: { since: days(60), scope: { ...scopeOf('all'), addresses: false } } },
      ],
      waiting: [{ id: 'w1', dir: 'share', code: 'K7Q2PX', at: ago(90), scope: scopeOf('categories'), to: 'Robin' }],
      asks: [{ id: 'a1', personId: 'p-sam', device: 'Pixel 8', action: 'unlock', minutes: 15, at: ago(4) }],
      blocks: [
        { id: 'b1', personId: 'p-sam', at: ago(20), what: 'reddit.com', kind: 'site', category: 'Social media', device: 'Pixel 8', times: 2 },
        { id: 'b2', personId: 'p-alex', at: ago(300), what: 'YouTube', kind: 'limit', category: 'Video', device: 'Home PC', times: 1 },
        { id: 'b3', personId: 'p-mia', at: ago(1500), what: 'Instagram', kind: 'app', category: 'Social media', device: 'Phone', times: 1, seen: true },
      ],
    }),
  },
  waiting: { label: 'Waiting', data: () => ({ people: [], waiting: [{ id: 'w1', dir: 'share', code: 'K7Q2PX', at: ago(90), scope: scopeOf('categories') }, { id: 'w2', dir: 'ask', code: 'H4M9TR', at: ago(60 * 26), to: 'Kai' }], asks: [], blocks: [] }) },
  long: {
    label: 'Long names',
    data: () => ({
      people: [{ id: 'p-long', name: LONG_NAME, seesMe: { since: days(3), scope: { ...scopeOf('all'), titles: false } }, iSee: { since: days(3), scope: LEVELS.categories } }, { ...sam(), iSee: undefined }],
      waiting: [{ id: 'w1', dir: 'ask', code: 'K7Q2PX', at: ago(90) }],
      asks: [{ id: 'a1', personId: 'p-long', device: 'Work laptop with a very long name', action: 'off', at: ago(70) }],
      blocks: [{ id: 'b1', personId: 'p-long', at: ago(20), what: 'news.ycombinator.com/item?id=4201337', kind: 'site', category: 'News', device: 'Work laptop with a very long name', times: 3 }],
    }),
  },
  error: { label: 'Can’t load', data: () => ({ people: [], waiting: [], asks: [], blocks: [], failed: true }) },
}

/** The demo data, picked with ?data=… or the demo controls. */
export function useProtoData() {
  const start = new URLSearchParams(location.search).get('data') ?? 'many'
  const [key, setKey] = useState(DATA_SETS[start] ? start : 'many')
  const [data, setData] = useState<Data>(() => DATA_SETS[key].data())
  const pick = (k: string) => { setKey(k); setData(DATA_SETS[k].data()) }
  return { key, data, setData, pick }
}

let codeN = 0
const CODES = ['R8T2WQ', 'M3K7PZ', 'C9V4HJ', 'Y2N6DX']
export const newCode = () => CODES[codeN++ % CODES.length]
export const linkFor = (code: string) => `${location.host}/join/${code}`

export const initial = (name: string) => (name.trim()[0] ?? '?').toUpperCase()
/** "4 min ago", "3 h ago", "Yesterday", "Tue". */
export function when(iso: string): string {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000))
  if (m < 1) return 'Just now'
  if (m < 60) return `${m} min ago`
  if (m < 60 * 20) return `${Math.round(m / 60)} h ago`
  if (m < 60 * 40) return 'Yesterday'
  return new Date(iso).toLocaleDateString([], { weekday: 'short' })
}
export const sinceDate = (iso: string) => new Date(iso).toLocaleDateString([], { day: 'numeric', month: 'short' })

/** Send a link the way the phone sends things (the Android share sheet), or copy it. */
/** Resolves false when you cancel the phone's share sheet: then nothing is sent, made or copied. */
export async function sendLink(text: string, url: string, copied: () => void): Promise<boolean> {
  const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> }
  if (nav.share) {
    try { await nav.share({ text, url: `https://${url}` }); haptic('confirm'); return true }
    catch (e) { if ((e as DOMException)?.name === 'AbortError') return false /* else: no share here, copy instead */ }
  }
  try { await navigator.clipboard?.writeText(`${text} https://${url}`) } catch { /* not allowed */ }
  haptic('confirm')
  copied()
  return true
}

// Sub-pages ----------------------------------------------------------------------------------------

/**
 * A prototype sub-page without a route: the phone's Back closes it, and it slides in like a real
 * sub-page (DESIGN.md: page transitions 250-350 ms).
 */
export function useSubPage<T>() {
  const [page, setPage] = useState<T | null>(null)
  const open = useRef(false)
  // Back returns to the same place in the list, sliding back in like the app's own pages.
  const saved = useRef<number | null>(null)
  useLayoutEffect(() => {
    if (page !== null || saved.current === null) return
    const main = document.querySelector<HTMLElement>('.main')
    const content = document.querySelector<HTMLElement>('.pp-app .content')
    if (main) main.scrollTop = saved.current
    saved.current = null
    if (!content) return
    content.classList.remove('pp-pop'); void content.offsetWidth; content.classList.add('pp-pop')
    const t = window.setTimeout(() => content.classList.remove('pp-pop'), 300)
    return () => window.clearTimeout(t)
  }, [page])
  useEffect(() => {
    const pop = () => { if (open.current) { open.current = false; setPage(null) } }
    window.addEventListener('popstate', pop)
    return () => window.removeEventListener('popstate', pop)
  }, [])
  const show = (p: T) => {
    if (!open.current) { history.pushState({ ...(history.state ?? {}), pp: 1 }, ''); saved.current = document.querySelector('.main')?.scrollTop ?? 0 }
    open.current = true
    setPage(p)
    document.querySelector('.main')?.scrollTo({ top: 0 })
  }
  const close = () => { if (open.current) history.back(); else setPage(null) }
  return { page, show, close, setPage }
}

// The frame ----------------------------------------------------------------------------------------

/** Phones get the page itself; a computer gets it inside a 412 px phone frame (the prototypes are phone-only). */
export function ProtoFrame({ name, children }: { name: string; children: ReactNode }) {
  const narrow = useNarrow()
  const q = new URLSearchParams(location.search)
  const framed = q.has('frame')
  useEffect(() => {
    const t = q.get('theme')
    // After the shell has applied the saved appearance (parents' effects run after children's).
    const id = window.setTimeout(() => { if (t === 'dark' || t === 'light') document.documentElement.dataset.theme = t })
    document.documentElement.classList.toggle('phone', narrow)
    return () => window.clearTimeout(id)
  }, [narrow]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { document.title = `${name} · Gatekeeper prototype` }, [name])
  if (!narrow && !framed) {
    q.set('frame', '1')
    const dark = q.get('theme') === 'dark'
    return (
      <div className="pp-desk">
        <div className="pp-desk-side">
          <h1 className="t-hs">{name}</h1>
          <p className="t-bm c-muted">Phone prototype with made-up people. Nothing is saved.</p>
          <a className="t-bm" href={`?theme=${dark ? 'light' : 'dark'}`}>{dark ? 'Light theme' : 'Dark theme'}</a>
        </div>
        <iframe className="pp-phone" title={name} src={`${location.pathname}?${q}`} />
      </div>
    )
  }
  return <PhoneShell>{children}</PhoneShell>
}

function PhoneShell({ children }: { children: ReactNode }) {
  const { snack, dismissToast, toast } = useStore()
  return (
    <div className="app pp-app">
      <main className="main"><div className="content">{children}</div></main>
      <FakeNav onOther={() => toast('Only Partners works in this prototype')} />
      <SnackbarHost snack={snack} onDismiss={dismissToast} />
    </div>
  )
}

const TABS: { icon: IconName; on: IconName; label: string }[] = [
  { icon: 'dashboard', on: 'dashboardFill', label: 'Dashboard' },
  { icon: 'block', on: 'blockFill', label: 'Blocking' },
  { icon: 'group', on: 'groupFill', label: 'Partners' },
  { icon: 'settings', on: 'settingsFill', label: 'Settings' },
]
/** The real navigation bar's look, Partners selected. Hidden on prototype sub-pages, like the real one. */
function FakeNav({ onOther }: { onOther: () => void }) {
  return (
    <nav className="navbar pp-nav" aria-label="Pages">
      {TABS.map((t) => {
        const on = t.label === 'Partners'
        return (
          <a key={t.label} href="#" className={cx(on && 'on')} aria-current={on ? 'page' : undefined} onClick={(e) => { e.preventDefault(); if (!on) onOther() }}>
            <span className="ind"><Icon name={on ? t.on : t.icon} /></span>{t.label}
          </a>
        )
      })}
    </nav>
  )
}

/** Prototype-only controls at the end of the page: switch the made-up data and trigger events. */
export function DemoControls({ current, pick, events }: { current: string; pick: (k: string) => void; events: { label: string; run: () => void }[] }) {
  return (
    <section className="pp-demo" aria-label="Prototype controls">
      <span className="t-ls">Prototype controls, not part of the design</span>
      <div className="pp-demo-row">
        {Object.entries(DATA_SETS).map(([k, s]) => (
          <button key={k} type="button" className={cx('pp-demo-chip state', k === current && 'on')} aria-pressed={k === current} onClick={() => pick(k)}>{s.label}</button>
        ))}
      </div>
      <div className="pp-demo-row">
        {events.map((e) => <button key={e.label} type="button" className="pp-demo-chip state" onClick={e.run}>{e.label}</button>)}
      </div>
    </section>
  )
}

// Shared controls -----------------------------------------------------------------------------------

/** What someone sees: a level, or each part. [blocks] (told when something is blocked) is new and sits apart from the levels. */
export type PScope = Scope & { blocks: boolean }
export const scopeOf = (l: Level, blocks = true): PScope => ({ ...LEVELS[l], blocks })
export const levelKey = (s: Scope): Level | 'custom' => levelOf({ ...FULL_SCOPE, ...s }) ?? 'custom'

export interface LevelCopy {
  levels: Record<Level, [string, string]>
  custom: [string, string]
  pickParts: string
  nothing: string
  parts: Record<keyof Scope, string>
}
const PART_ORDER: (keyof Scope)[] = ['apps', 'titles', 'addresses', 'categories', 'timeline', 'devices']
const NEEDS_APPS: (keyof Scope)[] = ['titles', 'addresses']
/** "Category names, timeline, device names" (the parts that are on, first three, then +n). */
export function partsLine(v: Scope, copy: LevelCopy): string {
  const on = PART_ORDER.filter((k) => v[k] && (!NEEDS_APPS.includes(k) || v.apps)).map((k, i) => (i ? copy.parts[k].toLowerCase() : copy.parts[k]))
  if (!on.length) return copy.nothing
  return on.slice(0, 3).join(', ') + (on.length > 3 ? ` +${on.length - 3}` : '')
}

/** Three radio rows that say what's in them; "Choose each part" opens the switches in place. Saves as you tap. */
export function LevelPicker({ value, onChange, copy, label, open, partsOnly }: { value: PScope; onChange: (s: PScope) => void; copy: LevelCopy; label: string; open?: boolean; /** Only the part switches (the levels are shown elsewhere). */ partsOnly?: boolean }) {
  const level = levelKey(value)
  const [parts, setParts] = useState(open || level === 'custom')
  const pickLevel = (l: Level) => { haptic('tick'); onChange({ ...LEVELS[l], blocks: value.blocks }) }
  const setPart = (k: keyof Scope, on: boolean) => {
    haptic('tick')
    const next = { ...value, [k]: on }
    if (k === 'apps' && !on) { next.titles = false; next.addresses = false }
    onChange(next)
  }
  const switches = (
    <div className={cx('pp-parts', !partsOnly && 'pp-enter')}>
      {PART_ORDER.map((k) => {
        const off = NEEDS_APPS.includes(k) && !value.apps
        return (
          <label key={k} className={cx('pp-part', NEEDS_APPS.includes(k) && 'sub', off && 'off')}>
            <span className="t-bl">{copy.parts[k]}</span>
            <Switch on={value[k] && !off} disabled={off} label={copy.parts[k]} onChange={(on) => setPart(k, on)} />
          </label>
        )
      })}
    </div>
  )
  if (partsOnly) return switches
  return (
    <div className="col gap-8">
      <div className="pp-levels" role="radiogroup" aria-label={label}>
        {(Object.keys(copy.levels) as Level[]).map((l) => (
          <button key={l} type="button" role="radio" aria-checked={level === l} className="pp-level" onClick={() => pickLevel(l)}>
            <span className="radio" aria-hidden />
            <span className="pp-row-text"><span className="pp-row-title">{copy.levels[l][0]}</span><span className="pp-row-sub">{copy.levels[l][1]}</span></span>
          </button>
        ))}
        {level === 'custom' && (
          <button type="button" role="radio" aria-checked className="pp-level" onClick={() => setParts(true)}>
            <span className="radio" aria-hidden />
            <span className="pp-row-text"><span className="pp-row-title">{copy.custom[0]}</span><span className="pp-row-sub pp-clamp1">{partsLine(value, copy)}</span></span>
          </button>
        )}
      </div>
      <button type="button" className="pp-level pp-disclose" aria-expanded={parts} onClick={() => setParts(!parts)}>
        <span className="pp-row-text"><span className="pp-row-title">{copy.pickParts}</span></span>
        <Icon name={parts ? 'chevUp' : 'chevDown'} className="c-muted" />
      </button>
      {parts && switches}
    </div>
  )
}

/** One switch row (a label and a switch; the whole row toggles). */
export function SwitchRow({ title, sub, on, onChange }: { title: string; sub?: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="pp-part pp-switch-row">
      <span className="pp-row-text"><span className="pp-row-title">{title}</span>{sub && <span className="pp-row-sub">{sub}</span>}</span>
      <Switch on={on} label={title} onChange={(v) => { haptic('tick'); onChange(v) }} />
    </label>
  )
}

export function Avatar({ name, big, wait }: { name?: string; big?: boolean; wait?: boolean }) {
  return <span className={cx('pp-av', big && 'big', wait && 'wait')} aria-hidden>{wait || !name ? <Icon name="link" /> : initial(name)}</span>
}

/** Made-up numbers for a partner's day, steady per name. */
function dayOf(name: string) {
  let h = 0
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0
  const total = 90 + (h % 240)
  const good = Math.round(total * (0.35 + (h % 30) / 100))
  const wasted = Math.round(total * (0.12 + (h % 17) / 100))
  return { total, good, wasted, neutral: total - good - wasted, stars: 2 + (h % 3) }
}
const hm = (m: number) => `${Math.floor(m / 60)}h ${m % 60}m`

/** A stand-in for a partner's dashboard (the real one is the same as yours, read-only). */
export function FakeDay({ name, what, compact }: { name: string; what: Level | 'custom'; compact?: boolean }) {
  const d = dayOf(name)
  const scoreOnly = what === 'score'
  return (
    <div className="pp-day">
      <div className="row gap-12">
        <span className="pp-day-total t-num">{hm(d.total)}</span>
        <Stars n={d.stars} size={20} />
      </div>
      {!scoreOnly && (
        <>
          <div className="pp-bars" aria-hidden>
            <i style={{ flex: d.good, background: 'var(--r-good)' }} /><i style={{ flex: d.neutral, background: 'var(--r-neutral)' }} /><i style={{ flex: d.wasted, background: 'var(--r-bad)' }} />
          </div>
          {!compact && (
            <div className="pp-legend">
              <span><i style={{ background: 'var(--r-good)' }} />Well spent {hm(d.good)}</span>
              <span><i style={{ background: 'var(--r-neutral)' }} />Neutral {hm(d.neutral)}</span>
              <span><i style={{ background: 'var(--r-bad)' }} />Not worth it {hm(d.wasted)}</span>
            </div>
          )}
        </>
      )}
    </div>
  )
}

/**
 * A menu that opens where you tapped: below [at], or above it when there's no room (or [above]).
 * Closes on a tap outside, Escape or Back-less dismissal; focus moves into it.
 */
export function PopMenu({ at, above, label, onClose, children, className }: { at: DOMRect; above?: boolean; label: string; onClose: () => void; children: ReactNode; className?: string }) {
  useEsc(onClose)
  const box = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null)
  useLayoutEffect(() => {
    const h = box.current?.offsetHeight ?? 0
    const below = at.bottom + 4
    const top = above || below + h > window.innerHeight - 8 ? Math.max(8, at.top - h - 4) : below
    setPos({ top, right: Math.max(8, window.innerWidth - at.right) })
  }, [at, above])
  // Focus moves in once the menu is placed (not while hidden), and goes back where it was on close.
  useEffect(() => {
    if (!pos) return
    const back = document.activeElement as HTMLElement | null
    box.current?.querySelector<HTMLElement>('[aria-checked="true"], [role^="menuitem"]')?.focus()
    return () => back?.focus?.()
  }, [pos === null]) // eslint-disable-line react-hooks/exhaustive-deps
  const keys = (e: KeyEvent) => {
    const items = [...(box.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])]
    const i = items.indexOf(document.activeElement as HTMLElement)
    const go = (n: number) => { e.preventDefault(); items[(n + items.length) % items.length]?.focus() }
    if (e.key === 'ArrowDown') go(i + 1)
    else if (e.key === 'ArrowUp') go(i - 1)
    else if (e.key === 'Home') go(0)
    else if (e.key === 'End') go(items.length - 1)
    else if (e.key === 'Tab') { e.preventDefault(); onClose() }
  }
  return createPortal(
    <div className="pb-menu-scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} onKeyDown={keys} className={cx('menu pb-menu', className)} role="menu" aria-label={label} style={pos ? { top: pos.top, right: pos.right } : { visibility: 'hidden' }}>
        {children}
      </div>
    </div>,
    document.body,
  )
}
