// The day in order: one lane per computer or phone, every app and site where it happened.
// Coloured by app (the top ones get their own colour) or by how you rated the time.
// A zoom bar under it works like an editor's timeline: stretch it to see more of the day (all 24 hours
// at the widest), shrink it to look closer, drag it along. On a phone, swipe the lanes to move along
// and pinch them to zoom (Build 29).
// Zooming never renders the lanes again: each block carries its minutes from the day's start
// (data-s, data-d) and a pinch frame only writes their left and width (place()). A second finger
// anywhere on the screen joins a pinch begun on the lanes.
import { createContext, memo, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { createPortal } from 'react-dom'
import type { Device } from '../../../shared/model'
import { bandOf, fmtDuration, lineOf, makeCategorizer, pathOf, ratingOf, UNCATEGORIZED, type CategoryIndex, type Item } from '../../../shared/stats'
import { evRow, laneOf, type Activity, type Ev } from '../../../shared/overlap'
import { socialSite, videoTitles, youTubeVideoId } from '../../../shared/breakdown'
import { deviceIcon, shortDevice } from '../report/parts'
import { AppMark } from '../ui/AppMark'
import { Icon } from '../ui/Icon'
import { cx, useNarrow } from '../ui/kit'
import { rateColor } from './worth'
import { useLens, type Scope } from '../lens'

export type ColorBy = 'apps' | 'worth' | 'plain'
export const TOP_COLORS = 8

/** Something inside an item (a channel, a video, a window title) and when it happened. */
export interface Locate { key: string; spans: [number, number][] }

/**
 * What a block of time is called and what it belongs to. A partner who doesn't share apps shows
 * their categories instead (or only how the time was rated, if they don't share categories either).
 */
export function blockOf(e: Ev, c: string, idx: CategoryIndex, scope: Scope): { key: string; label: string } {
  if (scope.apps) { const l = lineOf(e, c); return { key: l.key, label: l.label } }
  if (!scope.categories) { const b = bandOf(ratingOf(c, idx)); return { key: `w:${b.id}`, label: b.name } }
  return { key: `cat:${c}`, label: c === UNCATEGORIZED ? 'Not sorted' : pathOf(c, idx).map((x) => x.name).join(' › ') }
}

/** Colour for an item in "apps" mode: its rank among the day's top items. */
export function appColor(rank: number): string {
  return rank >= 0 && rank < TOP_COLORS ? `var(--tl-${rank + 1})` : 'var(--tl-other)'
}

interface Block {
  key: string
  start: number
  end: number
  label: string
  title: string
  /** Time per title inside the block (ms), so the block is named by what filled most of it. */
  titles?: Map<string, number>
  cat: string
  color: string
  /** Its icon, on computers, where the block is wide enough to hold one. */
  mark?: { app: string; domain: string | null; web: boolean }
}

const HOUR = 3600_000
const MIN = 60_000
/** The closest you can zoom in. */
const MIN_VIEW = 10 * MIN
/** Phones: how much of the day "zoom to now" shows, centred on the latest activity (F-004). */
export const NOW_WINDOW = 60 * MIN
/** How long the view takes to ease to "now" or the whole day (a sheet-sized move, DESIGN.md). */
const EASE_MS = 300
/** --ease, cubic-bezier(0.2, 0, 0, 1), as a function of time (0–1) for frames drawn in JS. */
function ease(t: number): number {
  const x1 = 0.2, y1 = 0, x2 = 0, y2 = 1
  const bx = (u: number) => 3 * u * (1 - u) ** 2 * x1 + 3 * u ** 2 * (1 - u) * x2 + u ** 3
  const by = (u: number) => 3 * u * (1 - u) ** 2 * y1 + 3 * u ** 2 * (1 - u) * y2 + u ** 3
  let lo = 0, hi = 1
  for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (bx(m) < t) lo = m; else hi = m }
  return by((lo + hi) / 2)
}
const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
const STEPS = [5, 10, 15, 30, 60, 120, 180, 360].map((m) => m * MIN)

