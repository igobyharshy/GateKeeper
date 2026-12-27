import { icon, fmt, esc, opensAgain } from './icons'
import { applyTheme, initTheme } from './theme'
// The dashboard's M3 ripple, so a press looks the same in the popup and on the block page.
import { installRipple } from '../../web/src/ui/ripple'

declare const chrome: any

installRipple()

/**
 * The block page. It says why (profile, what matched, when), lets you go back, and offers Quick Strict: lock this
 * computer's Strict Mode (this browser's, when it isn't on one) for a while, in one click. It never offers to change
 * the profile or to undo the block: the page is there to add friction. A phone gets one centred column; a computer
 * gets the whole window, with a live dial counting down to the minute it opens.
 */

interface Quick { signedIn: boolean; locked: boolean; until: number | null; minutes: number }

const LENGTHS = [5, 15, 60]

/** "5 min", "1 hour", "1 h 30 min", "24 hours" (the phone's words). */
function length(m: number): string {
  const h = Math.floor(m / 60), r = m % 60
  return h === 0 ? `${r} min` : r === 0 ? (h === 1 ? '1 hour' : `${h} hours`) : `${h} h ${r} min`
}
const clockAt = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

function cookiePath(lobes: number, depth: number): string {
  const pts: string[] = []
  for (let i = 0; i <= 360; i++) {
    const t = (i / 360) * Math.PI * 2
    const r = 0.5 - depth + depth * Math.cos(lobes * t)
    pts.push(`${(0.5 + r * Math.cos(t - Math.PI / 2)).toFixed(4)},${(0.5 + r * Math.sin(t - Math.PI / 2)).toFixed(4)}`)
  }
  return `M${pts.join('L')}Z`
}

const whenText = opensAgain

const ADULT_WHY: Record<string, string> = {
  site: 'This is an adult site.',
  name: 'This site’s name has adult words in it.',
  address: 'The address asks for adult content.',
  title: 'This page’s title has adult words in it.',
  label: 'This page marks itself as adult content.',
  page: 'This page is full of adult content.',
  reddit: 'This Reddit post is marked NSFW.',
}

/** One reason: what it is, its value, the icon a computer shows beside it, and for an allowance how much is used (0 to 1). */
interface Row { label: string; value: string; icon?: string; bar?: number }
const row = (value: string, label: string, icon?: string, bar?: number): Row => ({ label, value, icon, bar })
const phoneRow = (r: Row) => `<div class="r"><dt>${esc(r.label)}</dt><dd>${esc(r.value)}</dd></div>`
const pcRow = (r: Row) => `<div class="fact">${icon(r.icon ?? 'shield')}<dt>${esc(r.label)}</dt><dd>${esc(r.value)}${r.bar != null ? `<span class="bar" style="--f:${Math.min(1, Math.max(0, r.bar)).toFixed(3)}"><i></i></span>` : ''}</dd></div>`
/** A computer: Esc is the way back, and the button says so. */
const KEYS = matchMedia('(pointer: fine)').matches

/** Back to where you were (the block page replaced the blocked page in the tab's history); a fresh tab closes. */
const canBack = () => history.length > 2
async function goBack() {
  if (canBack()) { history.go(-2); return }
  const t = await chrome.tabs.getCurrent()
  if (t) chrome.tabs.remove(t.id)
  else window.close()
}

