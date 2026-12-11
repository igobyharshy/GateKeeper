// Haptics (DESIGN.md, Motion & Haptics): a light tick for toggles and
// selection, firmer for confirm, a soft pulse for a rare milestone. Never for routine taps.
// The Android app (Build 38+) answers through window.GatekeeperAndroid.haptic(kind); elsewhere it does nothing.
export type HapticKind = 'tick' | 'confirm' | 'milestone'

export function haptic(kind: HapticKind) {
  const bridge = (window as unknown as { GatekeeperAndroid?: { haptic?: (k: string) => void } }).GatekeeperAndroid
  if (typeof bridge?.haptic !== 'function') return
  try { bridge.haptic(kind) } catch { /* older app */ }
}