const HM = new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit' })
const H = new Intl.DateTimeFormat([], { hour: 'numeric' })
function clock(ms: number) {
  return HM.format(ms)
}

export function Timeline({ act, items, idx, devices, dayStartMs, isToday, colorBy, selected, onSelect, locate = null, hover = null }: {
  act: Activity
  items: Item[]
  idx: CategoryIndex
  devices: Map<string, Device>
  dayStartMs: number
  isToday: boolean
  colorBy: ColorBy
  selected: string | null
  onSelect: (key: string | null) => void
  locate?: Locate | null
  hover?: string | null
}) {
  const { scope } = useLens()
  const [tip, setTip] = useState<{ b: Block; x: number; y: number } | null>(null)
  /** The stretched view, or null for "fit what happened". */
  const [win, setWin] = useState<[number, number] | null>(null)
  const axisRef = useRef<HTMLDivElement>(null)
  const viewRef = useRef<HTMLDivElement>(null)
  const rank = useMemo(() => new Map(items.map((it, i) => [it.key, i])), [items])
  const desk = !useNarrow()
  const dayEnd = dayStartMs + 24 * HOUR

  const { lanes, from, to, lastAt } = useMemo(() => {
    const cat = makeCategorizer(idx)
    const byLane = new Map<string, Block[]>()
    // A YouTube video goes by its own title, not the previous video's title it showed for a second.
    const vt = videoTitles(act.events.filter((e) => socialSite(e.domain) === 'youtube').map((e) => ({ title: e.title, url: e.url, seconds: (e.e - e.s) / 1000 })))
    const titleOf = (e: Ev) => {
      const vid = vt.size && e.url && socialSite(e.domain) === 'youtube' ? youTubeVideoId(e.url) : null
      return ((vid && vt.get(vid)) || e.title || '').trim()
    }
    let lo = Infinity
    let hi = -Infinity
    // Pieces are already one thing at a time per machine (shared/overlap.ts).
    for (const p of act.pieces) {
      const e = act.events[p.i]
      const c = cat(evRow(e))
      const { key, label } = blockOf(e, c, idx, scope)
      const color = colorBy === 'worth' || !scope.apps ? rateColor(ratingOf(c, idx)) : appColor(rank.get(key) ?? -1)
      // Apps counted in the background get a lane of their own under their computer.
      const lane = laneOf(e, act.machine)
      const list = byLane.get(lane) ?? []
      const title = titleOf(e)
      list.push({ key, start: p.s, end: p.e, label, title, titles: new Map(title ? [[title, p.e - p.s]] : []), cat: c, color, mark: scope.apps ? { app: e.app, domain: e.domain ?? null, web: !!e.domain } : undefined })
      byLane.set(lane, list)
      lo = Math.min(lo, p.s)
      hi = Math.max(hi, p.e)
    }
    // Back-to-back pieces of the same thing are one block.
    for (const [lane, list] of byLane) {
      list.sort((a, b) => a.start - b.start)
      const out: Block[] = []
      for (const b of list) {
        const last = out[out.length - 1]
        if (last && last.key === b.key && b.start - last.end < 90_000) {
          last.end = Math.max(last.end, b.end)
          for (const [t, ms] of b.titles ?? []) last.titles!.set(t, (last.titles!.get(t) ?? 0) + ms)
        } else out.push({ ...b, titles: new Map(b.titles) })
      }
      // Named by the title that filled most of it, and says when other pages were in it too.
      for (const b of out) {
        const ts = [...(b.titles ?? [])].sort((x, y) => y[1] - x[1])
        b.title = ts.length ? (ts.length > 1 ? `${ts[0][0]} and ${ts.length - 1} more` : ts[0][0]) : ''
      }
      byLane.set(lane, out)
    }
    // Where "zoom to now" centres: now on today, the end of the last thing done on a past day.
    const lastAt = isToday ? Math.max(hi, Date.now()) : hi
    if (isToday) hi = Math.max(hi, Date.now())
    let from = Math.max(dayStartMs, Math.floor((lo - dayStartMs) / HOUR) * HOUR + dayStartMs)
    let to = Math.min(dayStartMs + 24 * HOUR, Math.ceil((hi - dayStartMs) / HOUR) * HOUR + dayStartMs)
    if (!isFinite(from) || !isFinite(to)) return { lanes: [], from: dayStartMs, to: dayStartMs + 24 * HOUR, lastAt: dayStartMs }
    while (to - from < 6 * HOUR) {
      if (to < dayStartMs + 24 * HOUR) to += HOUR
      if (to - from < 6 * HOUR && from > dayStartMs) from -= HOUR
      if (from <= dayStartMs && to >= dayStartMs + 24 * HOUR) break
    }
    const order = (id: string) => (devices.get(id.split('#')[0])?.kind === 'android' ? 2 : 0) + (id.includes('#bg:') ? 1 : 0)
    const lanes = [...byLane.entries()].sort((a, b) => order(a[0]) - order(b[0]) || a[0].localeCompare(b[0]))
    return { lanes, from, to, lastAt }
  }, [act, devices, idx, colorBy, rank, dayStartMs, isToday, scope])

  const [vFrom, vTo] = win ?? [from, to]
  const vSpan = vTo - vFrom

  /** The view moved or resized to stay inside the day and no tighter than ten minutes. */
  const clamp = (a: number, b: number): [number, number] => {
    let w = Math.min(24 * HOUR, Math.max(MIN_VIEW, b - a))
    const s = Math.max(dayStartMs, Math.min(dayEnd - w, a))
    w = Math.min(w, dayEnd - s)
    return [s, s + w]
  }
  // An eased move to "now" or the whole day; any move of the person's own (pinch, swipe, the zoom bar,
  // the wheel) stops it where it is.
  const anim = useRef(0)
  const setView = (a: number, b: number) => {
    cancelAnimationFrame(anim.current)
    const [s, e] = clamp(a, b)
    setWin(Math.abs(s - from) < 1000 && Math.abs(e - to) < 1000 ? null : [s, e])
  }
  /** Eases the view to [target] (null: the whole day) in EASE_MS; with reduced motion it's there at once. */
  const glide = (target: [number, number] | null) => {
    cancelAnimationFrame(anim.current)
    const [a1, b1] = target ?? [from, to]
    const [a0, b0] = [vFrom, vTo]
    const done = () => setWin(target)
    if (reducedMotion()) { done(); return }
    const t0 = performance.now()
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / EASE_MS)
      if (t >= 1) { done(); return }
      const k = ease(t)
      setWin([a0 + (a1 - a0) * k, b0 + (b1 - b0) * k])
      anim.current = requestAnimationFrame(step)
    }
    anim.current = requestAnimationFrame(step)
  }
  useEffect(() => () => cancelAnimationFrame(anim.current), [])
  // Phones (F-004): one button, two steps. Anywhere but "now", it goes to a NOW_WINDOW around the latest
  // activity; at "now", back to the whole day. Its icon and name say what the next tap does.
  const nowView = clamp(lastAt - NOW_WINDOW / 2, lastAt + NOW_WINDOW / 2)
  const atNow = !!win && Math.abs(win[0] - nowView[0]) < MIN && Math.abs(win[1] - nowView[1]) < MIN
  const zoomStep = () => glide(atNow ? null : nowView)
  const zoomAt = (factor: number, frac: number) => {
    const w = Math.min(24 * HOUR, Math.max(MIN_VIEW, vSpan * factor))
    const at = vFrom + frac * vSpan
    setView(at - frac * w, at - frac * w + w)
  }
  // Wheel: Ctrl/⌘ zooms around the pointer, a sideways wheel (or Shift) moves along.
  const latest = useRef({ vFrom, vSpan, zoomAt, setView, clamp, glide })
  latest.current = { vFrom, vSpan, zoomAt, setView, clamp, glide }
  useEffect(() => {
    const el = axisRef.current?.closest('.tl2') as HTMLElement | null
    if (!el) return
    const h = (e: WheelEvent) => {
      const tr = axisRef.current?.getBoundingClientRect()
      if (!tr || !tr.width) return
      const L = latest.current
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault()
        L.zoomAt(e.deltaY > 0 ? 1.25 : 0.8, Math.min(1, Math.max(0, (e.clientX - tr.left) / tr.width)))
      } else if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        e.preventDefault()
        const d = ((e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX) / tr.width) * L.vSpan
        L.setView(L.vFrom + d, L.vFrom + d + L.vSpan)
      }
    }
    el.addEventListener('wheel', h, { passive: false })
    return () => el.removeEventListener('wheel', h)
  }, [lanes.length])

  // Mouse: drag across the lanes to look closer at just that stretch (a click still picks a block, and
  // double-click shows the whole day again). A hairline follows the pointer and says the time.
  const band = useRef<HTMLElement>(null)
  const dragging = useRef(false)
  const hair = useRef<HTMLElement>(null)
  useEffect(() => {
    const box = viewRef.current
    if (!box || !desk) return
    let from = -1, on = false
    const at = (e: PointerEvent) => { const r = axisRef.current!.getBoundingClientRect(); return { r, x: Math.max(0, Math.min(r.width, e.clientX - r.left)) } }
    const time = (x: number, w: number) => latest.current.vFrom + (x / w) * latest.current.vSpan
    const down = (e: PointerEvent) => { if (e.pointerType !== 'mouse' || e.button) return; const { r, x } = at(e); if (e.clientX >= r.left) { from = x; on = false } }
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      const { r, x } = at(e)
      const off = e.clientX < r.left || (from < 0 && !box.contains(e.target as Node))
      if (hair.current) { hair.current.hidden = off; hair.current.style.left = `${x}px`; hair.current.dataset.t = clock(time(x, r.width)) }
      if (from < 0) return
      if (!on && Math.abs(x - from) > 6) { on = dragging.current = true; setTip(null) }
      if (on && band.current) { band.current.hidden = false; band.current.style.left = `${Math.min(x, from)}px`; band.current.style.width = `${Math.abs(x - from)}px`; e.preventDefault() }
    }
    const up = (e: PointerEvent) => {
      if (on) {
        const { r, x } = at(e)
        const [a, b] = [time(Math.min(x, from), r.width), time(Math.max(x, from), r.width)]
        if (b - a > MIN) { const m = (a + b) / 2, w = Math.max(b - a, MIN_VIEW); latest.current.glide(latest.current.clamp(m - w / 2, m + w / 2)) }
        // The click that ends a drag picks nothing.
        swiped.current = true
        window.setTimeout(() => { swiped.current = false })
      }
      from = -1; on = dragging.current = false
      if (band.current) band.current.hidden = true
    }
    const leave = () => { if (from < 0 && hair.current) hair.current.hidden = true }
    const whole = () => latest.current.glide(null)
    box.addEventListener('pointerdown', down)
    box.addEventListener('pointerleave', leave)
    box.addEventListener('dblclick', whole)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    return () => { box.removeEventListener('pointerdown', down); box.removeEventListener('pointerleave', leave); box.removeEventListener('dblclick', whole); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up) }
  }, [lanes.length, desk])

  // Touch: swipe sideways on the lanes to move along the day, pinch to zoom. An up-and-down swipe
  // still scrolls the page; a tap still picks a block. A gesture starts on the lanes; once it has, a
  // second finger anywhere on the screen makes it a pinch (zooming out starts with the fingers apart,
  // and the lanes are only a few rows tall). Moves are applied once per frame.
  const swiped = useRef(false)
  useEffect(() => {
    const el = axisRef.current?.closest('.tl2')?.querySelector('.tl2-lanes') as HTMLElement | null
    if (!el) return
    const pts = new Map<number, number>()
    let g: { mode: 'pan' | 'pinch' | null; x0: number; y0: number; from: number; span: number; d0: number; mid: number } | null = null
    let frame = 0
    let next: [number, number] | null = null
    const flush = () => { frame = 0; if (next) { latest.current.setView(next[0], next[1]); next = null } }
    const view = (a: number, b: number) => { next = latest.current.clamp(a, b); if (!frame) frame = requestAnimationFrame(flush) }
    // Where the view is, counting a move that hasn't been drawn yet.
    const cur = () => (next ? { vFrom: next[0], vSpan: next[1] - next[0] } : latest.current)
    const width = () => axisRef.current?.getBoundingClientRect() ?? null
    const start = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') return
      if (!pts.size) {
        if (!el.contains(e.target as Node)) return
        window.addEventListener('pointerdown', start, true)
        window.addEventListener('pointermove', move, true)
        window.addEventListener('pointerup', up, true)
        window.addEventListener('pointercancel', up, true)
      }
      if (pts.has(e.pointerId)) return
      pts.set(e.pointerId, e.clientX)
      const L = cur()
      if (pts.size === 1) { g = { mode: null, x0: e.clientX, y0: e.clientY, from: L.vFrom, span: L.vSpan, d0: 0, mid: 0 }; swiped.current = false }
      else if (pts.size === 2 && g) {
        const [a, b] = [...pts.values()]
        const tr = width()
        g = { ...g, mode: 'pinch', from: L.vFrom, span: L.vSpan, d0: Math.max(24, Math.abs(a - b)), mid: tr ? Math.min(1, Math.max(0, ((a + b) / 2 - tr.left) / tr.width)) : 0.5 }
        swiped.current = true
        setTip(null)
      }
    }
    const move = (e: PointerEvent) => {
      if (!g || !pts.has(e.pointerId)) return
      pts.set(e.pointerId, e.clientX)
      const tr = width()
      if (!tr?.width) return
      if (g.mode === null) {
        const dx = e.clientX - g.x0, dy = e.clientY - g.y0
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { g = null; pts.clear(); stop(); return }
        if (Math.abs(dx) > 8) { g.mode = 'pan'; swiped.current = true; setTip(null) }
      }
      if (g.mode === 'pan') {
        const dt = -((e.clientX - g.x0) / tr.width) * g.span
        view(g.from + dt, g.from + dt + g.span)
      } else if (g.mode === 'pinch' && pts.size >= 2) {
        const [a, b] = [...pts.values()]
        const w = Math.min(24 * HOUR, Math.max(MIN_VIEW, g.span * (g.d0 / Math.max(24, Math.abs(a - b)))))
        const at = g.from + g.mid * g.span
        view(at - g.mid * w, at - g.mid * w + w)
      }
    }
    const up = (e: PointerEvent) => {
      if (!pts.delete(e.pointerId)) return
      if (!pts.size) { g = null; stop() }
      else if (g?.mode === 'pinch') { const L = cur(); const [x] = [...pts.values()]; g = { ...g, mode: 'pan', x0: x, from: L.vFrom, span: L.vSpan } }
    }
    const stop = () => {
      window.removeEventListener('pointerdown', start, true)
      window.removeEventListener('pointermove', move, true)
      window.removeEventListener('pointerup', up, true)
      window.removeEventListener('pointercancel', up, true)
    }
    el.addEventListener('pointerdown', start)
    return () => { el.removeEventListener('pointerdown', start); stop(); cancelAnimationFrame(frame) }
  }, [lanes.length])

  const used = useMemo(() => lanes.flatMap(([, blocks]) => blocks), [lanes])
  const step = STEPS.find((s) => vSpan / s <= 10) ?? 6 * HOUR
  const pick = useRef(onSelect)
  pick.current = onSelect
  const onBlock = useCallback((b: Block) => {
    if (swiped.current) { swiped.current = false; return }
    if (!b.key.startsWith('w:')) pick.current(selected === b.key ? null : b.key)
  }, [selected])
  const onTip = useCallback((b: Block, x: number, y: number) => { if (!dragging.current) setTip({ b, x, y }) }, [])

  useLayoutEffect(() => { if (viewRef.current) place(viewRef.current, (vFrom - dayStartMs) / MIN, (100 * MIN) / vSpan) })

  if (!lanes.length) return <div className="tl2-empty t-bm c-muted">Nothing yet.</div>
  const pct = (t: number) => ((t - vFrom) / vSpan) * 100
  const ticks: number[] = []
  for (let t = Math.ceil((vFrom - dayStartMs) / step) * step + dayStartMs; t <= vTo; t += step) if (pct(t) > 1 && pct(t) < 99) ticks.push(t)
  const label = (t: number) => (step < HOUR ? HM : H).format(t)
  const focus = locate?.key ?? hover ?? selected
  const nowPct = pct(Date.now())
  const grid = ticks.map((t) => [t, pct(t)] as [number, number])

  return (
    <div className="tl2" onPointerLeave={() => setTip(null)}>
      <div className="tl2-axis">
        <span />
        <div className="ticks" ref={axisRef}>
          {ticks.map((t) => <span key={t} style={{ left: `${pct(t)}%` }}>{label(t)}</span>)}
          {desk && isToday && nowPct > 0 && nowPct < 100 && <b className="now-lab" style={{ left: `min(${nowPct}%, 100% - 28px)` }}>{clock(Date.now())}</b>}
          {desk && <i className="hair" ref={hair} hidden />}
          {desk && <i className="band" ref={band} hidden />}
        </div>
      </div>
      <Grid.Provider value={grid}>
        <div className="tl2-view" ref={viewRef}>
          <Lanes lanes={lanes} devices={devices} day={dayStartMs} focus={focus} selected={selected} locate={locate} isToday={isToday} marks={desk} onBlock={onBlock} onTip={onTip} />
        </div>
      </Grid.Provider>
      <ZoomBar day={[dayStartMs, dayEnd]} view={[vFrom, vTo]} fit={win === null} used={used} marks={locate?.spans ?? []} onView={setView} onZoom={(f) => zoomAt(f, 0.5)} onFit={() => (desk ? glide(null) : setWin(null))} desk={desk}
        next={atNow ? 'fit' : 'now'} nowLabel={isToday ? 'Zoom to now' : 'Zoom to the last activity'} onStep={zoomStep} />
      {tip && createPortal(
        <div className="tl2-tip" style={{ left: Math.min(tip.x + 14, window.innerWidth - 336), top: tip.y + 16 }}>
          <div className="row gap-8"><i className="sw" style={{ background: tip.b.color }} /><b className="ellipsis">{tip.b.label}</b><span className="spacer" /><span className="t-num">{fmtDuration((tip.b.end - tip.b.start) / 1000)}</span></div>
          {tip.b.title && tip.b.title !== tip.b.label && <div className="ttl">{tip.b.title}</div>}
          <div className="meta">{clock(tip.b.start)} – {clock(tip.b.end)}{tip.b.cat !== UNCATEGORIZED && scope.categories && scope.apps ? ` · ${pathOf(tip.b.cat, idx).map((c) => c.name).join(' › ')}` : ''}</div>
        </div>,
        document.body,
      )}
    </div>
  )
}

