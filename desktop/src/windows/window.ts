/**
 * The Windows app's own small windows, drawn from the query string the main process gives them:
 *
 * - block: an app Gatekeeper just closed. Says why (the profile, the rule that matched, when it opens
 *   again), lets you go back, and offers Quick Strict. Like the phone's block screen and the
 *   extension's block page, it never offers to change the profile.
 * - pause: the 10-second pause before quitting Gatekeeper or pausing tracking. Cancel leaves at once;
 *   Continue works only when the seconds have run out.
 *
 * Each is a dialog: Enter does the focused button, Esc goes back, and the window is as tall as its contents.
 */
import { icon as extIcon, esc, fmt, opensAgain } from '../../../extension/src/icons'
import { installRipple } from '../../../web/src/ui/ripple'
import { flowColour } from '../../../shared/flowColour'
import { clockText } from '../../../shared/floatTimer'

interface Bridge {
  quickLock(minutes: number): Promise<{ until?: number; error?: string }>
  /** Windows' own menu of lengths under the button; the minutes picked, or null. */
  lengths(x: number, y: number, now: number): Promise<number | null>
  /** How tall the window's contents are. */
  fit(height: number): void
  done(ok: boolean, minutes?: number): void
  onTimer(cb: (v: { text: string; frac: number; appName: string; spoken: string; format: 'clock' | 'words'; timer: { text: string; word: string; frac: number; seconds: number } }) => void): void
  size(w: number, h: number): void
  move(dx: number, dy: number): void
  moved(): void
  menu(): void
}
const bridge = (window as unknown as { GatekeeperWindow?: Bridge }).GatekeeperWindow

const EXTRA: Record<string, string> = {
  hourglass: 'M6 2v6h.01L6 8.01 10 12l-4 4 .01.01H6V22h12v-5.99h-.01L18 16l-4-4 4-3.99-.01-.01H18V2H6zm10 14.5V20H8v-3.5l4-4 4 4zm-4-5-4-4V4h8v3.5l-4 4z',
}
const icon = (n: string) => (EXTRA[n] ? `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${EXTRA[n]}"/></svg>` : extIcon(n, 'icon'))

const q = new URLSearchParams(location.search)
const app = document.getElementById('app')!
const lengthWords = (m: number) => { const h = Math.floor(m / 60), r = m % 60; return h === 0 ? `${r} min` : r === 0 ? (h === 1 ? '1 hour' : `${h} hours`) : `${h} h ${r} min` }
const clockAt = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

// The dashboard's theme and colour (Settings › Appearance), passed in by the main process.
{
  const el = document.documentElement
  const theme = q.get('theme') ?? 'system'
  el.dataset.theme = theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light'
  const accent = q.get('accent')
  if (accent && accent !== 'purple') el.dataset.accent = accent
  // Settings › Appearance › Style: Playful draws these windows in the same style as the dashboard.
  if (q.get('style') === 'playful') el.classList.add('style-playful')
}
installRipple()
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') bridge?.done(false) })

/** The window follows what's in it: once drawn, after fonts load, and whenever a line is added. */
function fit() {
  const tell = () => bridge?.fit(Math.ceil(app.getBoundingClientRect().height))
  new ResizeObserver(tell).observe(app)
  void document.fonts.ready.then(tell)
}

