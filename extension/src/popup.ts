import { icon, LOGO, fmt, esc } from './icons'
import { applyTheme, initTheme } from './theme'
// The dashboard's M3 ripple, so a press looks the same in the popup and on the block page.
import { installRipple } from '../../web/src/ui/ripple'
import { domainOf, redditOf, ruleMatches, sameRule, type Rule, type Subject } from '../../shared/rules'

declare const chrome: any

installRipple()

const app = document.getElementById('app')!
const send = (msg: object): Promise<any> => chrome.runtime.sendMessage(msg)
initTheme()
/** A computer's popup: dense rows, the dashboard and Sync at the top. Firefox on Android keeps the phone's. */
const DESK = matchMedia('(pointer: fine)').matches

async function hasHostAccess(): Promise<boolean> {
  try {
    return await chrome.permissions.contains({ origins: ['<all_urls>'] })
  } catch {
    return true
  }
}

function header(st?: any) {
  if (DESK) {
    return `<header>${LOGO}<span class="name grow">Gatekeeper</span>${st ? `
      <button type="button" class="ibtn state" id="sync" title="Sync now" aria-label="Sync now">${icon('sync')}</button>
      <a class="btn outlined xs state" href="${st.web}/" target="_blank">Dashboard${icon('open')}</a>` : ''}</header>`
  }
  const sub = st?.email ?? ''
  return `<header>${LOGO}<div class="grow"><div class="name">Gatekeeper</div>${sub ? `<div class="small muted ellipsis">${esc(sub)}</div>` : ''}</div></header>`
}

function signedOut(web: string, error = '') {
  app.innerHTML = `${header()}
    <div class="card pad">
      <h2 class="t-hs">Sign in</h2>
      <p class="t-bm muted">Use your Gatekeeper account to sync your time and blocking with your phone and PC.</p>
      <form id="f">
        <div class="field"><label for="em">Email</label><input type="email" id="em" name="email" autocomplete="email" required /></div>
        <div class="field"><label for="pw">Password</label><input type="password" id="pw" name="password" autocomplete="current-password" required /></div>
        <div class="error small" role="alert">${esc(error)}</div>
        <button class="btn filled big block state" id="go">Sign in</button>
      </form>
      <a class="btn text block state" href="${web}/" target="_blank">Create account</a>
    </div>`
  const f = document.getElementById('f') as HTMLFormElement
  f.onsubmit = async (e) => {
    e.preventDefault()
    const go = document.getElementById('go') as HTMLButtonElement
    go.disabled = true
    go.textContent = 'Signing in…'
    const data = new FormData(f)
    const r = await send({ t: 'signIn', email: String(data.get('email')).trim(), password: String(data.get('password')) })
    if (r?.error) signedOut(web, r.error === 'Invalid login credentials' ? 'That email and password don’t match.' : r.error)
    else render(true)
  }
}

/** What a profile is doing now. */
function statusTag(s: any): string {
  if (s.elsewhere) return '<span class="tag off">Other devices</span>'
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
  /** Reddit post page: its community and author. */
  rd?: { sub: string; user: string }
}

interface Candidate {
  key: string
  icon: string
  title: string
  sub: string
  rule: Rule
  /** The channel as blocking sees it, so a rule made elsewhere (an imported UC… id) counts too. */
  subject?: Subject
}