/** Minutes from the day's start, read by place(). */
const at = (ms: number, day: number) => ({ 'data-s': (ms - day) / MIN })
const span = (a: number, b: number, day: number) => ({ 'data-s': (a - day) / MIN, 'data-d': (b - a) / MIN })

/** What place() last left in view: anything else is parked off the track and not touched again. */
const shown = new WeakSet<HTMLElement>()
/** Puts every block, mark and the now line where the view [v0, v0 + 100 / k minutes] shows it. */
function place(root: HTMLElement, v0: number, k: number) {
  const v1 = v0 + 100 / k
  for (const el of root.querySelectorAll<HTMLElement>('[data-s]')) {
    const s = Number(el.dataset.s), d = Number(el.dataset.d ?? 0)
    if (s + d < v0 - 1 || s > v1 + 1) {
      if (shown.delete(el)) el.style.left = '-200%'
      continue
    }
    shown.add(el)
    el.style.left = `${(s - v0) * k}%`
    if (el.dataset.d) el.style.width = `${d * k}%`
  }
}

/**
 * The lanes and their blocks. They depend on the day and what's picked, never on the view, so a
 * pinch or a swipe doesn't render them again.
 */
/** The grid lines in view (% across): read by each track without rendering the lanes again. */
const Grid = createContext<[number, number][]>([])
function GridLines() {
  return <>{useContext(Grid).map(([t, x]) => <i key={t} className="grid" style={{ left: `${x}%` }} />)}</>
}

