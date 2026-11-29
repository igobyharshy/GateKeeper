/**
 * Turns "what's in front right now" samples into usage events, ActivityWatch style: consecutive
 * samples of the same app and title merge into one event; away-from-keyboard time, sleep and the
 * lock screen end it. Pure logic so it can be tested anywhere.
 */
import { randomUUID } from 'node:crypto'

export interface Sample {
  /** exe name in lower case, e.g. "code.exe" */
  app: string
  /** Friendly name, e.g. "Visual Studio Code" */
  appName: string
  title: string
}

export interface Ev extends Sample {
  id: string
  start: number
  end: number
}

export interface TrackerOptions {
  pollMs: number
  /** Idle this long counts as away; the idle stretch is taken back off the event. */
  afkMs: number
}

export class Tracker {
  cur: Ev | null = null
  private lastPoll = 0

  constructor(private opts: TrackerOptions) {}

  /**
   * Feed one sample. `sample` is null when nothing trackable is in front or the screen is locked.
   * Returns events that finished (to queue). The current event is in `cur`.
   */
  beat(sample: Sample | null, now: number, idleMs: number): Ev[] {
    const done: Ev[] = []
    const gap = this.lastPoll ? now - this.lastPoll : 0
    this.lastPoll = now
    const slept = gap > this.opts.pollMs * 5
    const away = idleMs >= this.opts.afkMs

    if (this.cur) {
      if (slept) {
        done.push(this.cur) // ends where we last saw it
        this.cur = null
      } else if (away) {
        // Take the idle stretch back off.
        this.cur.end = Math.max(this.cur.start, Math.min(now, now - idleMs))
        done.push(this.cur)
        this.cur = null
      } else if (sample && same(this.cur, sample)) {
        this.cur.end = now
        return done
      } else {
        this.cur.end = now // switched: it lasted until now
        done.push(this.cur)
        this.cur = null
      }
    }
    if (sample && !away) this.cur = { ...sample, title: sample.title.slice(0, 300), id: randomUUID(), start: now, end: now }
    return done.filter((e) => e.end - e.start >= 1000)
  }

  /** Ends the current event (lock, suspend, quit). */
  flush(now: number): Ev[] {
    const c = this.cur
    this.cur = null
    if (!c) return []
    if (now - this.lastPoll < this.opts.pollMs * 5) c.end = Math.max(c.end, now)
    return c.end - c.start >= 1000 ? [c] : []
  }
}

function same(e: Ev, s: Sample): boolean {
  return e.app === s.app && e.title === s.title.slice(0, 300)
}

/** Lower-case exe file name from a full path. */
export function exeName(path: string): string {
  return (path.split(/[\\/]/).pop() ?? path).toLowerCase()
}

/**
 * Pulls FileDescription out of a raw version resource (as GetFileVersionInfoW returns it).
 * Parsing it here avoids pointer juggling with VerQueryValueW.
 */
export function fileDescription(block: Buffer): string | null {
  const key = Buffer.from('FileDescription\0', 'utf16le')
  const at = block.indexOf(key)
  if (at < 6) return null
  const words = block.readUInt16LE(at - 4) // wValueLength, in characters
  let v = at + key.length
  v = (v + 3) & ~3 // values are 32-bit aligned
  if (words <= 1 || v >= block.length) return null
  const s = block
    .toString('utf16le', v, Math.min(block.length, v + (words - 1) * 2))
    .replace(/\0.*$/s, '')
    .trim()
  return s || null
}
