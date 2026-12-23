/**
 * The flow timer's colour, as on the phone (app/…/timer/FlowColors.kt): green 00B062, amber FFAB00 from 70 %
 * of the way, red D32F2F at the limit, sliding smoothly between them. Text is white, dark on the amber.
 */
const G = [0x00, 0xb0, 0x62], A = [0xff, 0xab, 0x00], R = [0xd3, 0x2f, 0x2f]
const mix = (a: number[], b: number[], k: number) => a.map((x, i) => Math.round(x + (b[i] - x) * k))

export function flowColour(frac: number): { bg: string; fg: string } {
  const f = Math.max(0, Math.min(1, frac))
  const [r, g, b] = f < 0.7 ? mix(G, A, f / 0.7) : mix(A, R, (f - 0.7) / 0.3)
  // Whichever text reads better on it: dark on green and amber, white on red (4.5:1 or more everywhere).
  const lin = (c: number) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }
  const L = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
  const onWhite = 1.05 / (L + 0.05), onDark = (L + 0.05) / 0.0614
  return { bg: `rgb(${r} ${g} ${b})`, fg: onDark >= onWhite ? '#1d1b20' : '#ffffff' }
}
