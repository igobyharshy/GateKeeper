// Getting a link to someone: the phone's share sheet when there is one, else copying it.
import { haptic } from '../../ui/haptic'

type AndroidShare = { share?: (text: string, url: string) => boolean }
const androidBridge = () => (window as unknown as { GatekeeperAndroid?: AndroidShare }).GatekeeperAndroid

/**
 * Whether a share sheet can open here. The Android app has none yet (its bridge has no `share`), so
 * there the sheets offer one honest button, Copy link, instead of a Send link that can only copy.
 */
export const canShare = () => typeof navigator.share === 'function' || typeof androidBridge()?.share === 'function'

/** shared: a system share sheet took it. copied: the link is on the clipboard. cancelled: the sheet was closed, nothing went anywhere. failed: neither worked. */
export type SendResult = 'shared' | 'copied' | 'cancelled' | 'failed'

/** Copies [text]: the clipboard API, then the old way (a selected hidden field) for webviews that block it. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch { /* blocked or missing: try the old way */ }
  return copyBySelection(text)
}

function copyBySelection(text: string): boolean {
  const field = document.createElement('textarea')
  field.value = text
  field.setAttribute('readonly', '')
  field.setAttribute('aria-hidden', 'true')
  field.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none'
  document.body.appendChild(field)
  const active = document.activeElement as HTMLElement | null
  try {
    field.select()
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    field.remove()
    active?.focus?.({ preventScroll: true })
  }
}

/** Copies the link only and marks the moment with a haptic. */
export async function copyLink(url: string): Promise<boolean> {
  if (!(await copyText(url))) return false
  haptic('confirm')
  return true
}

/** Opens the Android app's share sheet, then the browser's. A share that is refused for any reason but "cancelled" falls back to copying the link. */
export async function sendLink(text: string, url: string): Promise<SendResult> {
  try {
    if (androidBridge()?.share?.(text, url)) { haptic('confirm'); return 'shared' }
  } catch { /* an app without it */ }
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ text, url })
      haptic('confirm')
      return 'shared'
    } catch (e) {
      if ((e as DOMException)?.name === 'AbortError') return 'cancelled'
      // Not allowed here: copy instead.
    }
  }
  return (await copyLink(url)) ? 'copied' : 'failed'
}
