// A rule's value box. For "YouTube channel" and "Subreddit" it searches every channel or subreddit
// you've had time in (any day, any rating) or named in a rule: name, handle, time and the category
// it lands in now. You can still type anything (a handle it hasn't seen, a word for "contains").
// For "App" it searches the apps on your phones and PCs, by name, with their icons, and keeps the
// app's id. The other kinds are a plain box. Used by the PC rule list and the phone's rule rows and sheet.
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { searchIndex, channelIndex, redditIndex, type IndexEntry } from '../../../../shared/valueIndex'
import type { Field } from '../../../../shared/rules'
import { categorize, fmtDuration, pathOf, UNCATEGORIZED } from '../../../../shared/stats'
import { useStore } from '../../store'
import { supabase } from '../../supabase'
import { cx } from '../../ui/kit'
import { AppMark } from '../../ui/AppMark'
import { isPhoneApp } from '../../../../shared/model'
import { useComputerApps, usePhoneApps, type ComputerApp } from '../../activity/apps'

type Searchable = 'ytChannel' | 'reddit'
export const searchable = (f: Field): f is Searchable => f === 'ytChannel' || f === 'reddit'

// Tracked time, read once a session per account the first time a box opens (only the columns needed).
type Rows = { raw?: string | null; url?: string | null; title?: string | null; seconds: number }[]
const loaded = new Map<string, Promise<Rows>>()

async function readAll(field: Searchable): Promise<Rows> {
  const out: Rows = []
  for (let i = 0; i < 40; i++) {
    const base = supabase.from('usage_events')
    const res = field === 'ytChannel'
      ? await base.select('yt_channel,duration_s').not('yt_channel', 'is', null).order('id').range(i * 1000, i * 1000 + 999)
      : await base.select('url,title,duration_s').or('domain.ilike.*reddit.com,app.ilike.*reddit*').order('id').range(i * 1000, i * 1000 + 999)
    if (res.error) throw new Error(res.error.message)
    const data = (res.data ?? []) as { yt_channel?: string | null; url?: string | null; title?: string | null; duration_s: number }[]
    for (const r of data) out.push({ raw: r.yt_channel, url: r.url, title: r.title, seconds: r.duration_s ?? 0 })
    if (data.length < 1000) break
  }
  return out
}

/** The index for a kind of rule; null until the first read answers (it starts when [active]). */
export function useValueIndex(field: Searchable, active: boolean): IndexEntry[] | null {
  const { session, categories, blockSets } = useStore()
  const user = session?.user.id ?? ''
  const [rows, setRows] = useState<Rows | null>(null)
  useEffect(() => {
    if (!active || !user || rows) return
    const key = `${user}|${field}`
    if (!loaded.has(key)) loaded.set(key, readAll(field).catch(() => { loaded.delete(key); return [] }))
    let live = true
    void loaded.get(key)!.then((r) => { if (live) setRows(r) })
    return () => { live = false }
  }, [active, user, field, rows])
  return useMemo(() => {
    if (!rows) return null
    const rules = [...categories.flatMap((c) => c.rules ?? []), ...blockSets.flatMap((b) => b.config?.block ?? [])]
      .filter((r) => r.field === field)
    return field === 'ytChannel' ? channelIndex(rows, rules) : redditIndex(rows, rules)
  }, [rows, categories, blockSets, field])
}

export function ValueInput({ field, value, onChange, onPick, placeholder, disabled, ariaLabel, className, mono = true, autoFocus }: {
  field: Field; value: string; onChange: (v: string) => void
  /** A suggestion picked: the value to store and, for a channel, its name. */
  onPick?: (value: string, label?: string) => void
  placeholder?: string; disabled?: boolean; ariaLabel?: string; className?: string; mono?: boolean; autoFocus?: boolean
}) {
  const plain = (
    <input className={mono ? 'mono' : undefined} value={value} disabled={disabled} placeholder={placeholder} aria-label={ariaLabel} autoFocus={autoFocus}
      autoCapitalize="off" autoCorrect="off" spellCheck={false} onChange={(e) => onChange(e.target.value)} />
  )
  if (field === 'app') return <AppCombo value={value} onChange={onChange} onPick={onPick} placeholder={placeholder} disabled={disabled} ariaLabel={ariaLabel} className={className} autoFocus={autoFocus} />
  if (!searchable(field)) return <div className={cx('field', className)}>{plain}</div>
  return <Combo field={field} value={value} onChange={onChange} onPick={onPick} placeholder={placeholder} disabled={disabled} ariaLabel={ariaLabel} className={className} mono={mono} autoFocus={autoFocus} />
}