const Lanes = memo(function Lanes({ lanes, devices, day, focus, selected, locate, isToday, marks, onBlock, onTip }: {
  lanes: [string, Block[]][]; devices: Map<string, Device>; day: number; focus: string | null; selected: string | null
  locate: Locate | null; isToday: boolean; marks: boolean; onBlock: (b: Block) => void; onTip: (b: Block, x: number, y: number) => void
}) {
  const now = Date.now()
  return (
    <div className="tl2-lanes">
      {lanes.map(([id, blocks]) => {
        const bg = id.includes('#bg:')
        const d = devices.get(id.split('#')[0])
        return (
          <div className={cx('tl2-lane', bg && 'bg')} key={id}>
            <div className="who" data-tip={bg ? 'Counted in the background' : undefined}>
              <Icon name={bg ? 'subdir' : deviceIcon(d?.kind)} size={16} /><span className="ellipsis">{bg ? blocks[0]?.label : shortDevice(d)}</span>
            </div>
            <div className="track">
              <GridLines />
              {blocks.map((b, i) => (
                <button type="button" key={i} className={cx('blk', focus && b.key !== focus && 'dim', selected === b.key && 'sel')}
                  {...span(b.start, b.end, day)} style={{ background: b.color }}
                  onPointerMove={(e) => { if (e.pointerType !== 'touch') onTip(b, e.clientX, e.clientY) }}
                  onClick={() => onBlock(b)}
                  aria-label={`${b.label}, ${clock(b.start)} to ${clock(b.end)}`}>
                  {marks && b.mark && <span className="blk-mark" aria-hidden><AppMark label={b.label} domain={b.mark.domain} app={b.mark.app} web={b.mark.web} size={20} /><span className="blk-name">{b.label}</span></span>}
                </button>
              ))}
              {locate && blocks.filter((b) => b.key === locate.key).flatMap((b, bi) => locate.spans.map(([a, z], si) => {
                const lo = Math.max(a, b.start), hi = Math.min(z, b.end)
                return hi > lo ? <i key={`${bi}-${si}`} className="loc" {...span(lo, hi, day)} /> : null
              }))}
              {isToday && now > day && <i className="now" {...at(now, day)} />}
            </div>
          </div>
        )
      })}
    </div>
  )
})

