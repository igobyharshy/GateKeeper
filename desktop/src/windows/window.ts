/**
 * The Windows app's own small windows, drawn from the query string the main process gives them:
 *
 * - block: an app Gatekeeper just closed. Says why (the profile, the rule that matched, when it opens
 *   again), lets you go back, and offers Quick Strict. Like the phone's block screen and the
 *   extension's block page, it never offers to change the profile.
 * - pause: the 10-second pause before quitting Gatekeeper or pausing tracking. Close leaves at once;
 *   Continue works only when the seconds have run out.
 */
import { icon as extIcon, esc, fmt } from '../../../extension/src/icons'
import { installRipple } from '../../../web/src/ui/ripple'

interface Bridge {
  quickLock(minutes: number): Promise<{ until?: number; error?: string }>
  done(ok: boolean): void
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
  const open = until == null ? 'Blocked whenever this profile is on' : `Opens again ${new Date(until).toDateString() === new Date().toDateString() ? 'at' : new Date(until).toLocaleDateString([], { weekday: 'long' }) + ' at'} ${clockAt(until)}`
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
      <button type="button" class="btn ${quickOffered ? 'tonal' : 'filled'} has-icon state" id="back">${icon('back')}Go back</button>
    </div>
    <p class="err" id="err" role="alert"></p>`
  document.title = `${name} is blocked · Gatekeeper`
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

if (document.body.dataset.page === 'block') block()
else pause()
