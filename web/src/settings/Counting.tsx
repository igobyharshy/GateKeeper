// Float timer → Counted today (17 Dec 2026): today's counts on this phone. This phone only, through the app's
// bridge (GatekeeperAndroid.getCounts / setCounting); counts never leave the phone.
import { useEffect, useState } from 'react'
import { AppMark } from '../ui/AppMark'
import { ListGroup, ListRow, TopBar, cx } from '../ui/kit'

export type CounterMode = 'limit' | 'always' | 'never'
export interface CountApp { pkg: string; label: string; reels: number; posts: number; word?: string; unavailable?: boolean }
export interface CountState { counter: CounterMode; diagnostics: boolean; apps: CountApp[] }

type Bridge = { getCounts?(): string; setCounting?(json: string): boolean }
const bridge = () => (window as unknown as { GatekeeperAndroid?: Bridge }).GatekeeperAndroid

const DEFAULTS: CountState = { counter: 'always', diagnostics: false, apps: [] }
/** The apps that are counted, in this order. */
const COUNTED: [string, string][] = [
  ['com.instagram.android', 'Instagram'], ['com.google.android.youtube', 'YouTube'], ['com.reddit.frontpage', 'Reddit'], ['com.twitter.android', 'X'],
  ['com.facebook.katana', 'Facebook'],
]

/** Today's counts and the counter's settings; re-read when the page comes back into view. */
export function useCounts(): { value: CountState; set: (p: Partial<Pick<CountState, 'counter' | 'diagnostics'>>) => void; native: boolean } {
  const read = (): CountState => {
    try { const raw = bridge()?.getCounts?.(); if (raw) return { ...DEFAULTS, ...JSON.parse(raw) } } catch { /* older app */ }
    return DEFAULTS
  }
  const [value, setValue] = useState<CountState>(read)
  useEffect(() => {
    const on = () => { if (document.visibilityState === 'visible' && bridge()?.getCounts) setValue(read()) }
    document.addEventListener('visibilitychange', on)
    window.addEventListener('focus', on)
    const t = window.setInterval(on, 5_000)
    return () => { document.removeEventListener('visibilitychange', on); window.removeEventListener('focus', on); window.clearInterval(t) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const set = (p: Partial<Pick<CountState, 'counter' | 'diagnostics'>>) => {
    setValue((v) => ({ ...v, ...p }))
    try { bridge()?.setCounting?.(JSON.stringify(p)) } catch { /* older app */ }
  }
  return { value, set, native: !!bridge()?.getCounts }
}

/** "23 Reels · 140 posts" for one app; "Nothing yet" when both are zero. */
export function countLine(a: CountApp | undefined, pkg: string): string {
  if (a?.unavailable) return 'Not counting in this version of the app'
  const reels = pkg === 'com.google.android.youtube' ? 'Shorts' : 'Reels'
  const parts = [
    a?.reels ? `${a.reels} ${reels}` : null,
    a?.posts ? `${a.posts} post${a.posts === 1 ? '' : 's'}` : null,
  ].filter(Boolean)
  return parts.length ? parts.join(' · ') : 'Nothing yet'
}

/** The Counted today row's second line: today's total. */
export function countsRowLine(v: CountState): string {
  const reels = v.apps.reduce((n, a) => n + (a.reels || 0), 0)
  const posts = v.apps.reduce((n, a) => n + (a.posts || 0), 0)
  if (!reels && !posts) return 'Nothing yet'
  return [reels ? `${reels} Reels` : null, posts ? `${posts} posts` : null].filter(Boolean).join(', ')
}

/** Today's Reels and posts, app by app. Which of them the float timer shows is set on its own page. */
export function CountingPage({ value: v, onBack, native }: { value: CountState; onBack: () => void; native: boolean }) {
  const byPkg = new Map(v.apps.map((a) => [a.pkg, a]))
  return (
    <>
      <TopBar title="Counted today" back={onBack} />
      <div className="set-page ft-page">
        {!native && <p className="t-bm c-muted">Works in the Gatekeeper app on Android.</p>}
        <ListGroup className="set-first">
          {COUNTED.map(([pkg, name]) => {
            const a = byPkg.get(pkg)
            return (
              <ListRow key={pkg} lead={<AppMark label={a?.label ?? name} app={pkg} size={32} />} title={a?.label ?? name}
                sub={<span className={cx(a?.unavailable && 'c-error')}>{countLine(a, pkg)}</span>} />
            )
          })}
        </ListGroup>

        <p className="t-bm c-muted ft-foot">Each Reel, Short or post counts once a day, after 1.5 seconds on screen. Counts stay on this phone.</p>
      </div>
    </>
  )
}
