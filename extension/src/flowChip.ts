/**
 * The flow timer on a web page (the phone's and the Windows app's, for sites): a small pill in the page's
 * bottom-right corner on a site with a daily allowance, showing what's left, green → amber → red. It sits
 * in a closed shadow root so pages can't restyle it. Click: Lock for 15 min (Quick Strict) or Hide on
 * this site. It only shows where a limit applies, never on the dashboard, and steps aside in full screen.
 */
import { flowColour } from '../../shared/flowColour'

declare const chrome: any

interface Info { site: string; leftS: number; frac: number; set: string; quick: { signedIn: boolean; locked: boolean; until: number | null; minutes: number } }

const words = (s: number) => { const m = Math.max(0, Math.floor(s / 60)); return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m` }
const len = (m: number) => { const h = Math.floor(m / 60), r = m % 60; return h === 0 ? `${r} min` : r === 0 ? (h === 1 ? '1 hour' : `${h} hours`) : `${h} h ${r} min` }
const clockAt = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

const CSS = `
:host { all: initial; position: fixed; right: 16px; bottom: 16px; z-index: 2147483646; font: 500 14px/20px Roboto, system-ui, 'Segoe UI', sans-serif; letter-spacing: 0.1px; }
.pill { display: inline-flex; align-items: center; height: 36px; padding: 0 16px; border: 0; border-radius: 18px; cursor: pointer; font: inherit; font-variant-numeric: tabular-nums;
  box-shadow: 0 1px 2px rgb(0 0 0 / .3), 0 2px 6px 2px rgb(0 0 0 / .15); transition: background-color .6s linear, color .6s linear; }
.pill:focus-visible { outline: 3px solid #625b71; outline-offset: 2px; }
.menu { position: absolute; right: 0; bottom: 44px; min-width: 220px; padding: 8px 0; border-radius: 4px; background: #f3edf7; color: #1d1b20;
  box-shadow: 0 2px 6px 2px rgb(0 0 0 / .15), 0 1px 2px rgb(0 0 0 / .3); }
.menu[hidden] { display: none; }
.label { padding: 8px 12px 4px; font: 500 14px/20px inherit; color: #49454f; }
.menu button { display: block; width: 100%; min-height: 48px; padding: 0 12px; border: 0; background: none; color: inherit; text-align: left; font: 400 16px/24px Roboto, system-ui, 'Segoe UI', sans-serif; letter-spacing: .5px; cursor: pointer; }
.menu button:hover, .menu button:focus-visible { background: rgb(29 27 32 / .08); outline: none; }
.menu button:disabled { opacity: .38; cursor: default; }
@media (prefers-color-scheme: dark) { .menu { background: #211f26; color: #e6e0e9; } .label { color: #cac4d0; } .menu button:hover, .menu button:focus-visible { background: rgb(230 224 233 / .08); } }
@media (prefers-reduced-motion: reduce) { .pill { transition: none; } }
`

export function initFlowChip() {
  if (window !== window.top) return
  let host: HTMLElement | null = null
  let root: ShadowRoot
  let pill: HTMLButtonElement
  let menu: HTMLDivElement
  let info: Info | null = null

  const build = () => {
    host = document.createElement('gatekeeper-flow')
    root = host.attachShadow({ mode: 'closed' })
    root.innerHTML = `<style>${CSS}</style><div class="menu" role="menu" hidden></div><button type="button" class="pill" aria-haspopup="menu" aria-expanded="false"></button>`
    pill = root.querySelector('.pill')!
    menu = root.querySelector('.menu')!
    pill.onclick = () => open(menu.hidden)
    root.addEventListener('keydown', (e: Event) => { if ((e as KeyboardEvent).key === 'Escape') open(false) })
    document.addEventListener('pointerdown', (e) => { if (!menu.hidden && e.target !== host) open(false) }, true)
    document.documentElement.appendChild(host)
  }

  const open = (on: boolean) => {
    if (!info) return
    menu.hidden = !on
    pill.setAttribute('aria-expanded', String(on))
    if (!on) return
    const q = info.quick
    const lock = q.until ? `<button type="button" disabled>Strict Mode locked until ${clockAt(q.until)}</button>`
      : !q.signedIn || q.locked ? '' : `<button type="button" role="menuitem" data-a="lock">Lock for ${len(q.minutes)}</button>`
    menu.innerHTML = `<div class="label">${info.set.replace(/[<>&]/g, '')}</div>${lock}<button type="button" role="menuitem" data-a="hide">Hide on ${info.site.replace(/[<>&]/g, '')}</button>`
    menu.querySelector<HTMLButtonElement>('[data-a=lock]')?.addEventListener('click', async () => {
      const r = await chrome.runtime.sendMessage({ t: 'quickStrict', minutes: q.minutes }).catch(() => null)
      if (r?.until && info) info.quick.until = r.until
      open(false)
    })
    menu.querySelector<HTMLButtonElement>('[data-a=hide]')?.addEventListener('click', async () => {
      await chrome.runtime.sendMessage({ t: 'flowHide', site: info?.site }).catch(() => null)
      host?.remove(); host = null; info = null
    })
    menu.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus()
  }

  const paint = (v: Info | null) => {
    info = v
    if (!v || document.fullscreenElement) { if (host) host.style.display = 'none'; return }
    if (!host) build()
    host!.style.display = ''
    const c = flowColour(v.frac)
    pill.style.background = c.bg
    pill.style.color = c.fg
    pill.textContent = `${words(v.leftS)} left`
    pill.setAttribute('aria-label', `${v.set}: ${words(v.leftS)} left on ${v.site}. Options`)
  }

  const tick = async () => {
    if (document.visibilityState !== 'visible') return
    const v = (await chrome.runtime.sendMessage({ t: 'flow', url: location.href }).catch(() => null)) as Info | null
    paint(v)
  }
  void tick()
  setInterval(tick, 15_000)
  document.addEventListener('visibilitychange', () => void tick())
  document.addEventListener('fullscreenchange', () => paint(info))
}
