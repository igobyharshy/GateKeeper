/**
 * The Windows app's own small windows, drawn from the query string the main process gives them:
 *
 * - block: an app Gatekeeper just closed. Says why (the profile, the rule that matched, when it opens
 *   again), lets you go back, and offers Quick Strict. Like the phone's block screen and the
 *   extension's block page, it never offers to change the profile.
 * - pause: the 10-second pause before quitting Gatekeeper or pausing tracking. Close leaves at once;
 *   Continue works only when the seconds have run out.
 */
import { icon as extIcon, esc, fmt, opensAgain } from '../../../extension/src/icons'
import { installRipple } from '../../../web/src/ui/ripple'
import { flowColour } from '../../../shared/flowColour'

interface Bridge {
  quickLock(minutes: number): Promise<{ until?: number; error?: string }>
  done(ok: boolean, minutes?: number): void
  onTimer(cb: (v: { text: string; frac: number; appName: string }) => void): void
  move(dx: number, dy: number): void
  moved(): void
  menu(): void
}
const bridge = (window as unknown as { GatekeeperWindow?: Bridge }).GatekeeperWindow

const EXTRA: Record<string, string> = {
  hourglass: 'M6 2v6h.01L6 8.01 10 12l-4 4 .01.01H6V22h12v-5.99h-.01L18 16l-4-4 4-3.99-.01-.01H18V2H6zm10 14.5V20H8v-3.5l4-4 4 4zm-4-5-4-4V4h8v3.5l-4 4z',
  close: 'M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
}
const icon = (n: string) => (EXTRA[n] ? `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${EXTRA[n]}"/></svg>` : extIcon(n, 'icon'))

const q = new URLSearchParams(location.search)
const app = document.getElementById('app')!
const LENGTHS = [5, 15, 60, 120, 240, 480]
const lengthWords = (m: number) => { const h = Math.floor(m / 60), r = m % 60; return h === 0 ? `${r} min` : r === 0 ? (h === 1 ? '1 hour' : `${h} hours`) : `${h} h ${r} min` }
const clockAt = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

// The dashboard's theme and colour (Settings › Appearance), passed in by the main process.
{
  const el = document.documentElement
  const theme = q.get('theme') ?? 'system'
  el.dataset.theme = theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light'
  const accent = q.get('accent')
  if (accent && accent !== 'purple') el.dataset.accent = accent
}
installRipple()
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') bridge?.done(false) })

function whenLine(until: number | null, allowance: number, used: number): string {
  const open = opensAgain(until)
  return allowance > 0 ? `${fmt(used)} used of ${fmt(allowance * 60)} today · ${open}` : open
}

function block() {
  const name = q.get('appName') || 'This app'
  const rule = q.get('rule') ?? ''
  const until = q.get('until') ? Number(q.get('until')) : null
  const rows: [string, string][] = [[q.get('set') || 'A profile', 'Profile'], ...(rule ? [[rule, 'What matched'] as [string, string]] : []), [whenLine(until, Number(q.get('allowance') || 0), Number(q.get('used') || 0)), 'When']]
  const quickUntil = Number(q.get('quickUntil') || 0)
  const quickOffered = q.get('quick') === '1'
  let minutes = Number(q.get('minutes') || 15)
  const note = (u: number) => `<div class="note" role="status">${icon('lock')}Strict Mode is locked until ${clockAt(u)}</div>`
  app.innerHTML = `
    <div class="badge">${icon('shield')}</div>
    <h1>Gatekeeper closed ${esc(name)}</h1>
    <ul class="why">${rows.map(([v, l]) => `<li><span class="v">${esc(v)}</span><span class="l">${esc(l)}</span></li>`).join('')}</ul>
    <div class="acts">
      ${quickUntil > Date.now() ? note(quickUntil) : quickOffered ? `<div id="qs">
        <div class="split-btn">
          <button type="button" class="btn filled has-icon state" id="qs-lock">${icon('lock')}<span id="qs-label">Lock for ${lengthWords(minutes)}</span></button>
          <button type="button" class="btn filled state split-menu" id="qs-more" aria-label="Lock for another length" aria-expanded="false" aria-controls="qs-lens">${icon('chev')}</button>
        </div>
        <div class="lens" id="qs-lens" role="group" aria-label="Lock for" hidden style="margin-top:8px">
          ${LENGTHS.map((m) => `<button type="button" class="state${m === minutes ? ' sel' : ''}" data-m="${m}">${lengthWords(m)}</button>`).join('')}
        </div></div>` : ''}
      ${q.get('unblock') === '1' ? '<button type="button" class="btn text state" id="unblock">Unblock it</button>' : ''}
      <button type="button" class="btn ${quickOffered ? 'tonal' : 'filled'} has-icon state" id="back">${icon('back')}Go back</button>
    </div>
    <p class="err" id="err" role="alert"></p>`
  document.title = `${name} is blocked · Gatekeeper`
  const un = document.getElementById('unblock')
  if (un) un.onclick = () => bridge?.done(true, -2)
  const back = document.getElementById('back')!
  back.onclick = () => bridge?.done(false)
  back.focus()
  const box = document.getElementById('qs')
  if (!box) return
  const err = document.getElementById('err')!
  const lens = document.getElementById('qs-lens')!
  const more = document.getElementById('qs-more')!
  const lock = async (m: number) => {
    minutes = m
    err.textContent = ''
    box.querySelectorAll('button').forEach((b) => ((b as HTMLButtonElement).disabled = true))
    const r = (await bridge?.quickLock(m)) ?? { error: 'Open Gatekeeper and try again.' }
    if (r.error || !r.until) {
      box.querySelectorAll('button').forEach((b) => ((b as HTMLButtonElement).disabled = false))
      err.textContent = r.error ?? 'That didn’t work. Try again.'
      return
    }
    box.outerHTML = note(r.until)
  }
  document.getElementById('qs-lock')!.onclick = () => void lock(minutes)
  more.onclick = () => {
    const open = lens.hidden
    lens.hidden = !open
    more.setAttribute('aria-expanded', String(open))
    if (open) lens.querySelector<HTMLButtonElement>('.sel, button')?.focus()
  }
  lens.querySelectorAll<HTMLButtonElement>('button').forEach((b) => (b.onclick = () => void lock(Number(b.dataset.m))))
}

