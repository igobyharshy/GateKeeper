/**
 * The float timer on a web page (Build 53: the phone's two dark pills, app/…/timer/FloatingTimerChip.kt):
 *
 * - The timer: a clock in a dot that runs green → amber → red, and today's time on this site, or what's
 *   left of a profile's daily limit ("21:18 left"). It ticks every second while you're on the page.
 * - The count: Reels (Shorts on YouTube) while one is on screen, posts in Reddit's, X's and Instagram's
 *   feeds. With a profile's Reels or posts limit: what's left ("18 Reels left"), amber then red.
 *
 * It sits in the corner set on the dashboard (Settings › Float timer), in a closed shadow root so pages
 * can't restyle it, and steps aside in full screen. Drag it to another corner. Click it for a menu:
 * hide it for a while, never on this site, block the site for now, Quick Strict, its settings.
 * Five minutes before a limit runs out it says so once, in words, for a few seconds (and to screen readers).
 * What to show comes from the background (shared/floatTimer.ts floatView), so it reads the same as the phone.
 */
import { flowColour } from '../../shared/flowColour'
import { clockText, type FloatCorner, type FloatView } from '../../shared/floatTimer'

declare const chrome: any

interface Info {
  site: string
  view: FloatView
  /** This tab's time is counting now (it's in front and you're here). */
  running: boolean
  prefs: { format: 'clock' | 'words'; opacity: number; size: number; corner: FloatCorner; hide: number }
  quick: { signedIn: boolean; locked: boolean; until: number | null; minutes: number }
}

const PATHS = {
  timer: 'M9 1h6v2H9zM19.03 7.39l1.42-1.42c-.43-.51-.9-.99-1.41-1.41l-1.42 1.42A8.96 8.96 0 0 0 12 4a9 9 0 0 0-9 9c0 4.97 4.02 9 9 9a8.994 8.994 0 0 0 7.03-14.61M13 14h-2V8h2z',
  reels: 'M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2M9.5 16.5v-9l7 4.5z',
  posts: 'M19 13H5c-1.1 0-2 .9-2 2v4c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2v-4c0-1.1-.9-2-2-2M19 3H5c-1.1 0-2 .9-2 2v4c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2',
  hide: 'M12 7c2.76 0 5 2.24 5 5 0 .65-.13 1.26-.36 1.83l2.92 2.92c1.51-1.26 2.7-2.89 3.43-4.75-1.73-4.39-6-7.5-11-7.5-1.4 0-2.74.25-3.98.7l2.16 2.16C10.74 7.13 11.35 7 12 7M2 4.27l2.28 2.28.46.46A11.8 11.8 0 0 0 1 12c1.73 4.39 6 7.5 11 7.5 1.55 0 3.03-.3 4.38-.84l.42.42L19.73 22 21 20.73 3.27 3zM7.53 9.8l1.55 1.55c-.05.21-.08.43-.08.65 0 1.66 1.34 3 3 3 .22 0 .44-.03.65-.08l1.55 1.55c-.67.33-1.41.53-2.2.53-2.76 0-5-2.24-5-5 0-.79.2-1.53.53-2.2m4.31-.78 3.15 3.15.02-.16c0-1.66-1.34-3-3-3z',
  never: 'M6.83 4H20a2 2 0 0 1 2 2v12c0 .34-.09.66-.23.94L20 17.17V8h-9.17zm13.66 19.31L17.17 20H4a2 2 0 0 1-2-2V6c0-.34.08-.66.23-.94L.69 3.51 2.1 2.1l19.8 19.8zM15.17 18l-10-10H4v10z',
  block: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2M4 12c0-4.42 3.58-8 8-8 1.85 0 3.55.63 4.9 1.69L5.69 16.9A7.9 7.9 0 0 1 4 12m8 8c-1.85 0-3.55-.63-4.9-1.69L18.31 7.1A7.9 7.9 0 0 1 20 12c0 4.42-3.58 8-8 8',
  night: 'M12.34 2.02C6.59 1.82 2 6.42 2 12c0 5.52 4.48 10 10 10 3.71 0 6.93-2.02 8.66-5.02-7.51-.25-12.09-8.43-8.32-14.96',
  lock: 'M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2m-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2m3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1s3.1 1.39 3.1 3.1z',
  settings: 'M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.49.49 0 0 0-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.484.484 0 0 0-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6',
}
const svg = (k: keyof typeof PATHS) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[k]}"/></svg>`
const esc = (s: string) => s.replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]!)
const len = (m: number) => { const h = Math.floor(m / 60), r = m % 60; return h === 0 ? `${r} min` : r === 0 ? (h === 1 ? '1 hour' : `${h} hours`) : `${h} h ${r} min` }
const clockAt = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

