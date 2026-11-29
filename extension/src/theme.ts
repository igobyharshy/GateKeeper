// The extension's pages follow the theme and colour chosen on the dashboard (Settings › Appearance).
declare const chrome: any

export function applyTheme(a?: { theme?: string; accent?: string } | null) {
  const el = document.documentElement
  const mode = a?.theme ?? 'system'
  const dark = mode === 'dark' || (mode === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
  el.dataset.theme = dark ? 'dark' : 'light'
  if (!a?.accent || a.accent === 'purple') delete el.dataset.accent
  else el.dataset.accent = a.accent
}

/** Apply the saved theme as early as possible. */
export async function initTheme() {
  try {
    const { appearance } = await chrome.storage.local.get('appearance')
    applyTheme(appearance)
  } catch {
    applyTheme(null)
  }
}
