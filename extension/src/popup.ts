import { icon, LOGO, fmt, esc } from './icons'

declare const chrome: any

const app = document.getElementById('app')!
const send = (msg: object): Promise<any> => chrome.runtime.sendMessage(msg)

async function hasHostAccess(): Promise<boolean> {
  try {
    return await chrome.permissions.contains({ origins: ['<all_urls>'] })
  } catch {
    return true
  }
}

function header(sub = '') {
  return `<header class="row">${LOGO}<div class="grow"><h1>Gatekeeper</h1>${sub ? `<div class="muted small ellipsis">${esc(sub)}</div>` : ''}</div></header>`
}

function signedOut(web: string, error = '') {
  app.innerHTML = `${header()}
    <div class="card hero">
      <h2 style="font-size:24px;line-height:32px">Sign in</h2>
      <p class="muted" style="margin:8px 0 20px">Use your Gatekeeper account to sync your time and block sets with your phone and PC.</p>
      <form id="f">
        <input class="input" type="email" name="email" placeholder="Email" autocomplete="email" required />
        <input class="input" type="password" name="password" placeholder="Password" autocomplete="current-password" required />
        <div class="error small" id="err">${esc(error)}</div>
        <button class="btn filled big block" id="go">Sign in</button>
      </form>
      <a class="btn text block" style="margin-top:8px" href="${web}/login" target="_blank">Create an account</a>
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
    else render()
  }
}

function statusChip(s: any): string {
  if (!s.enabled) return '<span class="chip off">Off</span>'
  if (!s.on) return '<span class="chip off">Not now</span>'
  if (s.allowS === 0) return '<span class="chip bad">Blocking</span>'
  if (s.leftS === 0) return '<span class="chip bad">Used up</span>'
  return `<span class="chip ${s.leftS < 300 ? 'warn' : 'ok'}">${fmt(s.leftS)} left</span>`
}

async function render() {
  const st = await send({ t: 'status' })
  if (!st) return
  if (!st.signedIn) return signedOut(st.web)
  const sites = Object.entries(st.today as Record<string, number>).sort((a, b) => b[1] - a[1])
  const total = sites.reduce((a, [, s]) => a + s, 0)
  const top = sites.slice(0, 5)
  const max = top[0]?.[1] ?? 1
  const access = await hasHostAccess()

  app.innerHTML = `${header(st.email)}
    ${
      access
        ? ''
        : `<div class="card" style="margin-bottom:12px;background:var(--warn-container);color:var(--on-warn-container)">
             <b>Allow Gatekeeper on all sites</b><p style="margin:4px 0 12px">Needed to track time and block sites.</p>
             <button class="btn filled" id="grant">Allow</button></div>`
    }
    <div class="card hero">
      <div class="muted">Today in ${esc(st.browser)}</div>
      <div class="huge">${fmt(total)}</div>
      <div class="muted small">${sites.length} site${sites.length === 1 ? '' : 's'}</div>
    </div>
    ${
      top.length
        ? `<div class="label">Top sites</div><div class="group">${top
            .map(
              ([d, s]) => `<div class="item site"><div class="ellipsis">${esc(d)}</div><div class="muted">${fmt(s)}</div>
                 <div class="bar"><i style="width:${Math.max(4, (s / max) * 100)}%"></i></div></div>`,
            )
            .join('')}</div>`
        : ''
    }
    <div class="label">Block sets</div>
    ${
      st.sets.length
        ? `<div class="group">${st.sets
            .map((s: any) => `<div class="item row"><div class="grow ellipsis">${esc(s.name)}</div>${statusChip(s)}</div>`)
            .join('')}</div>`
        : `<div class="card muted">No block sets yet. Make one on the web dashboard; it applies here within a few minutes.</div>`
    }
    <div class="actions">
      <a class="btn filled" href="${st.web}/" target="_blank">${icon('open')}Dashboard</a>
      <a class="btn tonal" href="${st.web}/blocking" target="_blank">Block sets</a>
    </div>
    <footer class="muted small">
      <span class="grow">${
        st.syncError && st.pending
          ? `Offline · ${st.pending} waiting to sync`
          : st.syncedAt
            ? `Synced ${new Date(st.syncedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
            : 'Not synced yet'
      } · ${esc(/^\d/.test(st.version) ? "v" + st.version : st.version)}</span>
      <button class="btn text" id="sync" title="Sync now">${icon('sync')}</button>
      <button class="btn text" id="out">Sign out</button>
    </footer>`

  document.getElementById('grant')?.addEventListener('click', async () => {
    await chrome.permissions.request({ origins: ['<all_urls>'] })
    render()
  })
  document.getElementById('sync')!.onclick = async () => {
    await send({ t: 'sync' })
    render()
  }
  document.getElementById('out')!.onclick = async () => {
    await send({ t: 'signOut' })
    render()
  }
}

render()