/** Quick Strict's slot: the split button, or once locked, a note in the same place so nothing moves. */
function quickHtml(q: Quick | undefined): string {
  if (!q?.signedIn) return ''
  if (q.until) return note(q.until)
  if (q.locked) return '' // Strict Mode is already locked: Quick Strict would add nothing.
  return `<div class="qs split" id="qs">
    <button type="button" class="btn ${KEYS ? 'tonal' : 'filled'} qs-lock state" id="qs-lock">${icon('lock')}<span id="qs-label">Lock for ${length(q.minutes)}</span></button>
    <button type="button" class="btn ${KEYS ? 'tonal' : 'filled'} qs-more state" id="qs-more" aria-label="Change how long" aria-haspopup="dialog" aria-expanded="false" aria-controls="qs-pop">${icon('chev')}</button>
    <div class="qs-pop" id="qs-pop" role="dialog" aria-label="How long" hidden>
      <h2>How long</h2>
      <div class="qs-lens lens" role="radiogroup" aria-label="How long">
        ${LENGTHS.map((m) => `<button type="button" role="radio" class="state" data-m="${m}">${length(m)}</button>`).join('')}
        <button type="button" role="radio" class="state" data-m="other">Other</button>
      </div>
      <div class="qs-other" id="qs-other" hidden>
        <label>Hours<input type="number" id="qs-h" min="0" max="24" inputmode="numeric" /></label>
        <label>Minutes<input type="number" id="qs-mm" min="0" max="59" step="5" inputmode="numeric" /></label>
        <span class="small muted">Up to 24 hours</span>
      </div>
    </div>
  </div>`
}
const note = (until: number) => `<div class="qs-note locked-note" role="status">${icon('lock')}Strict Mode is on until ${clockAt(until)}</div>`

function wireQuick(q: Quick | undefined) {
  const box = document.getElementById('qs')
  if (!box || !q) return
  let minutes = q.minutes
  let other = !LENGTHS.includes(minutes)
  const label = document.getElementById('qs-label')!
  const more = document.getElementById('qs-more')!
  const pop = document.getElementById('qs-pop')!
  const otherBox = document.getElementById('qs-other')!
  const hIn = document.getElementById('qs-h') as HTMLInputElement
  const mIn = document.getElementById('qs-mm') as HTMLInputElement
  const err = document.getElementById('err')!
  const paint = () => {
    label.textContent = `Lock for ${length(minutes)}`
    pop.querySelectorAll<HTMLButtonElement>('[role=radio]').forEach((b) => {
      const sel = b.dataset.m === 'other' ? other : !other && Number(b.dataset.m) === minutes
      b.setAttribute('aria-checked', String(sel))
      b.innerHTML = `${sel ? icon('check') : ''}${b.dataset.m === 'other' ? 'Other' : length(Number(b.dataset.m))}`
    })
    otherBox.hidden = !other
    hIn.value = String(Math.floor(minutes / 60))
    mIn.value = String(minutes % 60)
  }
  const pick = (m: number) => { minutes = Math.min(1440, Math.max(1, m)); void chrome.runtime.sendMessage({ t: 'quickPick', minutes }) }
  const open = (on: boolean) => {
    pop.hidden = !on
    more.setAttribute('aria-expanded', String(on))
    if (on) (pop.querySelector<HTMLButtonElement>('[aria-checked=true]') ?? pop.querySelector('button'))?.focus()
  }
  more.onclick = () => open(!!pop.hidden)
  pop.querySelectorAll<HTMLButtonElement>('[role=radio]').forEach((b) => {
    b.onclick = () => {
      if (b.dataset.m === 'other') { other = true; paint(); hIn.focus(); return }
      other = false
      pick(Number(b.dataset.m))
      paint()
      open(false)
      more.focus()
    }
  })
  const typed = () => pick((Number(hIn.value) || 0) * 60 + (Number(mIn.value) || 0))
  hIn.oninput = () => { typed(); label.textContent = `Lock for ${length(minutes)}` }
  mIn.oninput = hIn.oninput
  pop.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); open(false); more.focus(); return }
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    const all = [...pop.querySelectorAll<HTMLButtonElement>('[role=radio]')]
    const at = all.indexOf(document.activeElement as HTMLButtonElement)
    if (step && at >= 0) { e.preventDefault(); all[(at + step + all.length) % all.length].focus() }
  })
  document.addEventListener('pointerdown', (e) => { if (!pop.hidden && !box.contains(e.target as Node)) open(false) })
  document.getElementById('qs-lock')!.onclick = async () => {
    open(false)
    err.textContent = ''
    const r = await chrome.runtime.sendMessage({ t: 'quickStrict', minutes }).catch((e: any) => ({ error: String(e?.message ?? e) }))
    if (!r || r.error) { err.textContent = r?.error ?? 'That didn’t work. Try again.'; return }
    box.outerHTML = note(r.until)
  }
  paint()
}

