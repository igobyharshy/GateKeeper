// What makes the dashboard a computer's app and not a phone's page: one keyboard model, a jump box
// (Ctrl+K), right-click menus and arrow keys in lists. Mounted once by the shell on computers only.
//
// Keys are declared where the control is: data-key="n" on a button makes N press it, and its data-tip
// ends with the key, "New profile (N)", so the tooltip teaches it. Nothing here is the only way to do a thing.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { fmtDuration } from '../../../shared/stats'
import { isArchived } from '../../../shared/profiles'
import { addKey, dayLabel, iso, periodOf, todayKey, useActivity } from '../data'
import { useStore } from '../store'
import { useSettingsGroups } from '../pages/SettingsPhone'
import { AppMark } from './AppMark'
import { Icon, type IconName } from './Icon'
import { Dialog, cx } from './kit'

/** The pages, in the sidebar's order: Alt+1 … Alt+4. */
export const PAGE_KEYS = ['/', '/blocking', '/partners', '/settings'] as const

/** Typing somewhere, or a dialog or menu is open: single-letter keys belong to that, not to the page. */
const busyWith = (t: EventTarget | null) => {
  const el = t as HTMLElement | null
  return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || !!el.closest('[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]'))
}
const overlayOpen = () => !!document.querySelector('[aria-modal="true"], .scrim, .pop-wrap > .menu:not([hidden]), .sel-list')
const shown = (el: Element) => (el as HTMLElement).offsetParent !== null || getComputedStyle(el).position === 'fixed'

/** A list's rows: ↑ ↓ Home End walk them. In the lists that only show something, the row under the keys is also picked. */
const ROWS = '.strict-row, .blk-row, .hide-tile, .pnav-row, .cat-node, .pp-row-main, .wl-row, .ct-main, .plist-row:not(:disabled)'
const FOLLOWS = '.wl-row, .ct-main, .pnav-row, .cat-node'

function walk(e: KeyboardEvent): boolean {
  const from = (e.target as HTMLElement | null)?.closest<HTMLElement>(ROWS)
  const list = from?.closest('.split-list, .pnav, .where-list, .plist')
  if (!from || !list || document.activeElement !== from) return false
  const rows = [...list.querySelectorAll<HTMLElement>(ROWS)].filter(shown)
  const at = rows.indexOf(from)
  const to = e.key === 'Home' ? 0 : e.key === 'End' ? rows.length - 1 : at + (e.key === 'ArrowDown' ? 1 : -1)
  const next = rows[to]
  if (!next) return true
  next.focus()
  next.scrollIntoView({ block: 'nearest' })
  if (next.matches(FOLLOWS)) next.click()
  return true
}

export function DeskLayer() {
  const nav = useNavigate()
  const { pathname } = useLocation()
  const [open, setOpen] = useState<'jump' | 'keys' | null>(null)
  useEffect(() => setOpen(null), [pathname])
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return
      const k = e.key.toLowerCase()
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && k === 'k') { e.preventDefault(); setOpen((o) => (o === 'jump' ? null : 'jump')); return }
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && /^[1-4]$/.test(e.key)) { e.preventDefault(); nav(PAGE_KEYS[Number(e.key) - 1]); return }
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key) && walk(e)) { e.preventDefault(); return }
      if (busyWith(e.target) || overlayOpen()) return
      if (e.key === '?') { e.preventDefault(); setOpen('keys'); return }
      if (!/^[a-z/0+=\-−]$/.test(k)) return
      const key = k === '=' ? '+' : k === '−' ? '-' : k
      const b = [...document.querySelectorAll<HTMLButtonElement | HTMLInputElement>(`[data-key="${key}"]`)].find((x) => !x.disabled && shown(x))
      if (b) { e.preventDefault(); if (b.tagName === 'INPUT') { b.focus(); (b as HTMLInputElement).select() } else b.click() } else if (k === '/') { e.preventDefault(); setOpen('jump') }
    }
    // Right-click on a row that has a ⋮: the same menu, at the pointer.
    const ctx = (e: MouseEvent) => {
      const t = e.target as HTMLElement
      if (t.closest('input, textarea, .menu')) return
      const row = t.closest('[data-ctx], .blk-row')
      const wrap = row?.querySelector('.pop-wrap[data-menu]')
      if (!wrap) return
      e.preventDefault()
      wrap.dispatchEvent(new CustomEvent('gk-menu', { detail: { x: e.clientX, y: e.clientY } }))
    }
    const jump = () => setOpen('jump')
    window.addEventListener('keydown', down)
    document.addEventListener('contextmenu', ctx)
    window.addEventListener('gk-jump', jump)
    return () => { window.removeEventListener('keydown', down); document.removeEventListener('contextmenu', ctx); window.removeEventListener('gk-jump', jump) }
  }, [nav])
  if (open === 'jump') return <Jump onClose={() => setOpen(null)} onKeys={() => setOpen('keys')} />
  if (open === 'keys') return <Keys onClose={() => setOpen(null)} />
  return null
}