/** What's in the active tab, asked from the page itself (channel, category). */
async function activeDetails(): Promise<Details | null> {
  // `popup.html?tab=<id>` (screenshot tests open the popup as a page) looks at that tab instead.
  const forced = Number(new URLSearchParams(location.search).get('tab'))
  let [tab] = forced ? [await chrome.tabs.get(forced)] : await chrome.tabs.query({ active: true, currentWindow: true })
  // Firefox for Android can open the popup as a page of its own, so "the active tab" is the popup:
  // ask the background which site you were on.
  if (!forced && (!tab?.url || !/^https?:/.test(tab.url))) tab = (await send({ t: 'frontTab' }).catch(() => null)) ?? tab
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
    out.push({ key: 'channel', icon: 'channel', title: yt.name || value, sub: yt.handle && yt.name ? `Channel · ${yt.handle}` : 'YouTube channel', rule: { field: 'ytChannel', op: 'equals', value, ...(yt.name && yt.name !== value ? { label: yt.name } : {}) }, subject: { ytChannel: [yt.name, yt.handle, yt.id].filter(Boolean).join('\n') } })
  }
  if (yt?.category) out.push({ key: 'category', icon: 'category', title: yt.category, sub: 'Video category', rule: { field: 'ytCategory', op: 'equals', value: yt.category } })
  // Reddit: the post's community and author, or the community / profile this address is.
  const rdNames = [...new Set([d.rd?.sub, d.rd?.user, ...redditOf(d.url)].filter((x): x is string => !!x))]
  for (const n of rdNames) {
    const user = n.startsWith('u/')
    out.push({ key: `rd:${n}`, icon: user ? 'person' : 'forum', title: n, sub: user ? 'Reddit user, everywhere on Reddit' : 'Reddit community, everywhere on Reddit', rule: { field: 'reddit', op: 'equals', value: n }, subject: { reddit: n } })
  }
  const domain = domainOf(d.url)
  if (domain) out.push({ key: 'site', icon: 'site', title: domain, sub: 'The whole site', rule: { field: 'domain', op: 'equals', value: domain } })
  const page = pageUrl(d.url)
  const short = page.replace(/^https?:\/\/(www\.)?/, '')
  if (short.replace(/\/$/, '') !== domain) out.push({ key: 'page', icon: 'page', title: 'Only this page', sub: short, rule: { field: 'url', op: 'prefix', value: page } })
  return out
}

const OPEN_KEY = 'popupTarget'
const NEW = '__new__'

/**
 * Blocking, the Dawdle Block way: the profiles are the list. Tap one and it opens right there
 * with what this page offers (its YouTube channel, video category, site, this page), each with
 * Block / Allow for that profile. The last one opened stays open next time.
 */
