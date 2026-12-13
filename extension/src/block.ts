import { icon, fmt } from './icons'
import { html, mount, type Html } from './html'
import { applyTheme, initTheme } from './theme'

declare const chrome: any

const QUOTES = [
  'You decided this earlier, when you were thinking clearly.',
  'The urge passes in a few minutes. Let it.',
  'What did you open the browser to do?',
  'Future you will be glad you stopped here.',
  'Attention is the thing you spend. Spend it on purpose.',
]

/**
 * Back to where you were before the blocked page: two steps back (the block page replaced the
 * blocked page in the tab's history). A tab that opened straight onto a blocked page has nowhere
 * to go back to, so it closes.
 */
function actions(): Html {
  const canBack = history.length > 2
  return html`<div class="actions"><button class="btn filled big state" id="back">${icon('back')}${canBack ? 'Go back' : 'Close tab'}</button></div>`
}
function wireBack() {
  document.getElementById('back')!.onclick = async () => {
    if (history.length > 2) { history.go(-2); return }
    const t = await chrome.tabs.getCurrent()
    if (t) chrome.tabs.remove(t.id)
    else window.close()
  }
}

function cookiePath(lobes: number, depth: number): string {
  const pts: string[] = []
  for (let i = 0; i <= 360; i++) {
    const t = (i / 360) * Math.PI * 2
    const r = 0.5 - depth + depth * Math.cos(lobes * t)
    pts.push(`${(0.5 + r * Math.cos(t - Math.PI / 2)).toFixed(4)},${(0.5 + r * Math.sin(t - Math.PI / 2)).toFixed(4)}`)
  }
  return `M${pts.join('L')}Z`
}

function whenText(until: number | null): string {
  if (until == null) return 'Blocked whenever this profile is on.'
  const d = new Date(until)
  const sameDay = d.toDateString() === new Date().toDateString()
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  return `Opens again ${sameDay ? 'at' : d.toLocaleDateString([], { weekday: 'long' }) + ' at'} ${time}.`
}

const ADULT_WHY: Record<string, string> = {
  site: 'This is an adult site.',
  name: 'This site’s name is an adult one.',
  address: 'The address asks for adult content.',
  title: 'This page’s title is adult content.',
  label: 'This page marks itself as adult content.',
  page: 'This page is full of adult content.',
  reddit: 'This Reddit post is marked NSFW.',
}

function renderAdult(why: string, term: string, host: string, info: any) {
  const app = document.getElementById('app')!
  mount(app, html`
    <div class="badge cookie">${icon('shield')}</div>
    <h1>Adult content blocked</h1>
    <div class="why">${ADULT_WHY[why] ?? ADULT_WHY.page}</div>
    <span class="tag url ellipsis">${host}</span>
    <div class="card">
      <span class="ic">${icon('shield')}</span>
      <div class="grow"><div class="t-bl">Blocked by <b>Block adult content</b></div>
      <div class="muted small">${term ? `Matched: ${term}` : 'Switched on in Gatekeeper'}</div></div>
    </div>
    ${actions()}
    <p class="quote t-bm">${QUOTES[Math.floor(Math.random() * QUOTES.length)]}</p>`)
  wireBack()
  document.title = 'Adult content blocked · Gatekeeper'
}

async function main() {
  await initTheme()
  document.getElementById('cookie-path')!.setAttribute('d', cookiePath(9, 0.04))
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

  // Block adult content (?a=why&t=what): its own page, no block set or allowance.
  const adult = q.get('a')
  if (adult) {
    renderAdult(adult, q.get('t') ?? '', host, info)
    return
  }

  const name = info?.found ? info.name : 'a profile'
  const rule = q.get('r') ?? ''
  const why =
    info?.found && info.allowanceMinutes > 0
      ? `You've used your ${fmt(info.allowanceMinutes * 60)} for today.`
      : ''
  const allowance = info?.found && info.allowanceMinutes > 0 ? `${fmt(info.usedS)} used of ${fmt(info.allowanceMinutes * 60)} today` : 'No daily allowance: blocked whenever it\u2019s on'
  const app = document.getElementById('app')!
  mount(app, html`
    <div class="badge cookie">${icon('shield')}</div>
    <h1>Not now</h1>
    <div class="why">${why} ${whenText(info?.until ?? null)}</div>
    <span class="tag url ellipsis">${host}</span>
    <div class="card why-card">
      <div class="why-row"><span class="ic">${icon('shield')}</span>
        <div class="grow"><div class="muted small">Profile</div><div class="t-bl">${name}</div></div></div>
      ${rule ? html`<div class="why-row"><span class="ic">${icon('block')}</span>
        <div class="grow"><div class="muted small">What matched</div><div class="t-bl">${rule}</div></div></div>` : ''}
      <div class="why-row"><span class="ic">${icon('timer')}</span>
        <div class="grow"><div class="muted small">When</div><div class="t-bl">${allowance}</div></div></div>
    </div>
    ${actions()}
    <p class="quote t-bm">${QUOTES[Math.floor(Math.random() * QUOTES.length)]}</p>`)
  wireBack()
  document.title = `${host} blocked · Gatekeeper`

  // Come back on its own when the block lifts.
  if (info?.until) {
    const wait = info.until - Date.now() + 2000
    if (wait > 0 && wait < 2 ** 31) setTimeout(() => location.replace(url), wait)
  }
}

main()
