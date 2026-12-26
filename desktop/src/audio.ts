/**
 * Is sound coming out of the speakers right now? (Build 28.) Read from the default playback
 * device's peak meter (WASAPI IAudioMeterInformation) through koffi. Watching a video or listening
 * without touching the mouse is still screen time, so the away timer waits while sound plays.
 * Any failure means "don't know", which counts as silent: then only the old away timer applies.
 */

let meter: { obj: unknown; getPeak: unknown; at: number } | null = null
let broken = false
let koffiRef: any = null
/** COM method types, made once (koffi refuses a second type of the same name). */
let protos: Record<string, unknown> | null = null

const S_OK = 0
const CLSCTX_ALL = 23
const E_RENDER = 0
const E_MULTIMEDIA = 1
/** The default device can change (headphones plugged in): ask Windows again this often. */
const REFRESH_MS = 60_000

function guid(k: any, s: string) {
  const h = s.replace(/[{}-]/g, '')
  const b = Buffer.alloc(16)
  b.writeUInt32LE(parseInt(h.slice(0, 8), 16), 0)
  b.writeUInt16LE(parseInt(h.slice(8, 12), 16), 4)
  b.writeUInt16LE(parseInt(h.slice(12, 16), 16), 6)
  for (let i = 0; i < 8; i++) b[8 + i] = parseInt(h.slice(16 + i * 2, 18 + i * 2), 16)
  return b
}

/** The function at [index] of a COM object's vtable. */
function method(k: any, obj: unknown, index: number): unknown {
  const vtbl = k.decode(obj, 'void *')
  return k.decode(vtbl, 'void *', index + 1)[index]
}

function open(): typeof meter {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const k = (koffiRef ??= require('koffi'))
  protos ??= {
    Release: k.proto('uint32_t __stdcall GkRelease(void *self)'),
    GetDefault: k.proto('int32_t __stdcall GkGetDefaultAudioEndpoint(void *self, int dataFlow, int role, _Out_ void **device)'),
    Activate: k.proto('int32_t __stdcall GkActivate(void *self, const uint8_t *iid, uint32_t ctx, void *params, _Out_ void **out)'),
    GetPeak: k.proto('int32_t __stdcall GkGetPeakValue(void *self, _Out_ float *peak)'),
  }
  const { Release, GetDefault, Activate } = protos
  const ole32 = k.load('ole32.dll')
  const CoInitializeEx = ole32.func('int32_t __stdcall CoInitializeEx(void *pvReserved, uint32_t dwCoInit)')
  const CoCreateInstance = ole32.func('int32_t __stdcall CoCreateInstance(const uint8_t *rclsid, void *pUnkOuter, uint32_t dwClsContext, const uint8_t *riid, _Out_ void **ppv)')
  CoInitializeEx(null, 0) // already initialised is fine
  const out: unknown[] = [null]
  if (CoCreateInstance(guid(k, 'BCDE0395-E52F-467C-8E3D-C4579291692E'), null, CLSCTX_ALL, guid(k, 'A95664D2-9614-4F35-A746-DE8DB63617E6'), out) !== S_OK) return null
  const enumerator = out[0]
  const dev: unknown[] = [null]
  const hr = k.call(method(k, enumerator, 4), GetDefault, enumerator, E_RENDER, E_MULTIMEDIA, dev)
  k.call(method(k, enumerator, 2), Release, enumerator)
  if (hr !== S_OK || !dev[0]) return null
  const m: unknown[] = [null]
  const hr2 = k.call(method(k, dev[0], 3), Activate, dev[0], guid(k, 'C02216F6-8C67-4B5B-9D00-D008E73E0064'), CLSCTX_ALL, null, m)
  k.call(method(k, dev[0], 2), Release, dev[0])
  if (hr2 !== S_OK || !m[0]) return null
  return { obj: m[0], getPeak: method(k, m[0], 3), at: Date.now() }
}

/** True while the speakers play anything above silence. */
export function soundPlaying(now = Date.now()): boolean {
  if (broken || process.platform !== 'win32') return false
  try {
    if (meter && now - meter.at > REFRESH_MS) {
      koffiRef.call(method(koffiRef, meter.obj, 2), protos!.Release, meter.obj)
      meter = null
    }
    meter ??= open()
    if (!meter) return false
    const peak = [0]
    if (koffiRef.call(meter.getPeak, protos!.GetPeak, meter.obj, peak) !== S_OK) { meter = null; return false }
    return peak[0] > 0.0005
  } catch {
    broken = true
    return false
  }
}