function Combo({ field, value, onChange, onPick, placeholder, disabled, ariaLabel, className, mono, autoFocus }: {
  field: Searchable; value: string; onChange: (v: string) => void; onPick?: (value: string, label?: string) => void
  placeholder?: string; disabled?: boolean; ariaLabel?: string; className?: string; mono?: boolean; autoFocus?: boolean
}) {
  const { catIndex } = useStore()
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  // Searching waits for a short pause in typing.
  const [q, setQ] = useState(value)
  useEffect(() => { const t = window.setTimeout(() => setQ(value), 120); return () => window.clearTimeout(t) }, [value])
  const idx = useValueIndex(field, open)
  const hits = useMemo(() => (idx ? searchIndex(idx, q, 8) : []), [idx, q])
  useEffect(() => setActive(-1), [q])
  const id = useId()
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const out = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', out, true)
    return () => document.removeEventListener('pointerdown', out, true)
  }, [open])
  const where = (e: IndexEntry) => {
    // Where watching it lands now (on the site, so a site rule counts too).
    const cat = categorize(field === 'ytChannel' ? { ytChannel: e.raw, domain: 'youtube.com', url: 'https://www.youtube.com/watch' }
      : { reddit: e.value, domain: 'reddit.com', url: `https://www.reddit.com/${e.value}/` }, catIndex)
    return cat === UNCATEGORIZED ? 'Not sorted' : pathOf(cat, catIndex).map((c) => c.name).join(' › ')
  }
  const pick = (e: IndexEntry) => {
    setOpen(false)
    if (onPick) onPick(e.value, e.name !== e.value ? e.name : undefined)
    else onChange(e.value)
  }
  const noun = field === 'ytChannel' ? 'channel' : 'subreddit'
  const seen = field === 'ytChannel' ? 'watched' : 'visited'
  return (
    <div className={cx('field combo', className)} ref={box}>
      <input className={mono ? 'mono' : undefined} value={value} disabled={disabled} placeholder={placeholder} aria-label={ariaLabel}
        role="combobox" aria-expanded={open} aria-controls={`${id}-list`} aria-autocomplete="list"
        aria-activedescendant={open && active >= 0 ? `${id}-${active}` : undefined}
        autoCapitalize="off" autoCorrect="off" spellCheck={false} autoFocus={autoFocus}
        onFocus={() => setOpen(true)} onClick={() => setOpen(true)}
        onChange={(e) => { onChange(e.target.value); setOpen(true) }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((a) => Math.min(hits.length - 1, a + 1)) }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(-1, a - 1)) }
          else if (e.key === 'Enter' && open && active >= 0 && hits[active]) { e.preventDefault(); pick(hits[active]) }
          else if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false) }
          else if (e.key === 'Tab') setOpen(false)
        }} />
      {open && !disabled && (
        <div className="combo-list menu" role="listbox" id={`${id}-list`} aria-label={`Your ${noun}s`}>
          {idx == null ? <span className="combo-note t-bs c-muted">Looking through your history…</span>
            : hits.length === 0 ? <span className="combo-note t-bs c-muted">{q.trim() ? `No ${noun} you’ve ${seen} matches. It’s kept as you typed it.` : `No ${noun}s tracked yet. Type one.`}</span>
            : hits.map((e, i) => (
              <button key={e.key} type="button" role="option" id={`${id}-${i}`} aria-selected={i === active} tabIndex={-1}
                className={cx('menu-item two combo-opt', i === active && 'on')}
                onPointerDown={(ev) => ev.preventDefault()} onMouseEnter={() => setActive(i)} onClick={() => pick(e)}>
                <span className="text grow">
                  <span className="t-bm ellipsis">{e.name}{e.handle && e.handle !== e.name && <span className="c-muted mono"> {e.handle}</span>}</span>
                  <span className="t-bs c-muted ellipsis">{e.seconds > 0 ? fmtDuration(e.seconds) : 'In a rule'} · {where(e)}</span>
                </span>
              </button>
            ))}
        </div>
      )}
    </div>
  )
}

