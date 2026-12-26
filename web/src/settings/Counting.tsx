// Settings → This phone → Reels and posts (17 Dec 2026): today's counts on this phone, where the
// floating counter shows, and a check of what Gatekeeper sees. This phone only, through the app's
// bridge (GatekeeperAndroid.getCounts / setCounting); counts never leave the phone.
import { useEffect, useState } from 'react'
import { Icon } from '../ui/Icon'
import { AppMark } from '../ui/AppMark'
import { ListGroup, ListRow, SectionHeader, Switch, TopBar, cx } from '../ui/kit'
import { haptic } from '../ui/haptic'

export type CounterMode = 'limit' | 'always' | 'never'
export interface CountApp { pkg: string; label: string; reels: number; posts: number; word?: string; unavailable?: boolean }
export interface CountState { counter: CounterMode; diagnostics: boolean; apps: CountApp[] }

type Bridge = { getCounts?(): string; setCounting?(json: string): boolean }
const bridge = () => (window as unknown as { GatekeeperAndroid?: Bridge }).GatekeeperAndroid

const DEFAULTS: CountState = { counter: 'limit', diagnostics: false, apps: [] }
/** The apps that are counted, in this order. */
const COUNTED: [string, string][] = [
  ['com.instagram.android', 'Instagram'], ['com.google.android.youtube', 'YouTube'], ['com.reddit.frontpage', 'Reddit'], ['com.twitter.android', 'X'],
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

/** The This phone row's second line: today's total. */
export function countsRowLine(v: CountState): string {
  const reels = v.apps.reduce((n, a) => n + (a.reels || 0), 0)
  const posts = v.apps.reduce((n, a) => n + (a.posts || 0), 0)
  if (!reels && !posts) return 'Counted today: none yet'
  return `Today: ${[reels ? `${reels} Reels` : null, posts ? `${posts} posts` : null].filter(Boolean).join(', ')}`
}

const MODES: { value: CounterMode; label: string; sub: string }[] = [
  { value: 'limit', label: 'Reels', sub: 'In any app’s Reels, and posts where a profile limits them' },
  { value: 'always', label: 'Reels and posts', sub: 'Posts too, in Instagram, YouTube, Reddit and X' },
  { value: 'never', label: 'Never', sub: 'No second pill. Limits still count and block' },
]

export function CountingPage({ value: v, onChange, onBack, native }: {
  value: CountState; onChange: (p: Partial<Pick<CountState, 'counter' | 'diagnostics'>>) => void; onBack: () => void; native: boolean
}) {
  const set = (p: Partial<Pick<CountState, 'counter' | 'diagnostics'>>) => { haptic('tick'); onChange(p) }
  const byPkg = new Map(v.apps.map((a) => [a.pkg, a]))
  return (
    <>
      <TopBar title="Reels and posts" back={onBack} />
      <div className="set-page ft-page">
        {!native && <p className="t-bm c-muted">Works in the Gatekeeper app on Android.</p>}
        <SectionHeader title="Today on this phone" />
        <ListGroup>
          {COUNTED.map(([pkg, name]) => {
            const a = byPkg.get(pkg)
            return (
              <ListRow key={pkg} lead={<AppMark label={a?.label ?? name} app={pkg} size={32} />} title={a?.label ?? name}
                sub={<span className={cx(a?.unavailable && 'c-error')}>{countLine(a, pkg)}</span>} />
            )
          })}
        </ListGroup>

        <SectionHeader title="Floating counter" />
        <div className="lgroup" role="radiogroup" aria-label="Floating counter">
          {MODES.map((m) => (
            <button key={m.value} type="button" role="radio" aria-checked={v.counter === m.value} className="ft-radio state" onClick={() => set({ counter: m.value })}>
              <span className="ft-radio-t"><span className="t-bl">{m.label}</span><span className="t-bm c-muted">{m.sub}</span></span>
              <Icon name={v.counter === m.value ? 'radioOn' : 'radioOff'} className={cx(v.counter === m.value && 'c-primary')} />
            </button>
          ))}
        </div>

        <ListGroup className="ft-apps">
          <ListRow lead={<Icon name="visibility" />} box title="Check the counting" sub="Adds what it sees: “home · 12 posts”"
            onClick={() => set({ diagnostics: !v.diagnostics })}
            trail={<Switch on={v.diagnostics} label="Check the counting" onChange={(diagnostics) => set({ diagnostics })} />} />
        </ListGroup>
        <p className="t-bm c-muted ft-foot">Each Reel, Short or post counts once a day, when it reaches the screen. Counts stay on this phone. Set a limit in a profile, under When.</p>
      </div>
    </>
  )
}
