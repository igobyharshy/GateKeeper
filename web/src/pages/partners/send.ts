// Sending a link the way a phone sends things, falling back to copying it.
import { haptic } from '../../ui/haptic'

type AndroidShare = { share?: (text: string, url: string) => boolean }
const androidBridge = () => (window as unknown as { GatekeeperAndroid?: AndroidShare }).GatekeeperAndroid

/** shared: a system share sheet took it. copied: it is on the clipboard. cancelled: the sheet was closed, nothing went anywhere. failed: neither worked. */
export type SendResult = 'shared' | 'copied' | 'cancelled' | 'failed'

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

/** Tries the Android app's share sheet (when it has one), then the browser's, then copies "text url". */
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
  if (!(await copyText(`${text} ${url}`))) return 'failed'
  haptic('confirm')
  return 'copied'
}