async function blocking(st: any, box: HTMLElement) {
  const sets: any[] = st.sets
  const saved = (await chrome.storage.local.get(OPEN_KEY))[OPEN_KEY]
  let open: string | null = sets.some((x) => x.id === saved) ? saved : sets.length === 1 ? sets[0].id : saved === NEW ? NEW : null
  let details: Details | null | undefined // undefined: still reading the page
  let note = ''
  let busy = ''

  const pageLine = (items: Candidate[]) => {
    if (details === undefined) return `<div class="small muted pb-page">Reading this page…</div>`
    if (!details || !items.length) return `<div class="small muted pb-page">Open a website to block things from it.</div>`
    return '' // the rows below already name the channel, site and page
  }

  /** The profile's rule for this candidate: the same rule, or (channels) any one-condition rule that matches it. */
  const hit = (list: Rule[], c: Candidate): Rule | undefined =>
    list.find((r) => sameRule(r, c.rule)) ?? (c.subject ? list.find((r) => (r.field === 'ytChannel' || r.field === 'reddit') && r.field === c.rule.field && !(r.and ?? []).length && ruleMatches(r, c.subject!)) : undefined)

  const actions = (set: any | null, items: Candidate[]) => {
    const locked = !!st.strictLocked
    const rows = items.map((c) => {
      const blocked = !!set && !!hit(set.block, c)
      const allowed = !!set && !!hit(set.allow, c)
      const dis = busy ? 'disabled' : ''
      const acts = blocked
        ? `<span class="tag err">${icon('check', 'icon')}Blocked</span>${locked ? '' : `<button class="btn text sm-btn state" data-undo="${c.key}" data-list="block" ${dis}>Remove</button>`}`
        : allowed
          ? `<span class="tag ok">${icon('check', 'icon')}Allowed</span>${locked ? '' : `<button class="btn text sm-btn state" data-undo="${c.key}" data-list="allow" ${dis}>Remove</button>`}`
          : `<button class="btn tonal sm-btn state" data-add="${c.key}" data-list="block" ${dis}>${busy === c.key ? 'Adding…' : 'Block'}</button>${set && !locked ? `<button class="btn text sm-btn state" data-add="${c.key}" data-list="allow" ${dis} title="An exception: this profile never blocks it">Allow</button>` : ''}`
      return `<div class="qa-row"><span class="qa-ic">${icon(c.icon)}</span><span class="grow qa-text"><span class="t-bm ellipsis" title="${esc(c.title)}">${esc(c.title)}</span><span class="small muted ellipsis" title="${esc(c.sub)}">${esc(c.sub)}</span></span>${acts}</div>`
    })
    return rows.join('')
  }

  const draw = () => {
    const items = details ? candidates(details) : []
    const locked = !!st.strictLocked
    const body = (set: any | null) => `
      <div class="pb-body">
        ${pageLine(items)}
        ${items.length ? `<div class="qa-rows">${actions(set, items)}</div>` : ''}
        ${locked && items.length ? `<div class="small muted qa-note">${icon('lock')}Strict Mode is locked: you can add blocks, not remove or allow.</div>` : ''}
        ${note ? `<div class="small qa-note ${note.startsWith('!') ? 'error' : 'muted'}">${esc(note.replace(/^!/, ''))}</div>` : ''}
        ${set ? `<div class="pb-foot"><span class="small muted grow">${set.block.length} blocked · ${set.allow.length} allowed</span><a class="btn text sm-btn state" href="${st.web}/blocking/browser/${encodeURIComponent(set.id)}" target="_blank">${icon('open')}Edit</a></div>` : ''}
      </div>`
    box.innerHTML = `
      <div class="pb-list">
        ${sets.map((s) => `
          <div class="pb ${open === s.id ? 'open' : ''}">
            <button class="pb-head state" data-open="${esc(s.id)}" aria-expanded="${open === s.id}">
              <span class="grow t-bm ellipsis">${esc(s.name)}</span>${statusTag(s)}${icon('chev', 'i chev')}
            </button>
            ${open === s.id ? body(s) : ''}
          </div>`).join('')}
        <div class="pb ${open === NEW ? 'open' : ''}">
          <button class="pb-head state" data-open="${NEW}" aria-expanded="${open === NEW}">
            ${icon('add')}<span class="grow t-bm">New profile</span>${icon('chev', 'i chev')}
          </button>
          ${open === NEW ? body(null) : ''}
        </div>
      </div>`

    box.querySelectorAll<HTMLButtonElement>('[data-open]').forEach((b) => {
      b.onclick = () => {
        const id = b.dataset.open!
        open = open === id ? null : id
        note = ''
        chrome.storage.local.set({ [OPEN_KEY]: open })
        draw()
      }
    })
    box.querySelectorAll<HTMLButtonElement>('[data-add],[data-undo]').forEach((b) => {
      b.onclick = async () => {
        const c = items.find((x) => x.key === (b.dataset.add ?? b.dataset.undo))!
        const list = b.dataset.list as 'block' | 'allow'
        const remove = !!b.dataset.undo
        const target = open!
        busy = c.key
        draw()
        const set = sets.find((x) => x.id === target)
        // Remove takes out the rule that actually matched (an imported one keeps its own value).
        const rule = remove && set ? hit(set[list], c) ?? c.rule : c.rule
        const r = await send({
          t: 'addRule',
          list,
          rule,
          remove,
          ...(target === NEW ? { newName: c.key === 'channel' || c.key === 'category' ? 'YouTube' : 'Blocked sites' } : { setId: target }),
        })
        busy = ''
        if (r?.ok) {
          const fresh = await send({ t: 'status' })
          if (fresh?.sets) {
            sets.splice(0, sets.length, ...fresh.sets)
            st.strictLocked = fresh.strictLocked
          }
          if (target === NEW && r.id) {
            open = r.id
            chrome.storage.local.set({ [OPEN_KEY]: open })
          }
          const name = sets.find((x) => x.id === open)?.name ?? 'the profile'
          note = remove ? `Removed from ${name}.` : list === 'block' ? `Blocked by ${name}. Applies right away.` : `Allowed: ${name} won’t block it.`
        } else {
          note = r?.error === 'strict' ? "!Strict Mode is locked, so that can’t change. Unlock it on the dashboard first." : `!Couldn’t save: ${r?.error ?? 'no connection'}`
        }
        draw()
      }
    })
  }
  draw()
  details = await activeDetails()
  draw()
}

