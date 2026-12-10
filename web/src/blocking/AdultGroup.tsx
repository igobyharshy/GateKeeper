// Adult content on the phone (owner's list 2): a list group, not desktop chips. The main switch,
// then its two extras as rows that say what they do. The extras stay in place, greyed, while the
// main switch is off, so nothing jumps. Locked, one line says why the on switches don't move.
import { Switch, cx } from '../ui/kit'
import { Icon } from '../ui/Icon'

export type AdultKey = 'on' | 'safeSearch' | 'redditNsfw'

export function AdultGroup({ on, safeSearch, redditNsfw, locked, onChange }: {
  on: boolean; safeSearch: boolean; redditNsfw: boolean; locked: boolean; onChange: (key: AdultKey, value: boolean) => void
}) {
  const row = (key: AdultKey, title: string, sub: string, value: boolean, extra: boolean) => {
    const off = extra && !on
    const lockedOn = locked && on && value
    return (
      <div className={cx('lrow two', off && 'disabled')}>
        <button type="button" className="lrow-main" disabled={off || lockedOn} aria-hidden tabIndex={-1} onClick={() => onChange(key, !value)}>
          {extra ? <span className="lrow-lead adult-indent" /> : <span className="lrow-lead box"><Icon name="shield" /></span>}
          <span className="lrow-text"><span className="lrow-title">{title}</span><span className="lrow-sub">{sub}</span></span>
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
        {row('on', 'Block adult sites', locked && on ? 'Strict Mode keeps this on' : 'Porn and other adult sites, in every browser', on, false)}
        {row('safeSearch', 'Safe search', 'On Google, Bing, DuckDuckGo and more', safeSearch, true)}
        {row('redditNsfw', 'Hide NSFW on Reddit', "Not in feeds or search, and won't open", redditNsfw, true)}
      </div>
    </section>
  )
}
