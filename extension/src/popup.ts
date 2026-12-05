import { icon, LOGO, fmt, esc } from './icons'
import { applyTheme, initTheme } from './theme'
import { describeRule, domainOf, sameRule, type Rule } from '../../shared/rules'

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

// ---- Block from this page ------------------------------------------------------------------

interface Details {
  url: string
  title?: string
  yt?: { name: string; handle: string; id: string; category: string; video: boolean }
}

interface Candidate {
  key: string
  icon: string
  title: string
  sub: string
  rule: Rule
}

/** What's in the active tab, asked from the page itself (channel, category). */
async function activeDetails(): Promise<Details | null> {
  // `popup.html?tab=<id>` (screenshot tests open the popup as a page) looks at that tab instead.
  const forced = Number(new URLSearchParams(location.search).get('tab'))
  const [tab] = forced ? [await chrome.tabs.get(forced)] : await chrome.tabs.query({ active: true, currentWindow: true })
  if (!tab?.url || !/^https?:/.test(tab.url) || tab.incognito) return null
  try {
    const d = await Promise.race([
      chrome.tabs.sendMessage(tab.id, { t: 'details' }),
      new Promise((r) => setTimeout(() => r(null), 1500)),
    ])
    if (d) return d as Details
  } catch {}
  // The page has no content script yet (opened before the extension): the address is enough.
  return { url: tab.url, title: tab.title }
}

/** The page's address without the noise: on YouTube just the video, elsewhere no query or #. */
function pageUrl(url: string): string {
  try {
    const u = new URL(url)
    if (/(^|\.)youtube\.com$/.test(u.hostname) && u.pathname === '/watch' && u.searchParams.get('v')) return `${u.origin}/watch?v=${u.searchParams.get('v')}`
    return `${u.origin}${u.pathname}`
  } catch {
    return url
  }
}

function candidates(d: Details): Candidate[] {
  const out: Candidate[] = []
  const yt = d.yt
  if (yt && (yt.handle || yt.id || yt.name)) {
    const value = yt.handle || yt.id || yt.name
    out.push({ key: 'channel', icon: 'channel', title: yt.name || value, sub: yt.handle && yt.name ? `Channel · ${yt.handle}` : 'YouTube channel', rule: { field: 'ytChannel', op: 'equals', value, ...(yt.name && yt.name !== value ? { label: yt.name } : {}) } })
  }
  if (yt?.category) out.push({ key: 'category', icon: 'category', title: yt.category, sub: 'Video category', rule: { field: 'ytCategory', op: 'equals', value: yt.category } })
  const domain = domainOf(d.url)
  if (domain) out.push({ key: 'site', icon: 'site', title: domain, sub: 'The whole site', rule: { field: 'domain', op: 'equals', value: domain } })
  const page = pageUrl(d.url)
  const short = page.replace(/^https?:\/\/(www\.)?/, '')
  if (short.replace(/\/$/, '') !== domain) out.push({ key: 'page', icon: 'page', title: 'Only this page', sub: short, rule: { field: 'url', op: 'prefix', value: page } })
  return out
}

const TARGET_KEY = 'popupTarget'
const NEW = '__new__'

