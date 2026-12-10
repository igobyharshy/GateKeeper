// Adult content on the phone (owner's list 2): a list group, not desktop chips. The main switch,
// then its two extras as rows that say what they do, each with its own icon so the text lines up.
// The extras stay in place, greyed, while the main switch is off, so nothing jumps. Locked, each
// switch that's on says why it doesn't move.
import { Switch, cx } from '../ui/kit'
import { Icon, type IconName } from '../ui/Icon'

export type AdultKey = 'on' | 'safeSearch' | 'redditNsfw'

export function AdultGroup({ on, safeSearch, redditNsfw, locked, onChange }: {
  on: boolean; safeSearch: boolean; redditNsfw: boolean; locked: boolean; onChange: (key: AdultKey, value: boolean) => void
}) {
  const row = (key: AdultKey, icon: IconName, title: string, sub: string, value: boolean, extra: boolean) => {
    const off = extra && !on
    const lockedOn = locked && on && value
    return (
      <div className={cx('lrow two', off && 'disabled')}>
        <button type="button" className="lrow-main" disabled={off || lockedOn} aria-hidden tabIndex={-1} onClick={() => onChange(key, !value)}>
          <span className="lrow-lead box"><Icon name={icon} /></span>
          <span className="lrow-text"><span className="lrow-title">{title}</span><span className="lrow-sub">{lockedOn ? 'Strict Mode keeps this on' : sub}</span></span>
        </button>
        <span className="lrow-trail">
          <Switch on={!off && value} label={title} disabled={off || lockedOn} onChange={(v) => onChange(key, v)} />
        </span>
      </div>
    )
  }
  return (
    <section className="col adult-group" aria-labelledby="adult-h">
      <div className="sec-head"><h2 id="adult-h">Adult content</h2></div>
      <div className="lgroup">
        {row('on', 'shield', 'Block adult sites', 'Porn and other adult sites, in every browser', on, false)}
        {row('safeSearch', 'search', 'Safe search', 'On Google, Bing, DuckDuckGo and more', safeSearch, true)}
        {row('redditNsfw', 'visibilityOff', 'Hide NSFW on Reddit', "Not in feeds or search, and won't open", redditNsfw, true)}
      </div>
    </section>
  )
}