/** The sidebar's way in: it looks like the box it opens. */
export function JumpButton() {
  return (
    <button type="button" className="side-jump state" onClick={() => window.dispatchEvent(new Event('gk-jump'))} aria-keyshortcuts="Control+K" aria-haspopup="dialog" data-tip-rail="Find (Ctrl+K)">
      <Icon name="search" /><span className="grow">Find</span><kbd>Ctrl K</kbd>
    </button>
  )
}

interface Hit { id: string; group: string; label: string; sub?: string; icon?: IconName; mark?: React.ReactNode; run: () => void; words?: string }

/** "yesterday", "nov 12", "12 november", "2026-11-12": a day you can go to. */
function dayFrom(q: string, today: string): string | null {
  const t = q.trim().toLowerCase()
  if (!t) return null
  if (t === 'today') return today
  if (t === 'yesterday') return addKey(today, -1)
  if (!/\d/.test(t) || !/[a-z]|-|\//.test(t)) return null
  const y = Number(today.slice(0, 4))
  const has = /\d{4}/.test(t)
  const d = new Date(has ? (/^\d{4}-\d{1,2}-\d{1,2}$/.test(t) ? `${t}T12:00` : t) : `${t} ${y}`)
  if (isNaN(d.getTime())) return null
  let k = iso(d)
  if (!has && k > today) { d.setFullYear(y - 1); k = iso(d) }
  return k <= today && k > '2015' ? k : null
}

/** What's in each settings section, so typing the setting itself finds it. */
const IN_SECTION: Record<string, string> = {
  computer: 'check keep going', timer: 'float timer flow timer reels posts counter corner', general: 'day starts at midnight', tracking: 'calls music background private incognito tabs reels shorts pc app',
  blocking: '10-second pause before changes', devices: 'add download install android windows chrome firefox extension rename remove', notifications: 'partner asks blocked',
  appearance: 'theme dark light system colour color accent', account: 'name email sign out log out', categories: 'rating rules not sorted',
}

/** Ctrl+K: a page, a profile, a setting, an app or site you used this week, or a day. Enter opens it. */
function Jump({ onClose, onKeys }: { onClose: () => void; onKeys: () => void }) {
  const nav = useNavigate()
  const { blockSets, settings, catIndex, deviceMap } = useStore()
  const groups = useSettingsGroups(true)
  const today = todayKey(settings?.day_start_minute ?? 0)
  // The dashboard's own numbers for the last 7 days: every minute counted once (phone and PC at once, a tab and its window).
  const { days } = useActivity(addKey(today, -6), addKey(today, 1))
  const week = useMemo(() => periodOf(days, today, catIndex, deviceMap), [days, catIndex, deviceMap, today])
  const [q, setQ] = useState('')
  const [at, setAt] = useState(0)
  const list = useRef<HTMLDivElement>(null)
  const go = (to: string, state?: unknown) => () => { onClose(); nav(to, { state }) }

  const hits = useMemo(() => {
    const all: Hit[] = [
      { id: 'p1', group: 'Pages', label: 'Dashboard', sub: 'Today', icon: 'dashboard', run: go('/') },
      { id: 'p1w', group: 'Pages', label: 'Last 7 days', icon: 'week', run: go('/week'), words: 'dashboard week' },
      { id: 'p1m', group: 'Pages', label: 'This month', icon: 'month', run: go('/month'), words: 'dashboard month calendar' },
      { id: 'p2', group: 'Pages', label: 'Blocking', icon: 'block', run: go('/blocking') },
      { id: 'p3', group: 'Pages', label: 'Partners', icon: 'group', run: go('/partners') },
      { id: 'p4', group: 'Pages', label: 'Strict Mode', icon: 'lockOpen', run: go('/blocking/strict'), words: 'lock unlock' },
      { id: 'p5', group: 'Pages', label: 'Keyboard shortcuts', icon: 'keyboard', run: onKeys, words: 'keys help' },
      ...blockSets.map((b): Hit => ({ id: `b${b.id}`, group: 'Profiles', label: b.name, sub: isArchived(b) ? 'Archived' : b.enabled ? 'On' : 'Off', icon: 'block', run: go(`/blocking/browser/${b.id}`) })),
      { id: 'bnew', group: 'Profiles', label: 'New profile', icon: 'add', run: go('/blocking/browser/new'), words: 'create add block' },
      ...groups.flatMap((g) => g.rows).map((r): Hit => ({ id: `s${r.id}`, group: 'Settings', label: r.label, icon: r.icon, run: go(r.id === 'categories' ? '/categories' : `/settings/${r.id}`), words: `${IN_SECTION[r.id] ?? ''} ${typeof r.sub === 'string' ? r.sub : ''}` })),
      ...week.stats.items.map((it): Hit => ({ id: `i${it.key}`, group: 'Apps and sites, last 7 days', label: it.label, sub: fmtDuration(it.seconds), words: it.domain ?? it.app ?? '',
        mark: <AppMark label={it.label} domain={it.domain} app={it.app} web={it.source === 'web'} size={20} />, run: go('/week', { app: it.key }) })),
    ]
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
    // Before you type: the pages and your profiles, not a wall of everything.
    if (!words.length) return all.filter((h) => h.group === 'Pages' || h.group === 'Profiles').slice(0, 12)
    const score = (h: Hit) => {
      const l = h.label.toLowerCase(), rest = `${l} ${(h.words ?? '').toLowerCase()} ${h.group.toLowerCase()}`
      if (!words.every((w) => rest.includes(w))) return 0
      return l.startsWith(words[0]) ? 3 : l.split(/[\s.]+/).some((p) => p.startsWith(words[0])) ? 2 : 1
    }
    const day = dayFrom(q, today)
    const found = all.map((h) => ({ h, s: score(h) })).filter((x) => x.s > 0)
    // Groups keep their order; inside each, the closest names come first.
    const order = [...new Set(all.map((h) => h.group))]
    found.sort((a, b) => order.indexOf(a.h.group) - order.indexOf(b.h.group) || b.s - a.s)
    const capped = order.flatMap((g) => found.filter((x) => x.h.group === g).slice(0, 6)).map((x) => x.h)
    return day ? [{ id: 'day', group: 'Days', label: dayLabel(day, today), sub: day === today ? undefined : new Date(`${day}T12:00`).getFullYear().toString(), icon: 'today' as IconName, run: go(day === today ? '/' : `/day/${day}`) }, ...capped] : capped
  }, [q, blockSets, groups, week, today]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => setAt(0), [q])
  useEffect(() => { list.current?.querySelector(`[data-i="${at}"]`)?.scrollIntoView({ block: 'nearest' }) }, [at])
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') setAt((i) => Math.min(hits.length - 1, i + 1))
    else if (e.key === 'ArrowUp') setAt((i) => Math.max(0, i - 1))
    else if (e.key === 'Enter') hits[at]?.run()
    else if (e.key === 'Escape') onClose()
    else return
    e.preventDefault()
    e.stopPropagation()
  }
  // Focus goes back where it was when the box closes without going anywhere.
  const before = useRef(document.activeElement as HTMLElement | null)
  useEffect(() => () => { const b = before.current; if (b?.isConnected) b.focus({ preventScroll: true }) }, [])
  return (
    <div className="scrim jump-scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="jump" role="dialog" aria-modal="true" aria-label="Find" onKeyDown={key}>
        <div className="jump-box">
          <Icon name="search" />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Page, profile, app, setting or date" role="combobox" aria-expanded="true" aria-controls="jump-list"
            aria-activedescendant={hits[at] ? `jump-${hits[at].id}` : undefined} aria-label="Find a page, profile, app, setting or date" spellCheck={false} />
        </div>
        <div className="jump-list" id="jump-list" role="listbox" aria-label="Results" ref={list}>
          {hits.map((h, i) => (
            <div key={h.id} role="presentation">
              {h.group !== hits[i - 1]?.group && <div className="jump-group" role="presentation">{h.group}</div>}
              <div id={`jump-${h.id}`} role="option" aria-selected={i === at} data-i={i} className={cx('jump-row', i === at && 'on')} onMouseMove={() => i !== at && setAt(i)} onClick={h.run}>
                {h.mark ?? <Icon name={h.icon!} />}
                <span className="grow ellipsis">{h.label}</span>
                {h.sub && <span className="t-bs c-muted t-num">{h.sub}</span>}
              </div>
            </div>
          ))}
          {!hits.length && <div className="jump-none">Nothing called “{q.trim()}”</div>}
        </div>
      </div>
    </div>
  )
}

