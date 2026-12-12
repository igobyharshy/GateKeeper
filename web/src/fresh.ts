// The phone and Windows apps keep the dashboard open for days, so a page loaded before an update
// would keep running the old code. When the page comes back into view (at most every 5 minutes),
// it asks the server which build is current and reloads itself if that build is newer.

const SCRIPT = /\/assets\/index-[\w-]+\.js/

function current(): string | null {
  const s = document.querySelector<HTMLScriptElement>('script[type="module"][src*="/assets/index-"]')
  return s ? new URL(s.src).pathname : null
}

export function keepFresh(): void {
  const mine = current()
  if (!mine || import.meta.env.DEV) return
  let last = Date.now()
  const check = async () => {
    if (document.visibilityState !== 'visible' || Date.now() - last < 5 * 60_000) return
    last = Date.now()
    try {
      const html = await (await fetch('/', { cache: 'no-store' })).text()
      const live = SCRIPT.exec(html)?.[0]
      if (live && live !== mine) location.reload()
    } catch { /* offline: try again next time */ }
  }
  document.addEventListener('visibilitychange', () => void check())
  window.addEventListener('focus', () => void check())
}