/** The time left on a computer's dial: "4:59", "1:42:13", then "2d 4h" for a long one. */
function left(ms: number): string {
  const t = Math.max(0, Math.ceil(ms / 1000))
  const d = Math.floor(t / 86400), h = Math.floor((t % 86400) / 3600), m = Math.floor((t % 3600) / 60), sec = t % 60
  const two = (n: number) => String(n).padStart(2, '0')
  return d ? `${d}d ${h}h` : h ? `${h}:${two(m)}:${two(sec)}` : `${m}:${two(sec)}`
}

/** A computer's dial: 60 marks round a face that counts down to the minute it opens (or holds the shield when
 *  nothing ends it), a light sweeping round once a minute in step with the clock, and a glow that breathes. */
function dial(until: number | null | undefined): string {
  const marks = Array.from({ length: 60 }, (_, i) => {
    const a = (i / 60) * Math.PI * 2, long = i % 5 === 0
    const r1 = long ? 89 : 92, r2 = 97
    const p = (r: number) => `${(100 + r * Math.sin(a)).toFixed(2)} ${(100 - r * Math.cos(a)).toFixed(2)}`
    return `<path class="${long ? 'mk long' : 'mk'}" style="--i:${i}" d="M${p(r1)}L${p(r2)}"/>`
  }).join('')
  const face = until
    ? `<div class="face"><span class="tminus" id="count">${left(until - Date.now())}</span><span class="tminus-l" id="count-l">until it opens</span></div>`
    : `<div class="face"><span class="seal cookie">${icon('shield')}</span></div>`
  return `<div class="gate" ${until ? 'role="timer" aria-labelledby="count count-l"' : 'aria-hidden="true"'}>
    <div class="halo"></div>
    <svg class="dial" viewBox="0 0 200 200" aria-hidden="true">${marks}</svg>
    <div class="sweep" style="animation-delay:-${(Date.now() % 60000) / 1000}s"></div>
    ${face}
  </div>`
}

/** The countdown ticks on the second; at zero it says so, and the page reloads on its own a moment later. */
function tick(until: number) {
  const count = document.getElementById('count'), label = document.getElementById('count-l')
  if (!count || !label) return
  const step = () => {
    const ms = until - Date.now()
    count.textContent = left(ms)
    if (ms <= 0) { label.textContent = 'opening now'; return }
    setTimeout(step, (ms % 1000) + 20)
  }
  step()
}

function render(o: { title: string; headline: string; where: string; rows: Row[]; quick?: Quick; until?: number | null; opens?: string }) {
  const app = document.getElementById('app')!
  // On a computer the way back comes first, has the focus and answers Esc; on a phone it's nearest the thumb.
  const back = `<button type="button" class="btn ${KEYS ? 'filled' : 'tonal'} big state" id="back">${icon(canBack() ? 'back' : 'close')}${canBack() ? 'Go back' : 'Close tab'}${KEYS ? '<kbd>Esc</kbd>' : ''}</button>`
  app.innerHTML = KEYS
    ? `
    ${dial(o.until)}
    <div class="info">
      <div class="site rise">${icon('site')}<span>${o.where}</span></div>
      <h1 class="rise">${esc(o.headline)}</h1>
      ${o.opens ? `<p class="opens rise">${esc(o.opens)}</p>` : ''}
      <dl class="facts rise">${o.rows.map(pcRow).join('')}</dl>
      <div class="acts rise">${back + quickHtml(o.quick)}</div>
      <p class="err" id="err" role="alert"></p>
    </div>`
    : `
    <div class="badge cookie">${icon('shield')}</div>
    <h1>${esc(o.headline)}</h1>
    <div class="where">${o.where}</div>
    <dl class="rows why">${o.rows.map(phoneRow).join('')}</dl>
    <div class="acts">${quickHtml(o.quick) + back}</div>
    <p class="err" id="err" role="alert"></p>`
  document.getElementById('back')!.onclick = () => void goBack()
  if (KEYS) {
    document.onkeydown = (e) => { if (e.key === 'Escape') void goBack() }
    document.getElementById('back')!.focus()
    if (o.until) tick(o.until)
  }
  wireQuick(o.quick)
  document.title = o.title
}