const KEYS: [string, [string, string][]][] = [
  ['Anywhere', [['Ctrl K', 'Find a page, profile, app, setting or date'], ['Alt 1 – 4', 'Dashboard, Blocking, Partners, Settings'], ['Alt ←', 'Back'], ['↑ ↓', 'Move through a list'], ['Right-click', 'A row’s menu'], ['Esc', 'Close or cancel'], ['?', 'This list']]],
  ['Dashboard', [['D  W  M  C', 'Day, week, month, any dates'], ['← →', 'The period before or after'], ['T', 'Back to today'], ['/', 'Search titles, sites and channels'], ['+  −  0', 'Zoom the timeline, or show the whole day']]],
  ['Blocking and Categories', [['N', 'New profile or category']]],
]

function Keys({ onClose }: { onClose: () => void }) {
  return (
    <Dialog title="Keyboard shortcuts" onClose={onClose} width={560} close className="keys">
      {KEYS.map(([title, rows]) => (
        <section key={title}>
          <h3>{title}</h3>
          <dl>{rows.map(([k, what]) => <div key={k}><dt>{what}</dt><dd>{k.split('  ').map((x) => <kbd key={x}>{x}</kbd>)}</dd></div>)}</dl>
        </section>
      ))}
    </Dialog>
  )
}
