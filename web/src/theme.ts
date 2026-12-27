// Light / dark / system and the 12 colour themes (same as Ontrack). Mirrored to localStorage so
// index.html paints the right theme before React starts.
import { useEffect, useState } from 'react'
import type { Appearance } from '../../shared/model'

export function effectiveDark(theme: Appearance['theme']): boolean {
  return theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
}

// Signed out there is no account yet, so the style stays as this device last had it.
export function useApplyAppearance(a: Appearance, signedOut = false) {
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const el = document.documentElement
      el.dataset.theme = effectiveDark(a.theme) ? 'dark' : 'light'
      if (!a.accent || a.accent === 'purple') delete el.dataset.accent
      else el.dataset.accent = a.accent
      if (!signedOut) el.classList.toggle('style-playful', a.style === 'playful')
      try {
        localStorage.setItem('gk-theme', a.theme)
        localStorage.setItem('gk-accent', a.accent || 'purple')
        if (!signedOut) localStorage.setItem('gk-style', a.style || 'default')
      } catch {
        /* private mode */
      }
      requestAnimationFrame(() =>
        document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(el).getPropertyValue('--surface').trim()),
      )
      // The Windows app: its minimise, maximise and close buttons sit on this page, so they take its text colour.
      try {
        window.GatekeeperDesktop?.setTitleBar?.(getComputedStyle(el).getPropertyValue('--md-sys-color-on-surface').trim())
      } catch {
        /* older app */
      }
      // The Android app colours its own bars to match.
      try {
        ;(window as any).GatekeeperAndroid?.setTheme?.(JSON.stringify({ theme: a.theme, accent: a.accent, dark: el.dataset.theme === 'dark' }))
      } catch {
        /* older app */
      }
    }
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [a.theme, a.accent, a.style, signedOut])
}

/** Re-renders when the effective light/dark changes (for swatch previews). */
export function useIsDark(): boolean {
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === 'dark')
  useEffect(() => {
    const mo = new MutationObserver(() => setDark(document.documentElement.dataset.theme === 'dark'))
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => mo.disconnect()
  }, [])
  return dark
}