/**
 * The zoom bar: the whole day is the track, the lighter stretch is what the timeline shows. Pull either
 * end to show more or less, drag the middle to move along, double-click to fit the day's activity again.
 * What happened is drawn faintly inside it, and the moments you're hovering in "Where your time went".
 */
function ZoomBar({ day, view, fit, used, marks, desk, onView, onZoom, onFit, next, nowLabel, onStep }: {
  day: [number, number]
  view: [number, number]
  fit: boolean
  used: Block[]
  marks: [number, number][]
  /** Computers: + − 0 on the keyboard do what the buttons do. */
  desk?: boolean
  onView: (a: number, b: number) => void
  onZoom: (factor: number) => void
  onFit: () => void
  /** Phones: what the zoom button does next, and doing it. */
  next: 'now' | 'fit'; nowLabel: string; onStep: () => void
}) {
  const track = useRef<HTMLDivElement>(null)
  const total = day[1] - day[0]
  const f = (t: number) => ((t - day[0]) / total) * 100
  const drag = (mode: 'a' | 'b' | 'move') => (e: RPointerEvent) => {
    const el = track.current
    if (!el) return
    e.preventDefault()
    e.stopPropagation()
    const w = el.getBoundingClientRect().width
    const x0 = e.clientX
    const [a0, b0] = view
    const target = e.currentTarget as HTMLElement
    target.setPointerCapture(e.pointerId)
    const move = (ev: PointerEvent) => {
      const dt = ((ev.clientX - x0) / w) * total
      if (mode === 'move') onView(a0 + dt, b0 + dt)
      else if (mode === 'a') onView(Math.min(a0 + dt, b0 - MIN_VIEW), b0)
      else onView(a0, Math.max(b0 + dt, a0 + MIN_VIEW))
    }
    const up = () => { target.removeEventListener('pointermove', move); target.removeEventListener('pointerup', up); target.removeEventListener('pointercancel', up) }
    target.addEventListener('pointermove', move)
    target.addEventListener('pointerup', up)
    target.addEventListener('pointercancel', up)
  }
  const jump = (e: RPointerEvent) => {
    const el = track.current
    if (!el || e.target !== el) return
    const r = el.getBoundingClientRect()
    const mid = day[0] + ((e.clientX - r.left) / r.width) * total
    const half = (view[1] - view[0]) / 2
    onView(mid - half, mid + half)
  }
  return (
    <div className="tl2-zoom">
      <div className="zbtns">
        {/* Phones: now ↔ the whole day (the zoom buttons are for computers). Always live: there's always a next step.
            Computers have the room for one button each. */}
        {desk ? <button type="button" className="ibtn state sm" aria-label={nowLabel} data-tip={nowLabel} onClick={onStep} disabled={next === 'fit'}><Icon name="schedule" /></button>
          : <button type="button" className="ibtn state sm zfit" aria-label={next === 'now' ? nowLabel : 'Show the whole day'} onClick={onStep}><Icon name={next === 'now' ? 'schedule' : 'fit'} /></button>}
        {desk && <button type="button" className="ibtn state sm" aria-label="Whole day" data-tip="Whole day (0)" data-key="0" onClick={onFit} disabled={fit}><Icon name="fit" /></button>}
        <button type="button" className="ibtn state sm" aria-label="Zoom out" data-tip="Zoom out (−)" data-key="-" onClick={() => onZoom(2)} disabled={view[1] - view[0] >= total}><Icon name="remove" /></button>
        <button type="button" className="ibtn state sm" aria-label="Zoom in" data-tip="Zoom in (+)" data-key="+" onClick={() => onZoom(0.5)} disabled={view[1] - view[0] <= MIN_VIEW}><Icon name="add" /></button>
      </div>
      <div className="zbar" ref={track} onPointerDown={jump} data-fit={fit || undefined}>
        <Used used={used} day={day[0]} total={total} />
        {marks.map(([a, z], i) => <i key={`m${i}`} className="m" style={{ left: `${f(a)}%`, width: `max(2px, ${((z - a) / total) * 100}%)` }} />)}
        <div className="zthumb" style={{ left: `${f(view[0])}%`, width: `${((view[1] - view[0]) / total) * 100}%` }} onPointerDown={drag('move')} onDoubleClick={onFit}
          aria-label={`Showing ${clock(view[0])} to ${clock(view[1])}`}>
          <span className="zh a" onPointerDown={drag('a')} role="slider" aria-label="Start of view" aria-valuenow={Math.round(view[0])} />
          <span className="zh b" onPointerDown={drag('b')} role="slider" aria-label="End of view" aria-valuenow={Math.round(view[1])} />
        </div>
      </div>
    </div>
  )
}

/** What happened, drawn faintly in the zoom bar: the same for every view of the day. */
const Used = memo(function Used({ used, day, total }: { used: Block[]; day: number; total: number }) {
  return <>{used.map((b, i) => <i key={i} className="u" style={{ left: `${((b.start - day) / total) * 100}%`, width: `max(1px, ${((b.end - b.start) / total) * 100}%)` }} />)}</>
})
