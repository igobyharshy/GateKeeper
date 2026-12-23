// Material 3 ripple: a press spreads a wave from the touch point across the control (md.sys.state.pressed).
// One listener for the whole document, so every control in the kit gets it without wrapping. Keyboard
// presses keep the flat pressed layer (base.css). Reduced motion turns it off (base.css hides .md-ripple).
const SELECTOR = '.btn, .ibtn, .chip, .seg > button, .menu-item, .nav-item, .fab, .navbar a, .lrow-main, .state'
const SKIP = '.switch, [data-no-ripple]'

function host(el: HTMLElement): HTMLElement {
  let h = el.querySelector<HTMLElement>(':scope > .md-ripple')
  if (!h) {
    h = document.createElement('span')
    h.className = 'md-ripple'
    h.setAttribute('aria-hidden', 'true')
    el.appendChild(h)
  }
  return h
}

function press(e: PointerEvent) {
  if (e.button !== 0) return
  const el = (e.target as Element | null)?.closest<HTMLElement>(SELECTOR)
  if (!el || el.matches(SKIP) || el.closest(SKIP) || (el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') return
  // The navigation bar draws its ripple in the indicator pill, like Android.
  const target = el.matches('.navbar a') ? el.querySelector<HTMLElement>('.ind') ?? el : el
  const r = target.getBoundingClientRect()
  if (r.width === 0 || r.height === 0) return
  const x = e.clientX - r.left, y = e.clientY - r.top
  const size = 2 * Math.hypot(Math.max(x, r.width - x), Math.max(y, r.height - y))
  const wave = document.createElement('i')
  wave.style.cssText = `width:${size}px;height:${size}px;left:${x - size / 2}px;top:${y - size / 2}px`
  host(target).appendChild(wave)
  el.classList.add('rippled')
  const born = performance.now()
  const end = () => {
    window.removeEventListener('pointerup', end)
    window.removeEventListener('pointercancel', end)
    // Let the wave reach most of the control before it fades, even after a quick tap.
    const wait = Math.max(0, 225 - (performance.now() - born))
    setTimeout(() => {
      wave.classList.add('out')
      setTimeout(() => { wave.remove(); if (!target.querySelector('.md-ripple > i')) el.classList.remove('rippled') }, 220)
    }, wait)
  }
  window.addEventListener('pointerup', end)
  window.addEventListener('pointercancel', end)
}

export function installRipple() {
  if (typeof window === 'undefined' || (window as { __gkRipple?: boolean }).__gkRipple) return
  ;(window as { __gkRipple?: boolean }).__gkRipple = true
  document.addEventListener('pointerdown', press, { passive: true })
}
