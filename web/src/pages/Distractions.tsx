// Hide distractions: switch off parts of YouTube, Instagram and Reddit in every browser with the
// extension (Unhook and IGPlus, inside Gatekeeper). Saved in settings.distractions; changes save at once.
// Block adult content lives here too (settings.distractions.adult), with the same Strict Mode rules.
// Strict Mode: while locked, a switch can be turned on but not off (the database enforces it too).
import { useEffect, useRef } from 'react'
import { useNavigate, useParams, Navigate } from 'react-router-dom'
import { useStore } from '../store'
import { supabase } from '../supabase'
import { OtherLockNote, StrictBanner, useLock } from '../strict'
import { LOCK_WHY } from '../strictLock'
import { phoneSyncNow } from '../phone'
import { HIDE_SITES, optionsOf, siteById, siteOn, type Distractions, type HideOption, type HideSite, type SiteId } from '../../../shared/declutter'
import { Icon } from '../ui/Icon'
import { IBtn, Skeleton, Switch, TopBar, cx, lastHeight, rememberHeight, useBack, useNarrow } from '../ui/kit'
import { AppMark } from '../ui/AppMark'


/** Reads and saves settings.distractions; tells the extension in this browser to pick it up now. */
export function useDistractions() {
  const { settings, session, patchSettings, toast } = useStore()
  const { locked } = useLock()
  const d: Distractions = settings?.distractions ?? {}
  const latest = useRef(d)
  latest.current = d

  const save = async (site: SiteId | 'adult', patch: Record<string, boolean>) => {
    if (!session) return
    const before = latest.current
    const cur = before[site] ?? {}
    // Every switch is written out, so Strict Mode can tell when one is turned off. Adult content is
    // off until switched on; its parts start on.
    const base = site === 'adult' ? { on: before.adult?.on === true, safeSearch: true, redditNsfw: true } : { on: siteOn(before, site) }
    const next: Distractions = { ...before, [site]: { ...base, ...cur, ...patch } }
    latest.current = next
    patchSettings({ distractions: next })
    const r = await supabase.from('settings').update({ distractions: next }).eq('user_id', session.user.id)
    if (r.error) {
      latest.current = before
      patchSettings({ distractions: before })
      toast(/strict/i.test(r.error.message) ? 'Strict Mode is on, so that stays on until you unlock.' : `Couldn't save: ${r.error.message}`)
      return
    }
    window.postMessage({ type: 'gatekeeper:block-sets-changed' }, location.origin)
    phoneSyncNow()
  }
  return { d, save, locked }
}

/** Switches that hide something (not \u201cOpen Subscriptions instead\u201d, which only redirects). */
const hiddenCount = (d: Distractions, site: HideSite) => optionsOf(site).filter((o) => !o.needs && d[site.id]?.[o.key]).length
const total = (site: HideSite) => optionsOf(site).filter((o) => !o.needs).length

/** Block adult content: one switch, its two extras as chips under it. */
export function AdultCard() {
  const { d, save, locked } = useDistractions()
  const a = d.adult ?? {}
  const on = a.on === true
  const part = (key: 'safeSearch' | 'redditNsfw', label: string, tip: string) => {
    const value = a[key] !== false
    const lockedOn = locked && on && value
    return (
      <button type="button" className={cx('opt-chip state', on && value && 'on')} disabled={!on || lockedOn} data-tip={tip}
        aria-pressed={on && value} onClick={() => save('adult', { [key]: !value })}>
        <Icon name={on && value ? (lockedOn ? 'lock' : 'check') : 'add'} size={16} />{label}
      </button>
    )
  }
  return (
    <section className="col gap-8">
      <h2 className="sec-label">Adult content</h2>
      <div className="card adult-card">
        <div className="row gap-12">
          <span className={cx('lead-icon', on && 'on')}><Icon name="shield" /></span>
          <span className="t-bl grow">Block adult sites and pages</span>
          {locked && on && <Icon name="lock" size={18} className="c-faint" />}
          <Switch on={on} label="Block adult content" disabled={locked && on} why={LOCK_WHY} onChange={(v) => save('adult', { on: v })} />
        </div>
        {on && (
          <div className="row gap-8 wrap opt-row">
            {part('safeSearch', 'SafeSearch everywhere', 'Google, Bing, DuckDuckGo, Brave and others')}
            {part('redditNsfw', 'No NSFW on Reddit', 'Hidden in feeds and search, and won’t open')}
          </div>
        )}
      </div>
    </section>
  )
}

const SITE_DOMAIN: Record<SiteId, string> = { youtube: 'youtube.com', instagram: 'instagram.com', reddit: 'reddit.com', twitter: 'x.com' }

/** On Blocking, under the profiles. */
export function DistractionCards() {
  const { d, save, locked } = useDistractions()
  const nav = useNavigate()
  const phoneUi = useNarrow()
  return (
    <section className="col gap-8">
      <h2 className="sec-label">Hide distractions</h2>
      <div className="hide-tiles">
        {HIDE_SITES.map((s) => {
          const on = siteOn(d, s.id)
          const n = hiddenCount(d, s)
          return (
            <div key={s.id} className={cx('hide-tile click state', (!on || !n) && 'paused')} role="link" tabIndex={0}
              onClick={() => nav(`/blocking/hide/${s.id}`)} onKeyDown={(e) => e.key === 'Enter' && nav(`/blocking/hide/${s.id}`)}>
              <AppMark label={s.name} domain={SITE_DOMAIN[s.id]} size={36} />
              <span className="col grow" style={{ minWidth: 0 }}>
                <span className="t-bl">{s.name}</span>
                <span className="t-bs c-muted ellipsis">{!n ? (phoneUi ? 'Choose what to hide' : 'Nothing hidden') : on ? `${n} hidden` : 'Off'}</span>
              </span>
              {/* Phones: with nothing chosen yet there is nothing to switch, so the tile just opens. */}
              {phoneUi && !n ? <Icon name="chevRight" className="c-faint" /> : <span onClick={(e) => e.stopPropagation()}>
                <Switch on={on && n > 0} label={`Hide distractions on ${s.name}`} disabled={(locked && on && n > 0) || n === 0} why={locked && on && n > 0 ? LOCK_WHY : undefined}
                  onChange={(v) => save(s.id, { on: v })} />
              </span>}
            </div>
          )
        })}
      </div>
    </section>
  )
}

