// Haptics for the Partners prototypes (DESIGN.md, Motion & Haptics): a light tick for toggles and
// selection, firmer for confirm, a soft pulse for a rare milestone. Never for routine taps.
// Does nothing until the Android app exposes window.GatekeeperAndroid.haptic(kind).
export type HapticKind = 'tick' | 'confirm' | 'milestone'

export function haptic(kind: HapticKind) {
  const bridge = (window as unknown as { GatekeeperAndroid?: { haptic?: (k: string) => void } }).GatekeeperAndroid
  if (typeof bridge?.haptic !== 'function') return
  try { bridge.haptic(kind) } catch { /* older app */ }
}