/** Past the limit, a red light enough to read on the dark pill (the phone's OverText). */
const OVER = '#ff8a80'
/** No limit: the Reels colour, Gatekeeper's blue-violet, readable on the dark pill. */
const PLAIN = '#c6b5ff'
const tintOf = (frac: number | null) => (frac == null ? PLAIN : frac >= 1 ? OVER : flowColour(frac).bg)

const CSS = `
:host { all: initial; position: fixed; z-index: 2147483646; --s: 1; font-family: Roboto, system-ui, 'Segoe UI', sans-serif; }
:host([data-c^="b"]) { bottom: 16px; } :host([data-c^="t"]) { top: 16px; }
:host([data-c$="r"]) { right: 16px; } :host([data-c$="l"]) { left: 16px; }
.stack { display: flex; flex-direction: column; gap: calc(6px * var(--s)); align-items: flex-end; opacity: var(--o, 1); transition: opacity .2s; }
:host([data-c$="l"]) .stack { align-items: flex-start; }
:host([data-c^="b"]) .stack { flex-direction: column-reverse; }
.stack:hover, .stack:focus-within { opacity: 1; }
.pill { display: inline-flex; align-items: center; gap: calc(8px * var(--s)); height: calc(32px * var(--s)); padding: 0 calc(12px * var(--s)) 0 calc(4px * var(--s));
  border: 1px solid rgb(255 255 255 / .2); border-radius: 999px; background: #1e1e23; color: #f4f2f7; box-sizing: border-box;
  box-shadow: 0 1px 2px rgb(0 0 0 / .3), 0 2px 6px 2px rgb(0 0 0 / .15); cursor: pointer; font: inherit; white-space: nowrap; user-select: none; touch-action: none; }
.pill:hover { background: #2a2a30; }
.pill:focus-visible { outline: 2px solid #c6b5ff; outline-offset: 2px; }
.dot { display: grid; place-items: center; width: calc(24px * var(--s)); height: calc(24px * var(--s)); border-radius: 50%; position: relative; flex: none; }
.dot::before { content: ''; position: absolute; inset: 0; border-radius: inherit; background: currentColor; opacity: .22; }
.dot svg { position: relative; width: calc(16px * var(--s)); height: calc(16px * var(--s)); fill: currentColor; }
:host(.ready) .dot { transition: color .6s linear; }
.num { font-size: calc(14px * var(--s)); line-height: calc(20px * var(--s)); font-weight: 500; font-variant-numeric: tabular-nums; letter-spacing: 0; display: inline-block; }
.word { margin-left: calc(-3px * var(--s)); font-size: calc(13px * var(--s)); line-height: calc(20px * var(--s)); color: #b9b6c2; }
.word:empty { display: none; }
.count[hidden], .timer[hidden] { display: none; }
.count.in { animation: pop .3s cubic-bezier(.16, 1, .3, 1) both; }
.num.roll { animation: roll .22s ease-out both; }
@keyframes pop { from { opacity: 0; transform: scale(.8); } to { opacity: 1; transform: none; } }
@keyframes roll { from { opacity: 0; transform: translateY(45%); } to { opacity: 1; transform: none; } }
:host(.drag) .stack { opacity: 1; cursor: grabbing; } :host(.drag) .pill { cursor: grabbing; }
:host(.snap) { transition: left .22s cubic-bezier(.2, 0, 0, 1), top .22s cubic-bezier(.2, 0, 0, 1); }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.menu { position: absolute; min-width: 232px; max-width: 320px; padding: 4px; border-radius: 8px; background: #f3edf7; color: #1d1b20; box-sizing: border-box;
  box-shadow: 0 2px 6px 2px rgb(0 0 0 / .15), 0 1px 2px rgb(0 0 0 / .3); font-size: 13px; line-height: 18px; }
:host([data-c^="b"]) .menu { bottom: calc(100% + 8px); } :host([data-c^="t"]) .menu { top: calc(100% + 8px); }
:host([data-c$="r"]) .menu { right: 0; } :host([data-c$="l"]) .menu { left: 0; }
.menu[hidden] { display: none; }
.label { padding: 6px 8px 4px; font-size: 12px; line-height: 16px; color: #49454f; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.menu button { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 32px; padding: 0 8px; border: 0; border-radius: 4px; background: none; color: inherit; text-align: left; font: inherit; cursor: pointer; }
.menu button svg { width: 18px; height: 18px; flex: none; fill: #49454f; }
.menu button:hover, .menu button:focus-visible { background: rgb(29 27 32 / .08); outline: none; }
.menu button:disabled { opacity: .38; cursor: default; background: none; }
.menu hr { height: 1px; margin: 4px 0; border: 0; background: rgb(29 27 32 / .12); }
@media (prefers-color-scheme: dark) {
  .menu { background: #211f26; color: #e6e0e9; } .label { color: #cac4d0; } .menu button svg { fill: #cac4d0; }
  .menu button:hover, .menu button:focus-visible { background: rgb(230 224 233 / .08); } .menu hr { background: rgb(230 224 233 / .12); }
}
@media (pointer: coarse) { .pill { height: calc(40px * var(--s)); padding-left: calc(6px * var(--s)); } .dot { width: calc(28px * var(--s)); height: calc(28px * var(--s)); } .menu button { min-height: 48px; font-size: 14px; } }
@media (prefers-reduced-motion: reduce) { .count.in, .num.roll { animation: none; } :host(.ready) .dot, .stack { transition: none; } :host(.snap) { transition: none; } }
`