/** An app box: type a name and pick the app (its id is what's kept), or type an id it hasn't seen. */
function AppCombo({ value, onChange, onPick, placeholder, disabled, ariaLabel, className, autoFocus }: {
  value: string; onChange: (v: string) => void; onPick?: (value: string, label?: string) => void
  placeholder?: string; disabled?: boolean; ariaLabel?: string; className?: string; autoFocus?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [hits, setHits] = useState<ComputerApp[]>([])
  useEffect(() => setActive(-1), [value])
  const id = useId()
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const out = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', out, true)
    return () => document.removeEventListener('pointerdown', out, true)
  }, [open])
  const pick = (a: ComputerApp) => {
    setOpen(false)
    if (onPick) onPick(a.app, a.name !== a.app ? a.name : undefined)
    else onChange(a.app)
  }
  return (
    <div className={cx('field combo', className)} ref={box}>
      <input value={value} disabled={disabled} placeholder={placeholder ?? 'Search your apps'} aria-label={ariaLabel}
        role="combobox" aria-expanded={open} aria-controls={`${id}-list`} aria-autocomplete="list"
        aria-activedescendant={open && active >= 0 ? `${id}-${active}` : undefined}
        autoCapitalize="off" autoCorrect="off" spellCheck={false} autoFocus={autoFocus}
        onFocus={() => setOpen(true)} onClick={() => setOpen(true)}
        onChange={(e) => { onChange(e.target.value); setOpen(true) }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((a) => Math.min(hits.length - 1, a + 1)) }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(-1, a - 1)) }
          else if (e.key === 'Enter' && open && active >= 0 && hits[active]) { e.preventDefault(); pick(hits[active]) }
          else if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false) }
          else if (e.key === 'Tab') setOpen(false)
        }} />
      {open && !disabled && <AppHits id={id} q={value} active={active} setActive={setActive} onHits={setHits} onPick={pick} />}
    </div>
  )
}

/** The open list (mounted only while open, so the app lists are read only when wanted). */
function AppHits({ id, q, active, setActive, onHits, onPick }: {
  id: string; q: string; active: number; setActive: (i: number) => void; onHits: (h: ComputerApp[]) => void; onPick: (a: ComputerApp) => void
}) {
  const pc = useComputerApps()
  const phone = usePhoneApps()
  const loading = (pc.loading && !pc.apps.length) || (phone.loading && !phone.apps.length)
  const needle = q.trim().toLowerCase()
  const hits = useMemo(() => {
    const all = [...phone.apps, ...pc.apps].sort((a, b) => b.seconds - a.seconds)
    return all.filter((a) => !needle || a.name.toLowerCase().includes(needle) || a.app.toLowerCase().includes(needle)).slice(0, 8)
  }, [pc.apps, phone.apps, needle])
  useEffect(() => onHits(hits), [hits, onHits])
  return (
    <div className="combo-list menu" role="listbox" id={`${id}-list`} aria-label="Your apps">
      {hits.length === 0 ? <span className="combo-note t-bs c-muted">{loading ? 'Looking for your apps…' : needle ? 'No app of yours matches. It’s kept as you typed it.' : 'No apps recorded yet. Type an app’s name, like Photoshop.exe.'}</span>
        : hits.map((a, i) => (
          <button key={a.app} type="button" role="option" id={`${id}-${i}`} aria-selected={i === active} tabIndex={-1}
            className={cx('menu-item two combo-opt', i === active && 'on')}
            onPointerDown={(ev) => ev.preventDefault()} onMouseEnter={() => setActive(i)} onClick={() => onPick(a)}>
            <AppMark label={a.name} app={a.app} size={28} />
            <span className="text grow">
              <span className="t-bm ellipsis">{a.name}</span>
              <span className="t-bs c-muted ellipsis">{isPhoneApp(a.app) ? 'Phone' : 'PC'}{a.seconds > 0 ? ` · ${fmtDuration(a.seconds)}` : ''}</span>
            </span>
          </button>
        ))}
    </div>
  )
}