function block() {
  const name = q.get('appName') || 'This app'
  const rule = q.get('rule') ?? ''
  const until = q.get('until') ? Number(q.get('until')) : null
  const allowance = Number(q.get('allowance') || 0)
  const rows: [string, string][] = [['Profile', q.get('set') || 'A profile']]
  if (rule) rows.push(['What matched', rule])
  if (allowance > 0) rows.push(['Today', `${fmt(Number(q.get('used') || 0))} used of ${fmt(allowance * 60)}`])
  rows.push(['When', opensAgain(until)])
  const quickUntil = Number(q.get('quickUntil') || 0)
  const minutes = Number(q.get('minutes') || 15)
  const note = (u: number) => `<div class="locked-note push" role="status">${icon('lock')}Strict Mode is locked until ${clockAt(u)}</div>`
  app.innerHTML = `
    <div class="body">
      <div class="mark">${icon('shield')}</div>
      <h1>Gatekeeper closed ${esc(name)}</h1>
      <dl class="why">${rows.map(([l, v]) => `<div><dt>${esc(l)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
      <p class="err" id="err" role="alert"></p>
    </div>
    <div class="acts">
      ${quickUntil > Date.now() ? note(quickUntil) : q.get('quick') === '1' ? `<div class="split push" id="qs">
        <button type="button" class="btn outlined has-icon state" id="qs-lock">${icon('lock')}Lock for ${lengthWords(minutes)}</button>
        <button type="button" class="btn outlined state" id="qs-more" aria-label="Lock for another length" aria-haspopup="menu">${icon('chev')}</button>
      </div>` : ''}
      ${q.get('unblock') === '1' ? '<button type="button" class="btn text state" id="unblock">Unblock it</button>' : ''}
      <button type="button" class="btn filled has-icon state" id="back">${icon('back')}Go back<kbd>Esc</kbd></button>
    </div>`
  document.title = `${name} is blocked · Gatekeeper`
  const un = document.getElementById('unblock')
  if (un) un.onclick = () => bridge?.done(true, -2)
  const back = document.getElementById('back')!
  back.onclick = () => bridge?.done(false)
  back.focus()
  const box = document.getElementById('qs')
  if (!box) return
  const err = document.getElementById('err')!
  const more = document.getElementById('qs-more')!
  const lock = async (m: number) => {
    err.textContent = ''
    box.querySelectorAll('button').forEach((b) => (b.disabled = true))
    const r = (await bridge?.quickLock(m)) ?? { error: 'Open Gatekeeper and try again.' }
    if (r.error || !r.until) {
      box.querySelectorAll('button').forEach((b) => (b.disabled = false))
      err.textContent = r.error ?? 'That didn’t work. Try again.'
      return
    }
    box.outerHTML = note(r.until)
    back.focus()
  }
  document.getElementById('qs-lock')!.onclick = () => void lock(minutes)
  more.onclick = async () => {
    const at = box.getBoundingClientRect()
    const m = await bridge?.lengths(Math.round(at.left), Math.round(at.bottom + 4), minutes)
    if (m) void lock(m)
  }
}

function pause() {
  const seconds = Number(q.get('seconds') || 10)
  const title = q.get('title') || 'A short pause'
  const line = q.get('line') || 'Take a breath.'
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  app.innerHTML = `
    <div class="body">
      <div class="mark">${icon('hourglass')}</div>
      <h1>${esc(title)}</h1>
      <p class="sub">${esc(line)}</p>
    </div>
    <div class="acts">
      <button type="button" class="btn tonal state go" id="go" disabled>${reduced ? '' : `<i class="fill" style="animation-duration:${seconds}s" aria-hidden="true"></i>`}<span id="go-label">Continue in ${seconds}</span></button>
      <button type="button" class="btn outlined state" id="x">Cancel<kbd>Esc</kbd></button>
    </div>
    <span class="sr-only" aria-live="polite" id="live"></span>`
  document.title = `${title} · Gatekeeper`
  const x = document.getElementById('x')!
  const go = document.getElementById('go') as HTMLButtonElement
  const label = document.getElementById('go-label')!
  x.onclick = () => bridge?.done(false)
  x.focus()
  const start = Date.now()
  const t = window.setInterval(() => {
    const left = Math.max(0, seconds - Math.floor((Date.now() - start) / 1000))
    label.textContent = left ? `Continue in ${left}` : 'Continue'
    if (!left) {
      window.clearInterval(t)
      go.disabled = false
      document.getElementById('live')!.textContent = 'Ready. You can continue.'
    }
  }, 200)
  go.onclick = () => bridge?.done(true)
}

/** The check after a long stretch in one app: keep going a little, or close it. Shown without taking focus. */
function check() {
  const name = q.get('appName') || 'this app'
  const minutes = Number(q.get('minutes') || 30)
  app.innerHTML = `
    <div class="body">
      <div class="mark">${icon('timer')}</div>
      <h1>${minutes} min in ${esc(name)}</h1>
      <p class="sub">Keep going?</p>
    </div>
    <div class="acts grid">
      <button type="button" class="btn tonal state" data-m="5">5 more min</button>
      <button type="button" class="btn tonal state" data-m="15">15 more min</button>
      <button type="button" class="btn outlined state" id="close" aria-label="Close ${esc(name)}">Close it</button>
      ${q.get('quick') === '1' ? '<button type="button" class="btn outlined state" id="tomorrow">Block until tomorrow</button>' : ''}
    </div>`
  document.title = 'Keep going? · Gatekeeper'
  app.querySelectorAll<HTMLButtonElement>('[data-m]').forEach((b) => (b.onclick = () => bridge?.done(true, Number(b.dataset.m))))
  document.getElementById('close')!.onclick = () => bridge?.done(true)
  // Block it until tomorrow (a quick block, on every device): told apart from Close by minutes -1.
  const tm = document.getElementById('tomorrow')
  if (tm) tm.onclick = () => bridge?.done(true, -1)
  // Esc or the window's X is "5 more min": it never closes the app by accident.
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); bridge?.done(true, 5) } }, true)
}

/**
 * The float timer (Build 53): the phone's dark pill, a clock in a dot that runs green → amber → red and
 * the time beside it, ticking every second between the main process's looks. Drag to move; click for
 * its menu. The window is sized to the pill.
 */
function timer() {
  const TIMER = 'M9 1h6v2H9zM19.03 7.39l1.42-1.42c-.43-.51-.9-.99-1.41-1.41l-1.42 1.42A8.96 8.96 0 0 0 12 4a9 9 0 0 0-9 9c0 4.97 4.02 9 9 9a8.994 8.994 0 0 0 7.03-14.61M13 14h-2V8h2z'
  app.innerHTML = `<button type="button" class="float-pill" id="t" aria-label="Float timer"><span class="dot" id="dot"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${TIMER}"/></svg></span><span id="tt" class="num"></span><span id="tw" class="word"></span></button>`
  const t = document.getElementById('t')!
  const num = document.getElementById('tt')!
  const word = document.getElementById('tw')!
  const dot = document.getElementById('dot')!
  let last: Parameters<Parameters<NonNullable<typeof bridge>['onTimer']>[0]>[0] | null = null
  let at = 0
  const draw = () => {
    if (!last) return
    const gone = Math.floor((Date.now() - at) / 1000)
    const s = last.timer.word === 'left' ? Math.max(0, last.timer.seconds - gone) : last.timer.seconds + gone
    num.textContent = clockText(s, last.format)
    word.textContent = last.timer.word
    const r = t.getBoundingClientRect()
    bridge?.size(Math.ceil(r.width) + 8, Math.ceil(r.height) + 8)
  }
  bridge?.onTimer((v) => {
    last = v
    at = Date.now()
    // Past the limit, a red light enough to read on the dark pill.
    dot.style.color = v.frac >= 1 ? '#ff8a80' : flowColour(v.frac).bg
    t.setAttribute('aria-label', `Float timer: ${v.spoken}. Options`)
    draw()
    requestAnimationFrame(() => t.classList.add('ready'))
  })
  setInterval(draw, 1000)
  let down: { x: number; y: number; moved: boolean } | null = null
  t.addEventListener('pointerdown', (e) => { down = { x: e.screenX, y: e.screenY, moved: false }; t.setPointerCapture(e.pointerId) })
  t.addEventListener('pointermove', (e) => {
    if (!down) return
    const dx = e.screenX - down.x, dy = e.screenY - down.y
    if (!down.moved && Math.hypot(dx, dy) < 4) return
    down.moved = true
    bridge?.move(dx, dy)
    down.x = e.screenX; down.y = e.screenY
  })
  t.addEventListener('pointerup', () => { if (down?.moved) bridge?.moved(); else bridge?.menu(); down = null })
  t.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); bridge?.menu() } })
}

const page = document.body.dataset.page
if (page !== 'timer') fit()
if (page === 'block') block()
else if (page === 'check') check()
else if (page === 'timer') timer()
else pause()