export function initFlowChip() {
  if (window !== window.top) return
  let host: HTMLElement | null = null
  let root: ShadowRoot
  let stack: HTMLDivElement
  let timer: HTMLButtonElement
  let count: HTMLButtonElement
  let menu: HTMLDivElement
  let live: HTMLDivElement
  let info: Info | null = null
  /** When [info] arrived, so the time can tick on by itself between asks. */
  let infoAt = 0
  let noticeUntil = 0
  let lastCount = ''

  const build = () => {
    host = document.createElement('gatekeeper-float')
    root = host.attachShadow({ mode: 'closed' })
    root.innerHTML = `<style>${CSS}</style>
      <div class="menu" role="menu" hidden></div>
      <div class="stack">
        <button type="button" class="pill timer" aria-haspopup="menu" aria-expanded="false"><span class="dot">${svg('timer')}</span><span class="num"></span><span class="word"></span></button>
        <button type="button" class="pill count" aria-haspopup="menu" aria-expanded="false" hidden><span class="dot"></span><span class="num"></span><span class="word"></span></button>
      </div>
      <div class="sr" role="status" aria-live="polite"></div>`
    stack = root.querySelector('.stack')!
    timer = root.querySelector('.timer')!
    count = root.querySelector('.count')!
    menu = root.querySelector('.menu')!
    live = root.querySelector('.sr')!
    for (const b of [timer, count]) drag(b)
    root.addEventListener('keydown', (e: Event) => keys(e as KeyboardEvent))
    document.addEventListener('pointerdown', (e) => { if (!menu.hidden && e.composedPath()[0] && !e.composedPath().includes(host!)) open(false) }, true)
    attach()
  }

  /** On the page, in the top layer: above every page layer and dialog, and placed on the screen even when
   *  the page sets a transform or containment on <html> (Reddit). Put back if the page removes it. */
  /** Pages can't hide it: our element is never registered, so it matches :not(:defined), and Reddit hides
   *  every undefined element. Page CSS beats :host, so the few properties that make it visible are set
   *  on the element itself, !important. */
  const show = (on: boolean) => {
    if (!host) return
    const pin: Record<string, string> = { display: on ? 'block' : 'none', visibility: 'visible', opacity: '1', position: 'fixed', 'z-index': '2147483646', 'pointer-events': 'auto' }
    for (const [k, v] of Object.entries(pin)) host.style.setProperty(k, v, 'important')
  }

  /** Moves it by hand while dragging, and back to its corner after: only these, so the rest stays pinned. */
  const move = (at: Record<'left' | 'top' | 'right' | 'bottom', string>) => {
    if (!host) return
    for (const [k, v] of Object.entries(at)) host.style.setProperty(k, v)
  }

  const attach = () => {
    if (!host) return
    if (!host.isConnected) document.documentElement.appendChild(host)
    try {
      if (!host.hasAttribute('popover')) host.setAttribute('popover', 'manual')
      if (!host.matches(':popover-open')) host.showPopover()
    } catch { /* no top layer here: it still shows, as a fixed element */ }
  }

  /** A press opens the menu; a press that moves drags the timer, and it settles in the nearest corner. */
  const drag = (b: HTMLButtonElement) => {
    let down: { x: number; y: number; l: number; t: number; moved: boolean; id: number } | null = null
    b.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !host) return
      const r = host.getBoundingClientRect()
      down = { x: e.clientX, y: e.clientY, l: r.left, t: r.top, moved: false, id: e.pointerId }
      b.setPointerCapture(e.pointerId)
    })
    b.addEventListener('pointermove', (e) => {
      if (!down || !host || e.pointerId !== down.id) return
      const dx = e.clientX - down.x, dy = e.clientY - down.y
      if (!down.moved && Math.hypot(dx, dy) < 5) return
      if (!down.moved) { down.moved = true; open(false); host.classList.add('drag') }
      move({ left: `${down.l + dx}px`, top: `${down.t + dy}px`, right: 'auto', bottom: 'auto' })
    })
    const end = (e: PointerEvent) => {
      if (!down || !host || e.pointerId !== down.id) return
      const moved = down.moved
      down = null
      if (!moved) return
      host.classList.remove('drag')
      const r = host.getBoundingClientRect()
      const corner = `${r.top + r.height / 2 > innerHeight / 2 ? 'b' : 't'}${r.left + r.width / 2 > innerWidth / 2 ? 'r' : 'l'}` as FloatCorner
      // Glide into the corner, then hand back to the corner's own place.
      const W = r.width, H = r.height
      host.classList.add('snap')
      host.style.left = `${corner.endsWith('r') ? innerWidth - 16 - W : 16}px`
      host.style.top = `${corner.startsWith('b') ? innerHeight - 16 - H : 16}px`
      setTimeout(() => { if (!host) return; host.classList.remove('snap'); move({ left: '', top: '', right: '', bottom: '' }); place(corner) }, 230)
      if (info) info.prefs.corner = corner
      void chrome.runtime.sendMessage({ t: 'floatSet', corner }).catch(() => null)
      // The click that ends a drag doesn't open the menu.
      b.addEventListener('click', (c) => { c.stopImmediatePropagation(); c.preventDefault() }, { once: true, capture: true })
    }
    b.addEventListener('pointerup', end)
    b.addEventListener('pointercancel', end)
    b.addEventListener('click', () => open(menu.hidden === true, b))
  }

  const place = (c: FloatCorner) => { host?.setAttribute('data-c', c) }

  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && !menu.hidden) { e.stopPropagation(); open(false); timer.focus() }
    if (menu.hidden || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return
    e.preventDefault()
    const items = [...menu.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')]
    const i = items.indexOf(root.activeElement as HTMLButtonElement)
    items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus()
  }

  const open = (on: boolean, from?: HTMLButtonElement) => {
    if (!info || !host) return
    menu.hidden = !on
    for (const b of [timer, count]) b.setAttribute('aria-expanded', String(on && b === from))
    if (!on) return
    const q = info.quick
    const site = esc(info.site)
    const row = (a: string, icon: keyof typeof PATHS, text: string, dis = false) => `<button type="button" role="menuitem" data-a="${a}"${dis ? ' disabled' : ''}>${svg(icon)}<span>${text}</span></button>`
    const lock = q.until ? row('', 'lock', `Strict Mode locked until ${clockAt(q.until)}`, true)
      : !q.signedIn || q.locked ? '' : row('lock', 'lock', `Lock Strict Mode for ${len(q.minutes)}`)
    menu.innerHTML = `<div class="label">${esc(info.view.set ? `${info.site} · ${info.view.set}` : info.site)}</div>
      ${q.signedIn ? `${row('block', 'block', `Block ${site} for 1 hour`)}${row('night', 'night', `Block ${site} until tomorrow`)}` : ''}
      ${lock}${q.signedIn ? '<hr>' : ''}
      ${row('pause', 'hide', `Hide for ${len(info.prefs.hide)}`)}${row('never', 'never', `Never show on ${site}`)}
      ${row('settings', 'settings', 'Float timer settings')}`
    menu.querySelectorAll<HTMLButtonElement>('[data-a]').forEach((b) => b.addEventListener('click', () => act(b.dataset.a!)))
    menu.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus()
  }

  const act = async (a: string) => {
    if (!info) return
    const site = info.site
    open(false)
    if (a === 'lock') {
      const r = await chrome.runtime.sendMessage({ t: 'quickStrict', minutes: info.quick.minutes }).catch(() => null)
      if (r?.until && info) { info.quick.until = r.until; live.textContent = `Strict Mode is locked until ${clockAt(r.until)}.` }
    } else if (a === 'block' || a === 'night') {
      await chrome.runtime.sendMessage({ t: 'quickBlock', site, minutes: 60, tomorrow: a === 'night' }).catch(() => null)
    } else if (a === 'pause') {
      await chrome.runtime.sendMessage({ t: 'floatPause' }).catch(() => null)
      paint(null)
    } else if (a === 'never') {
      await chrome.runtime.sendMessage({ t: 'floatSet', hide: site }).catch(() => null)
      paint(null)
    } else if (a === 'settings') {
      await chrome.runtime.sendMessage({ t: 'openDashboard', path: '/settings/timer' }).catch(() => null)
    }
  }

  /** Puts the time on the timer pill: [info]'s, plus the seconds since it came if the time is running. */
  const showTime = () => {
    if (!info?.view.timer || !host) return
    const t = info.view.timer
    const gone = info.running ? Math.floor((Date.now() - infoAt) / 1000) : 0
    const num = timer.querySelector('.num')!
    const word = timer.querySelector('.word')!
    if (Date.now() < noticeUntil) return
    const s = t.word === 'left' ? Math.max(0, t.seconds - gone) : t.seconds + gone
    num.textContent = clockText(s, info.prefs.format)
    word.textContent = t.word
  }

  const paint = (v: Info | null) => {
    const had = info
    info = v
    infoAt = Date.now()
    if (!v || document.fullscreenElement) { if (host) show(false); if (!v) open(false); return }
    if (!host) build()
    else attach()
    show(true)
    requestAnimationFrame(() => host?.classList.add('ready'))
    if (!had || had.prefs.corner !== v.prefs.corner) place(v.prefs.corner)
    host!.style.setProperty('--s', String(v.prefs.size / 100))
    stack.style.setProperty('--o', String(v.prefs.opacity / 100))
    const t = v.view.timer
    timer.hidden = !t
    if (t) {
      timer.querySelector<HTMLElement>('.dot')!.style.color = tintOf(t.frac)
      showTime()
      // Five minutes left: said once a day per profile, in words, for ten seconds.
      const leftS = t.word === 'left' ? t.seconds : null
      if (leftS != null && leftS > 0 && leftS <= 300 && v.view.set) {
        const key = `gk.notice.${v.view.set}.${new Date().toDateString()}`
        try {
          if (!sessionStorage.getItem(key)) {
            sessionStorage.setItem(key, '1')
            noticeUntil = Date.now() + 10_000
            const mins = Math.ceil(leftS / 60)
            timer.querySelector('.num')!.textContent = `${mins} min`
            timer.querySelector('.word')!.textContent = `left on ${v.view.set}`
            live.textContent = `${mins} ${mins === 1 ? 'minute' : 'minutes'} left on ${v.view.set}. ${v.site} closes when the time is up.`
            setTimeout(() => { noticeUntil = 0; showTime() }, 10_200)
          }
        } catch { /* storage blocked by the page */ }
      }
    }
    const c = v.view.count
    if (c) {
      const dot = count.querySelector<HTMLElement>('.dot')!
      const icon = c.icon === 'reels' ? 'reels' : 'posts'
      if (dot.dataset.i !== icon) { dot.innerHTML = svg(icon); dot.dataset.i = icon }
      dot.style.color = tintOf(c.frac)
      const num = count.querySelector<HTMLElement>('.num')!
      if (num.textContent !== c.number) {
        num.textContent = c.number
        if (!count.hidden) { num.classList.remove('roll'); void num.offsetWidth; num.classList.add('roll') }
      }
      count.querySelector('.word')!.textContent = c.word
      if (count.hidden) { count.hidden = false; count.classList.remove('in'); void count.offsetWidth; count.classList.add('in') }
      // Said when it changes, not every few seconds.
      const said = `${c.number} ${c.word}`
      if (lastCount && said !== lastCount && c.frac != null && Number(c.number) <= 5) live.textContent = `${said} today.`
      lastCount = said
    } else count.hidden = true
    const label = `Float timer: ${v.view.spoken}. Options`
    timer.setAttribute('aria-label', label)
    count.setAttribute('aria-label', label)
  }

  let asking = false
  const ask = async () => {
    if (document.visibilityState !== 'visible' || asking) return
    asking = true
    const r = (await chrome.runtime.sendMessage({ t: 'flow', url: location.href }).catch(() => null)) as Info | { error: string } | null
    asking = false
    // An error in the background shows nothing rather than breaking the timer for good.
    const v = r && 'view' in r ? r : null
    // An open menu keeps what it was opened for.
    if (host && !menu.hidden && v) { info = { ...v, prefs: info?.prefs ?? v.prefs }; infoAt = Date.now(); return }
    paint(v)
  }
  void ask()
  setInterval(ask, 10_000)
  setInterval(() => { if (document.visibilityState === 'visible') showTime() }, 1000)
  // A new page in the same tab (sites that change pages without loading), a Reel or post just counted.
  let url = location.href
  setInterval(() => { if (location.href !== url) { url = location.href; void ask() } }, 500)
  window.addEventListener('gatekeeper-seen', () => setTimeout(ask, 150))
  document.addEventListener('visibilitychange', () => void ask())
  document.addEventListener('fullscreenchange', () => paint(info))
}