function pause() {
  const seconds = Number(q.get('seconds') || 10)
  const title = q.get('title') || 'A short pause'
  const line = q.get('line') || 'Take a breath.'
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  app.innerHTML = `
    <button type="button" class="ibtn state x" id="x" aria-label="Close without changing anything">${icon('close')}</button>
    <div class="badge">${icon('hourglass')}</div>
    <h1>${esc(title)}</h1>
    <p class="sub">${esc(line)}</p>
    <div class="acts">
      <button type="button" class="btn tonal state go" id="go" disabled>${reduced ? '' : `<i class="fill" style="animation-duration:${seconds}s" aria-hidden="true"></i>`}<span id="go-label">Continue in ${seconds}</span></button>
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
    <div class="badge sm">${icon('timer')}</div>
    <h1>${minutes} min in ${esc(name)}</h1>
    <p class="sub">Keep going?</p>
    <div class="acts row2">
      <button type="button" class="btn tonal state" data-m="5">5 more min</button>
      <button type="button" class="btn tonal state" data-m="15">15 more min</button>
    </div>
    <button type="button" class="btn filled state wide" id="close">Close ${esc(name)}</button>
    ${q.get('quick') === '1' ? '<button type="button" class="btn text state wide" id="tomorrow">Block it until tomorrow</button>' : ''}`
  document.title = 'Keep going? · Gatekeeper'
  app.querySelectorAll<HTMLButtonElement>('[data-m]').forEach((b) => (b.onclick = () => bridge?.done(true, Number(b.dataset.m))))
  document.getElementById('close')!.onclick = () => bridge?.done(true)
  // Block it until tomorrow (a quick block, on every device): told apart from Close by minutes -1.
  const tm = document.getElementById('tomorrow')
  if (tm) tm.onclick = () => bridge?.done(true, -1)
  // Esc or the window's X is "5 more min": it never closes the app by accident.
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); bridge?.done(true, 5) } }, true)
}

/** The timer chip: what's left or the time in the app, green → amber → red. Drag to move; click for its menu. */
function timer() {
  app.innerHTML = `<button type="button" class="chip-timer" id="t" aria-label="Flow timer"><span id="tt" class="t-num"></span></button>`
  const t = document.getElementById('t')!
  const text = document.getElementById('tt')!
  bridge?.onTimer((v) => {
    text.textContent = v.text
    const c = flowColour(v.frac)
    t.style.setProperty('--flow', c.bg)
    t.style.setProperty('--on-flow', c.fg)
    t.setAttribute('aria-label', `${v.appName}: ${v.text}`)
  })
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
}

const page = document.body.dataset.page
if (page === 'block') block()
else if (page === 'check') check()
else if (page === 'timer') timer()
else pause()