async function main() {
  await initTheme()
  document.getElementById('cookie-path')!.setAttribute('d', cookiePath(12, 0.035))
  const q = new URLSearchParams(location.search)
  const url = q.get('u') ?? ''
  const setId = q.get('s') ?? ''
  let info: any = null
  try {
    info = await chrome.runtime.sendMessage({ t: 'blockInfo', setId, url })
  } catch {}
  applyTheme(info?.appearance)
  let host = url
  try {
    host = new URL(url).hostname.replace(/^www\./, '')
  } catch {}

  // Block adult content (?a=why&t=what): its own words, no profile or allowance.
  const adult = q.get('a')
  if (adult) {
    const term = q.get('t') ?? ''
    render({
      title: 'Adult content blocked · Gatekeeper',
      headline: 'Adult content blocked',
      where: esc(host),
      rows: [row('Block adult content', 'Setting', 'shield'), row(ADULT_WHY[adult] ?? ADULT_WHY.page, 'Why', 'block'), ...(term ? [row(term, 'What matched', 'page')] : [])],
      quick: info?.quick,
      until: null,
    })
    return
  }

  const rule = q.get('r') ?? ''
  // A count limit (?k=opens|scrolls|allowOnly&w=until): the limit is the reason, not the allowance.
  const kind = q.get('k')
  if (kind === 'quick') {
    const w = Number(q.get('w')) || null
    render({
      title: `${host} blocked · Gatekeeper`,
      headline: 'Gatekeeper kept this closed',
      where: esc(host),
      // A computer's dial and line under the title say when; the phone's list has a line for it.
      rows: [row('You blocked this site for now', 'Why', 'block'), ...(KEYS ? [] : [row(whenText(w), 'When')])],
      quick: info?.quick,
      until: w,
      opens: whenText(w),
    })
    if (w) {
      const wait = w - Date.now() + 2000
      if (wait > 0 && wait < 2 ** 31) setTimeout(() => location.replace(url), wait)
    }
    return
  }
  if (kind) {
    const w = Number(q.get('w')) || null
    render({
      title: `${host} blocked · Gatekeeper`,
      headline: 'Gatekeeper kept this closed',
      where: esc(host),
      rows: [row(info?.found ? info.name : 'A profile', 'Profile', 'shield'), ...(rule ? [row(rule, 'What matched', 'page')] : []), ...(KEYS ? [] : [row(whenText(w), 'When')])],
      quick: info?.quick,
      until: w,
      opens: whenText(w),
    })
    if (w) {
      const wait = w - Date.now() + 2000
      if (wait > 0 && wait < 2 ** 31) setTimeout(() => location.replace(url), wait)
    }
    return
  }
  const allowance = info?.found && info.allowanceMinutes > 0
  const opens = whenText(info?.until ?? null)
  const used = allowance ? `${fmt(info.usedS)} used of ${fmt(info.allowanceMinutes * 60)}` : ''
  // A table has a line for each; the phone's screen says both in one.
  const when = !used ? (KEYS ? [] : [row(opens, 'When')]) : KEYS ? [row(used, 'Today', 'timer', info.usedS / (info.allowanceMinutes * 60))] : [row(`${used} today · ${opens}`, 'When')]
  render({
    title: `${host} blocked · Gatekeeper`,
    headline: 'Gatekeeper kept this closed',
    where: esc(host),
    rows: [row(info?.found ? info.name : 'A profile', 'Profile', 'shield'), ...(rule ? [row(rule, 'What matched', 'page')] : []), ...when],
    quick: info?.quick,
    until: info?.until ?? null,
    opens,
  })

  // Come back on its own when the block lifts.
  if (info?.until) {
    const wait = info.until - Date.now() + 2000
    if (wait > 0 && wait < 2 ** 31) setTimeout(() => location.replace(url), wait)
  }
}

main()