/** What the phone app does too (Build 26): close it, or switch to another tab. Android can't hide
 *  part of another app's screen, so the rest is only in browsers with the extension. */
const ON_PHONE: Record<string, string[]> = {
  youtube: ['feed', 'shorts', 'comments'],
  instagram: ['reels', 'explore', 'storiesAll', 'homeToInbox'],
  twitter: ['following'],
}

/** /blocking/hide/:site — every switch for one site, grouped. */
export function HideSiteEditor() {
  const { site: id = '' } = useParams()
  const site = siteById(id)
  const { d, save, locked } = useDistractions()
  const { devices, loaded } = useStore()
  const phone = devices.some((x) => x.kind === 'android')
  const nav = useNavigate()
  const phoneUi = useNarrow()
  const toBlocking = useBack('/blocking')
  const groups = useRef<HTMLDivElement>(null)
  useEffect(() => { if (loaded && site && groups.current) rememberHeight(`hide-${site.id}`, groups.current.offsetHeight) }, [loaded, site, d])
  if (!site) return <Navigate to="/blocking" replace />
  const s = d[site.id] ?? {}
  const on = siteOn(d, site.id)
  const n = hiddenCount(d, site)
  const status = !n ? 'Nothing hidden yet' : on ? `${n} of ${total(site)} hidden` : 'Off'
  const master = <Switch on={on} label={`Hide distractions on ${site.name}`} disabled={locked && on} why={LOCK_WHY} onChange={(v) => save(site.id, { on: v })} />
  const optOf = (k?: string) => (k ? optionsOf(site).find((p) => p.key === k) : undefined)
  const the = (o: HideOption) => o.label.replace(/^(Hide|Block) (the )?/, 'the ')

  const row = (o: HideOption) => {
    const value = !!s[o.key]
    const parent = optOf(o.parent)
    const needs = optOf(o.needs)
    const covered = !!parent && !!s[parent.key]
    const waiting = !!needs && !s[needs.key]
    const lockedOn = locked && value
    // Explanations live in a tooltip; only a state worth knowing gets a line.
    const line = covered ? `Hidden with ${the(parent!)}` : waiting ? `Needs \u201c${needs!.label}\u201d` : ''
    return (
      <div key={o.key} className={cx('r', (o.parent || o.needs) && 'sub', (covered || waiting) && 'covered')}>
        {(o.parent || o.needs) && <Icon name="subdir" size={18} className="c-faint" />}
        <span className="text">
          <span className="t-bl" data-tip={o.sub || undefined}>{o.label}{phone && ON_PHONE[site.id]?.includes(o.key) && <span className="on-phone" data-tip="Also on your phone"><Icon name="phone" size={16} className="c-faint" /></span>}</span>
          {line && <span className="t-bs c-muted">{line}</span>}
        </span>
        <span className="end">
          {lockedOn && <Icon name="lock" size={18} className="c-faint" />}
          <Switch on={value} label={o.label} disabled={lockedOn || (waiting && !value)} why={lockedOn ? LOCK_WHY : undefined}
            onChange={(v) => save(site.id, v && !on ? { [o.key]: v, on: true } : { [o.key]: v })} />
        </span>
      </div>
    )
  }

  // Phones: the groups' own height until the first load says what is on, so no switch shows (or takes) a wrong state.
  if (phoneUi && !loaded) return (
    <>
      <TopBar back={toBlocking} title={`Hide on ${site.name}`} />
      <span className="t-bm c-muted">{'\u00A0'}</span>
      <Skeleton variant="box" height={lastHeight(`hide-${site.id}`) ? `${lastHeight(`hide-${site.id}`)}px` : `calc(${optionsOf(site).length} * var(--skel-hide-option) + ${site.groups.length} * var(--skel-hide-group))`} />
    </>
  )

  return (
    <>
      {phoneUi ? (
        <>
          <TopBar back={toBlocking} title={`Hide on ${site.name}`}
            actions={<>{locked && on && n > 0 && <Icon name="lock" size={18} className="c-faint" />}{master}</>} />
          <span className="t-bm c-muted">{status}</span>
        </>
      ) : (
      <div className="page-head v2 editor-head">
        <IBtn icon="back" label="Back" onClick={() => nav('/blocking')} />
        <AppMark label={site.name} domain={SITE_DOMAIN[site.id]} size={36} />
        <div className="title">
          <h1 className="t-hl">{site.name}</h1>
          <span className="t-bm c-muted">{status}</span>
        </div>
        <div className="actions">
          {locked && on && n > 0 && <Icon name="lock" size={18} className="c-faint" />}
          {master}
        </div>
      </div>
      )}
      <StrictBanner />
      <OtherLockNote />

      <div ref={groups} className={cx('hide-groups', !on && 'off')}>
        {site.groups.map((g) => (
          <div key={g.title} className="card hide-group">
            <h2 className="t-ts">{g.title}</h2>
            <div className="rows flat">{g.options.map(row)}</div>
          </div>
        ))}
      </div>
    </>
  )
}