// ---- Quick Strict ------------------------------------------------------------------------------
// Lock this computer's Strict Mode for a while (this browser's, when it isn't on one), as on the block page and the dashboard.
// The chevron opens the lengths in place under the button; picking one locks for that long.

const QUICK_LENGTHS = [5, 15, 60, 120, 240, 480]
const lengthWords = (m: number) => { const h = Math.floor(m / 60), r = m % 60; return h === 0 ? `${r} min` : r === 0 ? (h === 1 ? '1 hour' : `${h} hours`) : `${h} h ${r} min` }
const clockAt = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
const quickNote = (until: number) => `<div class="qs-note locked-note" role="status">${icon('lock')}<span>${DESK ? 'Locked' : 'Strict Mode is locked'} until ${clockAt(until)}</span></div>`

function quickHtml(st: any): string {
  if (st.quickUntil) return `<div class="line-row"><div class="section">Strict Mode</div><div id="qs-box">${quickNote(st.quickUntil)}</div></div>`
  if (st.strictLocked) return '' // Already locked: the footer says so.
  const m = st.quickMinutes ?? 15
  return `<div class="line-row"><div class="section">Strict Mode</div>
    <div id="qs-box">
      <div class="qs-split split">
        <button type="button" class="btn tonal state qs-main" id="qs-lock">${icon('lock')}Lock for ${lengthWords(m)}</button>
        <button type="button" class="btn tonal state qs-more" id="qs-more" aria-label="Lock for another length" aria-expanded="false" aria-controls="qs-lens">${icon('chev')}</button>
      </div>
      <div class="qs-lens lens" id="qs-lens" role="group" aria-label="Lock for" hidden>
        ${QUICK_LENGTHS.map((x) => `<button type="button" class="state${x === m ? ' sel' : ''}" data-m="${x}">${lengthWords(x)}</button>`).join('')}
      </div>
      <p class="small muted qs-line" id="qs-line">Locks this computer right away. Nothing ends it early.</p>
    </div></div>`
}

function wireQuick(st: any) {
  const box = document.getElementById('qs-box')
  const main = document.getElementById('qs-lock') as HTMLButtonElement | null
  if (!box || !main) return
  const more = document.getElementById('qs-more')!
  const lens = document.getElementById('qs-lens')!
  const line = document.getElementById('qs-line')!
  const lock = async (minutes: number) => {
    box.querySelectorAll('button').forEach((b) => ((b as HTMLButtonElement).disabled = true))
    const r = await send({ t: 'quickStrict', minutes }).catch((e: any) => ({ error: String(e?.message ?? e) }))
    if (!r || r.error) {
      box.querySelectorAll('button').forEach((b) => ((b as HTMLButtonElement).disabled = false))
      line.textContent = r?.error ?? 'That didn’t work. Try again.'
      line.classList.add('err')
      return
    }
    box.innerHTML = quickNote(r.until)
  }
  main.onclick = () => void lock(st.quickMinutes ?? 15)
  more.onclick = () => {
    const open = lens.hidden
    lens.hidden = !open
    more.setAttribute('aria-expanded', String(open))
    if (open) lens.querySelector<HTMLButtonElement>('.sel, button')?.focus()
  }
  lens.querySelectorAll<HTMLButtonElement>('button').forEach((b) => (b.onclick = () => void lock(Number(b.dataset.m))))
}

