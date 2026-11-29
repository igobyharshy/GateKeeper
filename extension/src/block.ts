import { icon, fmt, esc } from './icons'

declare const chrome: any

const QUOTES = [
  'You decided this earlier, when you were thinking clearly.',
  'The urge passes in a few minutes. Let it.',
  'What did you open the browser to do?',
  'Future you will be glad you stopped here.',
  'Attention is the thing you spend. Spend it on purpose.',
]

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
  if (until == null) return 'Blocked whenever this block set is on.'
  const d = new Date(until)
  const sameDay = d.toDateString() === new Date().toDateString()
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  return `Opens again ${sameDay ? 'at' : d.toLocaleDateString([], { weekday: 'long' }) + ' at'} ${time}.`
}

async function main() {
  document.getElementById('cookie-path')!.setAttribute('d', cookiePath(9, 0.04))
  const q = new URLSearchParams(location.search)
  const url = q.get('u') ?? ''
  const setId = q.get('s') ?? ''
  let info: any = null
  try {
    info = await chrome.runtime.sendMessage({ t: 'blockInfo', setId, url })
  } catch {}
  let host = url
  try {
    host = new URL(url).hostname.replace(/^www\./, '')
  } catch {}

  const name = info?.found ? info.name : 'a block set'
  const why =
    info?.found && info.allowanceMinutes > 0
      ? `You've used your ${fmt(info.allowanceMinutes * 60)} for today.`
      : ''
  const app = document.getElementById('app')!
  app.innerHTML = `
    <div class="badge shape-cookie">${icon('shield')}</div>
    <h1>Not now</h1>
    <div class="muted" style="font-size:16px;line-height:24px">${esc(why)} ${esc(whenText(info?.until ?? null))}</div>
    <div class="url ellipsis small">${esc(host)}</div>
    <div class="card row">
      ${icon('timer')}
      <div class="grow"><div>Blocked by <b>${esc(name)}</b></div>
      <div class="muted small">${info?.found && info.allowanceMinutes > 0 ? `${fmt(info.usedS)} used of ${fmt(info.allowanceMinutes * 60)}` : 'No allowance on this one'}</div></div>
    </div>
    <div class="actions">
      <button class="btn filled big" id="back">${icon('back')}Close tab</button>
      ${info?.web ? `<a class="btn tonal big" href="${info.web}/blocking" target="_blank">Block sets</a>` : ''}
    </div>
    <p class="quote muted">${QUOTES[Math.floor(Math.random() * QUOTES.length)]}</p>`
  document.getElementById('back')!.onclick = async () => {
    const t = await chrome.tabs.getCurrent()
    if (t) chrome.tabs.remove(t.id)
    else window.close()
  }
  document.title = `${host} blocked · Gatekeeper`

  // Come back on its own when the block lifts.
  if (info?.until) {
    const wait = info.until - Date.now() + 2000
    if (wait > 0 && wait < 2 ** 31) setTimeout(() => location.replace(url), wait)
  }
}

main()
