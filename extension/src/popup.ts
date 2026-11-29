import { icon, LOGO, fmt, esc } from './icons'
import { applyTheme, initTheme } from './theme'

declare const chrome: any

const app = document.getElementById('app')!
const send = (msg: object): Promise<any> => chrome.runtime.sendMessage(msg)
initTheme()

async function hasHostAccess(): Promise<boolean> {
  try {
    return await chrome.permissions.contains({ origins: ['<all_urls>'] })
  } catch {
    return true
  }
}

function header(sub = '') {
  return `<header>${LOGO}<div class="grow"><div class="name">Gatekeeper</div>${sub ? `<div class="small muted ellipsis">${esc(sub)}</div>` : ''}</div></header>`
}

function signedOut(web: string, error = '') {
  app.innerHTML = `${header()}
    <div class="card pad">
      <h2 class="t-hs">Sign in</h2>
      <p class="t-bm muted">Use your Gatekeeper account to sync your time and block sets with your phone and PC.</p>
      <form id="f">
        <div class="field"><label>Email</label><input type="email" name="email" autocomplete="email" required /></div>
        <div class="field"><label>Password</label><input type="password" name="password" autocomplete="current-password" required /></div>
        <div class="error small">${esc(error)}</div>
        <button class="btn filled big block state" id="go">Sign in</button>
      </form>
      <a class="btn text block state" href="${web}/" target="_blank">Create an account</a>
    </div>`
  const f = document.getElementById('f') as HTMLFormElement
  f.onsubmit = async (e) => {
    e.preventDefault()
    const go = document.getElementById('go') as HTMLButtonElement
    go.disabled = true
    go.textContent = 'Signing in…'
    const data = new FormData(f)
    const r = await send({ t: 'signIn', email: String(data.get('email')).trim(), password: String(data.get('password')) })
    if (r?.error) signedOut(web, r.error === 'Invalid login credentials' ? 'Wrong email or password.' : r.error)
    else render(true)
  }
}

function statusTag(s: any): string {
  if (!s.enabled) return '<span class="tag off">Off</span>'
  if (!s.on) return '<span class="tag off">Not now</span>'
  if (s.allowS === 0) return '<span class="tag err">Blocking</span>'
  if (s.leftS === 0) return '<span class="tag err">Used up</span>'
  return `<span class="tag ${s.leftS < 300 ? 'warn' : 'ok'}">${fmt(s.leftS)} left</span>`
}

async function render(refresh = false) {
  const st = await send({ t: 'status' })
  if (!st) return
  applyTheme(st.appearance)
  if (!st.signedIn) return signedOut(st.web)
  const sites = Object.entries(st.today as Record<string, number>).sort((a, b) => b[1] - a[1])
  const total = sites.reduce((a, [, s]) => a + s, 0)
  const top = sites.slice(0, 5)
  const max = top[0]?.[1] ?? 1
  const access = await hasHostAccess()

  app.innerHTML = `${header(st.email)}
    ${access ? '' : `<div class="card pad" style="margin-bottom:10px;background:var(--warning-container);color:var(--on-warning-container)">
        <b>Allow Gatekeeper on all sites</b><span>Needed to track time and block sites.</span>
        <button class="btn filled state" id="grant" style="align-self:flex-start">Allow</button></div>`}
    <div class="card pad">
      <span class="t-bm muted">Today in ${esc(st.browser)}</span>
      <span class="huge">${fmt(total)}</span>
      <span class="small muted">${sites.length} site${sites.length === 1 ? '' : 's'}</span>
    </div>
    ${top.length ? `<div class="section">Top sites</div><div class="rows">${top.map(([d, s]) => `<div class="r site"><span class="t-bm ellipsis">${esc(d)}</span><span class="t-ll">${fmt(s)}</span><div class="bar"><i style="width:${Math.max(4, (s / max) * 100)}%"></i></div></div>`).join('')}</div>` : ''}
    <div class="section">Block sets</div>
    ${st.sets.length
      ? `<div class="rows">${st.sets.map((s: any) => `<div class="r"><span class="grow t-bm ellipsis">${esc(s.name)}</span>${statusTag(s)}</div>`).join('')}</div>`
      : `<div class="card pad t-bm muted">No browser profiles yet. Make one on the dashboard; it works here within seconds.</div>`}
    <div class="actions">
      <a class="btn filled state" href="${st.web}/" target="_blank">${icon('open')}Dashboard</a>
      <a class="btn tonal state" href="${st.web}/profiles" target="_blank">Profiles</a>
    </div>
    <footer class="small muted">
      <span class="grow">${st.syncError && st.pending ? `Offline · ${st.pending} waiting to sync` : st.syncedAt ? `Synced ${new Date(st.syncedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : 'Not synced yet'} · ${esc(/^\d/.test(st.version) ? 'v' + st.version : st.version)}</span>
      <button class="ibtn state" id="sync" title="Sync now">${icon('sync')}</button>
      ${st.strictLocked ? `<span class="small muted" title="Unlock Strict Mode on the dashboard to sign out">${icon('lock')}Strict Mode</span>` : '<button class="btn text state" id="out">Sign out</button>'}
    </footer>`

  document.getElementById('grant')?.addEventListener('click', async () => {
    await chrome.permissions.request({ origins: ['<all_urls>'] })
    render()
  })
  document.getElementById('sync')!.onclick = async () => {
    await send({ t: 'sync' })
    render()
  }
  const out = document.getElementById('out')
  if (out) out.onclick = async () => {
    await send({ t: 'signOut' })
    render()
  }
  // Opening the popup also pulls the latest block sets.
  if (refresh) send({ t: 'sync' }).then(() => render())
}

render(true)