/** Block this site for now, on every device, without a profile: an hour or until tomorrow. */
async function quickSite(web: string) {
  const box = document.getElementById('quick-site')
  if (!box) return
  const tab = await send({ t: 'frontTab' })
  let site = ''
  try { site = new URL(tab?.url ?? '').hostname.replace(/^www\./, '') } catch { return }
  if (!site || (web && String(tab?.url).startsWith(web))) return
  box.innerHTML = `<div class="line-row"><div class="section">Block ${DESK ? 'this site' : esc(site)} for now</div>
    <div class="qb-row"><button type="button" class="btn tonal state" data-q="60">For 1 hour</button><button type="button" class="btn tonal state" data-q="tomorrow">Until tomorrow</button></div>
    <p class="small muted qb-note" role="status">${DESK ? `${esc(site)}, on every device.` : 'On every device. Nothing else in your profiles changes.'}</p></div>`
  box.querySelectorAll<HTMLButtonElement>('[data-q]').forEach((b) => (b.onclick = async () => {
    const tomorrow = b.dataset.q === 'tomorrow'
    box.querySelectorAll<HTMLButtonElement>('[data-q]').forEach((x) => (x.disabled = true))
    const r = await send({ t: 'quickBlock', site, minutes: tomorrow ? 0 : 60, tomorrow })
    const note = box.querySelector('.qb-note')!
    if (r?.until) note.textContent = `${site} is blocked until ${new Date(r.until).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}, on every device.`
    else {
      note.textContent = r?.error ?? 'Couldn’t block it. Try again.'
      box.querySelectorAll<HTMLButtonElement>('[data-q]').forEach((x) => (x.disabled = false))
    }
  }))
}

/** "Hide on this site" from the flow timer can be undone here, on the site it was hidden on. */
async function flowHiddenLine(hidden: string[]) {
  const box = document.getElementById('flow-hidden')
  if (!box || !hidden.length) return
  const tab = await send({ t: 'frontTab' })
  let site = ''
  try { site = new URL(tab?.url ?? '').hostname.replace(/^www\./, '') } catch { return }
  if (!hidden.includes(site)) return
  box.innerHTML = `<div class="flow-off small"><span class="grow">The float timer is hidden on ${esc(site)}</span><button type="button" class="btn text state" id="flow-show">Show it</button></div>`
  document.getElementById('flow-show')!.onclick = async () => {
    await send({ t: 'floatSet', show: site })
    box.innerHTML = ''
  }
}

async function render(refresh = false) {
  const st = await send({ t: 'status' })
  if (!st) return
  applyTheme(st.appearance)
  if (!st.signedIn) return signedOut(st.web)
  const access = await hasHostAccess()

  const synced = st.syncError && st.pending ? `Offline · ${st.pending} waiting to sync` : st.syncedAt ? `Synced ${new Date(st.syncedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : 'Not synced yet'
  const version = esc(/^\d/.test(st.version) ? 'v' + st.version : st.version)
  const signOut = st.strictLocked ? `<span class="small muted" title="Unlock Strict Mode on the dashboard to sign out">${icon('lock')}Strict Mode</span>` : '<button type="button" class="btn text state" id="out">Sign out</button>'
  app.innerHTML = `${header(st)}
    ${access ? '' : `<div class="card pad grant">
        <b>Allow Gatekeeper on all sites</b><span>Needed to track time and block sites.</span>
        <button type="button" class="btn filled state" id="grant">Allow</button></div>`}
    ${DESK
    ? `<div class="section first"><span class="grow">Block from this page</span><a class="link" href="${st.web}/blocking" target="_blank">All blocking</a></div>`
    : '<div class="section first">Block from this page · tap a profile</div>'}
    <div id="blocking"></div>
    <div id="quick-site"></div>
    ${quickHtml(st)}
    <div id="flow-hidden"></div>
    ${DESK
    ? `<footer class="small muted"><span class="grow ellipsis" title="${esc(st.email)} · ${version}">${esc(st.email)}</span><span>${synced}</span>${signOut}</footer>`
    : `<div class="actions">
      <a class="btn filled state" href="${st.web}/" target="_blank">${icon('open')}Dashboard</a>
      <a class="btn tonal state" href="${st.web}/blocking" target="_blank">All blocking</a>
    </div>
    <footer class="small muted">
      <span class="grow">${synced} · ${version}</span>
      <button class="ibtn state" id="sync" title="Sync now">${icon('sync')}</button>
      ${signOut}
    </footer>`}`

  blocking(st, document.getElementById('blocking')!)
  wireQuick(st)
  void flowHiddenLine(st.flowHidden ?? [])
  void quickSite(st.web)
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
  // Opening the popup also pulls the latest block sets, then redraws once.
  if (refresh) send({ t: 'sync' }).then(() => render())
}

render(true)