async function quickAdd(st: any, box: HTMLElement) {
  const d = await activeDetails()
  if (!d) {
    box.remove()
    return
  }
  const items = candidates(d)
  if (!items.length) {
    box.remove()
    return
  }
  const sets: any[] = st.sets
  const saved = (await chrome.storage.local.get(TARGET_KEY))[TARGET_KEY]
  let target: string = sets.some((x) => x.id === saved) ? saved : sets[0]?.id ?? NEW
  let note = ''
  let busy = ''

  const draw = () => {
    const set = sets.find((x) => x.id === target)
    const locked = !!st.strictLocked
    box.innerHTML = `
      <div class="qa-head">
        <span class="t-tm grow">Block from this page</span>
      </div>
      <label class="qa-target">
        <span class="small muted">Add to</span>
        <select id="qa-target">
          ${sets.map((x) => `<option value="${esc(x.id)}" ${x.id === target ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}
          <option value="${NEW}" ${target === NEW ? 'selected' : ''}>New profile…</option>
        </select>
      </label>
      <div class="qa-rows">
        ${items.map((c) => {
          const blocked = set ? (set.block as Rule[]).some((r) => sameRule(r, c.rule)) : false
          const allowed = set ? (set.allow as Rule[]).some((r) => sameRule(r, c.rule)) : false
          const acts = blocked
            ? `<span class="tag err">${icon('check', 'icon')}Blocked</span>${locked ? '' : `<button class="btn text sm-btn state" data-undo="${c.key}" data-list="block" title="Take it out of this profile">Remove</button>`}`
            : allowed
              ? `<span class="tag ok">${icon('check', 'icon')}Allowed</span>${locked ? '' : `<button class="btn text sm-btn state" data-undo="${c.key}" data-list="allow" title="Take the exception out of this profile">Remove</button>`}`
              : `<button class="btn tonal sm-btn state" data-add="${c.key}" data-list="block" ${busy || locked ? 'disabled' : ''}>${busy === c.key ? 'Adding…' : 'Block'}</button>${set && !locked ? `<button class="btn text sm-btn state" data-add="${c.key}" data-list="allow" ${busy ? 'disabled' : ''} title="An exception: never blocked by this profile">Allow</button>` : ''}`
          return `<div class="qa-row"><span class="qa-ic">${icon(c.icon)}</span><span class="grow qa-text"><span class="t-bm ellipsis" title="${esc(c.title)}">${esc(c.title)}</span><span class="small muted ellipsis" title="${esc(c.sub)}">${esc(c.sub)}</span></span>${acts}</div>`
        }).join('')}
      </div>
      ${locked ? `<div class="small muted qa-note">${icon('lock')}Strict Mode is locked, so profiles can't change. Unlock it on the dashboard first.</div>` : ''}
      ${note ? `<div class="small qa-note ${note.startsWith('!') ? 'error' : 'muted'}">${esc(note.replace(/^!/, ''))}</div>` : ''}`

    ;(box.querySelector('#qa-target') as HTMLSelectElement).onchange = (e) => {
      target = (e.target as HTMLSelectElement).value
      if (target !== NEW) chrome.storage.local.set({ [TARGET_KEY]: target })
      note = ''
      draw()
    }
    box.querySelectorAll<HTMLButtonElement>('[data-add],[data-undo]').forEach((b) => {
      b.onclick = async () => {
        const c = items.find((x) => x.key === (b.dataset.add ?? b.dataset.undo))!
        const list = b.dataset.list as 'block' | 'allow'
        const remove = !!b.dataset.undo
        busy = c.key
        draw()
        const r = await send({
          t: 'addRule',
          list,
          rule: c.rule,
          remove,
          ...(target === NEW ? { newName: c.key === 'channel' || c.key === 'category' ? 'YouTube' : `Blocked sites` } : { setId: target }),
        })
        busy = ''
        if (r?.ok) {
          if (target === NEW && r.id) {
            target = r.id
            chrome.storage.local.set({ [TARGET_KEY]: target })
          }
          const fresh = await send({ t: 'status' })
          if (fresh?.sets) {
            sets.splice(0, sets.length, ...fresh.sets)
            st.strictLocked = fresh.strictLocked
          }
          const name = sets.find((x) => x.id === target)?.name ?? 'the profile'
          note = remove ? `Removed from ${name}.` : list === 'block' ? `${describeRule(c.rule)}: blocked by ${name}.` : `Allowed: ${name} won't block it.`
        } else {
          note = r?.error === 'strict' ? '!Strict Mode is locked, so profiles can\'t change. Unlock it on the dashboard first.' : `!Couldn't save: ${r?.error ?? 'no connection'}`
        }
        draw()
      }
    })
  }
  draw()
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
    <div class="card pad qa" id="qa"></div>
    ${access ? '' : `<div class="card pad" style="margin-bottom:10px;background:var(--warning-container);color:var(--on-warning-container)">
        <b>Allow Gatekeeper on all sites</b><span>Needed to track time and block sites.</span>
        <button class="btn filled state" id="grant" style="align-self:flex-start">Allow</button></div>`}
    <div class="card pad">
      <span class="t-bm muted">Today in ${esc(st.browser)}</span>
      <span class="huge">${fmt(total)}</span>
      <span class="small muted">${sites.length} site${sites.length === 1 ? '' : 's'}</span>
    </div>
    ${top.length ? `<div class="section">Top sites</div><div class="rows">${top.map(([d, s]) => `<div class="r site"><span class="t-bm ellipsis">${esc(d)}</span><span class="t-ll">${fmt(s)}</span><div class="bar"><i style="width:${Math.max(4, (s / max) * 100)}%"></i></div></div>`).join('')}</div>` : ''}
    <div class="section">Blocking in your browsers</div>
    ${st.sets.length
      ? `<div class="rows">${st.sets.map((s: any) => `<a class="r state" href="${st.web}/blocking/browser/${encodeURIComponent(s.id)}" target="_blank"><span class="grow t-bm ellipsis">${esc(s.name)}</span>${statusTag(s)}</a>`).join('')}</div>`
      : `<div class="card pad t-bm muted">Nothing blocked yet. Block something from the page above, or make a profile on the dashboard.</div>`}
    <div class="actions">
      <a class="btn filled state" href="${st.web}/" target="_blank">${icon('open')}Dashboard</a>
      <a class="btn tonal state" href="${st.web}/blocking" target="_blank">Blocking</a>
    </div>
    <footer class="small muted">
      <span class="grow">${st.syncError && st.pending ? `Offline · ${st.pending} waiting to sync` : st.syncedAt ? `Synced ${new Date(st.syncedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : 'Not synced yet'} · ${esc(/^\d/.test(st.version) ? 'v' + st.version : st.version)}</span>
      <button class="ibtn state" id="sync" title="Sync now">${icon('sync')}</button>
      ${st.strictLocked ? `<span class="small muted" title="Unlock Strict Mode on the dashboard to sign out">${icon('lock')}Strict Mode</span>` : '<button class="btn text state" id="out">Sign out</button>'}
    </footer>`

  quickAdd(st, document.getElementById('qa')!)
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
