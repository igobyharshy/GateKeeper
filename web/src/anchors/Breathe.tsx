// A slow breathing guide, the same as the phone's block screen (block/anchors/AnchorPanel.kt):
// about six breaths a minute (in for 4 seconds, out for 6), driven by the time since Start so the
// words and the circle never drift. The circle is only motion: the words beside it carry the same
// cues for screen readers. With reduced motion the circle stays still and the seconds are written.
import { useEffect, useRef, useState } from 'react'
import { anchorTitle } from '../../../shared/anchors'
import { Btn } from '../ui/kit'
import { prefersReducedMotion } from './kinds'

const CYCLE_MS = 10_000
const IN_MS = 4_000
const PROMPTS = [
  'Let it rise and fall.',
  "You don't have to act on it.",
  'Notice where you feel it.',
  "It's allowed to be here.",
  'Nothing to fix. Just this breath.',
  'Stay with it a little longer.',
]

/** 0.6 → 1.0 over 4 seconds in, back over 6 seconds out, on a smooth curve. */
export function breathScale(ms: number): number {
  const t = ms % CYCLE_MS
  const ease = (x: number) => (1 - Math.cos(Math.PI * x)) / 2
  return t < IN_MS ? 0.6 + 0.4 * ease(t / IN_MS) : 1 - 0.4 * ease((t - IN_MS) / (CYCLE_MS - IN_MS))
}

export function stayedLine(seconds: number): string {
  if (seconds < 60) return `You stayed with it for ${seconds} seconds.`
  if (seconds < 120) return 'You stayed with it for 1 minute.'
  return `You stayed with it for ${Math.floor(seconds / 60)} minutes.`
}

type WakeLock = { release(): Promise<void> }

export function Breathe({ minutes, autoStart = false, reducedMotion = prefersReducedMotion(), onEnd, onRunning }: {
  minutes: number; autoStart?: boolean; reducedMotion?: boolean
  onRunning?: (on: boolean) => void
  /** Seconds breathed, when it stops (Stop, the end, or leaving the screen). */
  onEnd?: (seconds: number) => void
}) {
  const total = minutes * 60_000
  const [running, setRunning] = useState(autoStart)
  const [sec, setSec] = useState(0)
  const [last, setLast] = useState(-1)
  const fill = useRef<HTMLElement>(null)
  const end = useRef(onEnd)
  end.current = onEnd
  const run = useRef(onRunning)
  run.current = onRunning
  useEffect(() => { run.current?.(running) }, [running])

  useEffect(() => {
    if (!running) return
    const start = performance.now()
    let frame = 0
    let shown = -1
    let lock: WakeLock | null = null
    let done = false
    const finish = (ms: number) => {
      if (done) return
      done = true
      const n = Math.floor(ms / 1000)
      setLast(n)
      end.current?.(n)
    }
    // The screen stays on while you breathe (where the browser allows it).
    const nav = navigator as Navigator & { wakeLock?: { request(type: 'screen'): Promise<WakeLock> } }
    nav.wakeLock?.request('screen').then((l) => { if (done) void l.release(); else lock = l }).catch(() => {})
    const tick = (now: number) => {
      const ms = Math.min(now - start, total)
      if (fill.current) fill.current.style.transform = `scale(${reducedMotion ? 0.6 : breathScale(ms)})`
      const s = Math.floor(ms / 1000)
      if (s !== shown) { shown = s; setSec(s) }
      if (ms >= total) { finish(ms); setRunning(false); return }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      finish(Math.min(performance.now() - start, total))
      void lock?.release().catch(() => {})
      if (fill.current) fill.current.style.transform = ''
    }
  }, [running, total, reducedMotion])

  const t = (sec * 1000) % CYCLE_MS
  const inhale = t < IN_MS
  const phaseLeft = Math.ceil(((inhale ? IN_MS : CYCLE_MS) - t) / 1000)
  const left = Math.max(0, Math.ceil((total - sec * 1000) / 1000))
  const prompt = PROMPTS[Math.floor(sec / 30) % PROMPTS.length]
  return (
    <div className="br">
      <span className="br-dial" aria-hidden><i className="br-ring" /><i className="br-fill" ref={fill} /></span>
      <div className="br-words">
        {running ? (
          <p className="br-phase">
            <span aria-live="polite">{inhale ? 'Breathe in' : 'Breathe out'}</span>
            {reducedMotion && <span className="t-num c-muted" aria-hidden> · {phaseLeft}</span>}
          </p>
        ) : <p className="br-phase">{anchorTitle({ id: '', kind: 'breathe', on: true, minutes })}</p>}
        <p className="br-line">{running ? prompt : last >= 10 ? stayedLine(last) : 'In for 4, out for 6.'}</p>
        {/* Stop takes Start's place; the time left sits beside it. */}
        <div className="br-ctl">
          {running ? (
            <>
              <Btn kind="outlined" onClick={() => setRunning(false)}>Stop</Btn>
              <span className="br-left t-num">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')} left</span>
            </>
          ) : <Btn kind="tonal" onClick={() => { setSec(0); setRunning(true) }}>Start</Btn>}
        </div>
      </div>
    </div>
  )
}
