// Hide distractions: switch off parts of YouTube and Instagram in every browser with the extension
// (Unhook and IGPlus, inside Gatekeeper). Saved in settings.distractions; changes save at once.
// Strict Mode: while locked, a switch can be turned on but not off (the database enforces it too).
import { useRef } from 'react'
import { useNavigate, useParams, Navigate } from 'react-router-dom'
import { useStore } from '../store'
import { supabase } from '../supabase'
import { StrictBanner, useStrict } from '../strict'
import { HIDE_SITES, hiddenSummary, optionsOf, siteById, siteOn, type Distractions, type HideOption, type HideSite, type SiteId } from '../../../shared/declutter'
import { Icon, type IconName } from '../ui/Icon'
import { IBtn, Switch, cx } from '../ui/kit'

const SITE_ICON: Record<SiteId, IconName> = { youtube: 'video', instagram: 'camera', reddit: 'forum' }

/** Reads and saves settings.distractions; tells the extension in this browser to pick it up now. */
function useDistractions() {
  const { settings, session, patchSettings, toast } = useStore()
  const { locked } = useStrict()
  const d: Distractions = settings?.distractions ?? {}
  const latest = useRef(d)
  latest.current = d

  const save = async (site: SiteId, patch: Record<string, boolean>) => {
    if (!session) return
    const before = latest.current
    const cur = before[site] ?? {}
    // The main switch is always written out, so Strict Mode can tell when it's turned off.
    const next: Distractions = { ...before, [site]: { on: siteOn(before, site), ...cur, ...patch } }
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
  }
  return { d, save, locked }
}

/** Switches that hide something (not \u201cOpen Subscriptions instead\u201d, which only redirects). */
const hiddenCount = (d: Distractions, site: HideSite) => optionsOf(site).filter((o) => !o.needs && d[site.id]?.[o.key]).length
const total = (site: HideSite) => optionsOf(site).filter((o) => !o.needs).length

/** On Blocking › Computer, under the browser profiles. */
export function DistractionCards() {
  const { d, save, locked } = useDistractions()
  const nav = useNavigate()
  return (
    <section className="col gap-12">
      <div className="section-head">
        <Icon name="tune" />
        <div className="col grow">
          <h2 className="t-tm">Hide distractions</h2>
          <span className="t-bs c-muted">Switch off parts of a site instead of blocking all of it. In every browser with Gatekeeper.</span>
        </div>
      </div>
      <div className="profile-grid">
        {HIDE_SITES.map((s) => {
          const on = siteOn(d, s.id)
          const n = hiddenCount(d, s)
          return (
            <div key={s.id} className={cx('profile-card click state', (!on || !n) && 'paused')} onClick={() => nav(`/blocking/hide/${s.id}`)}>
              <div className="row gap-12">
                <span className={cx('lead-icon', on && n > 0 && 'on')}><Icon name={SITE_ICON[s.id]} /></span>
                <div className="col grow" style={{ minWidth: 0 }}>
                  <span className="t-tm ellipsis">{s.name}</span>
                  <span className="t-bs c-muted ellipsis">{n ? hiddenSummary(d, s.id) : s.line}</span>
                </div>
                <Switch on={on && n > 0} label={`Hide distractions on ${s.name}`} disabled={(locked && on && n > 0) || n === 0}
                  onChange={(v) => save(s.id, { on: v })} />
              </div>
              <div className="row gap-8 wrap">
                <span className="status-chip"><Icon name={n ? 'check' : 'tune'} size={14} />{!n ? 'Nothing hidden yet' : on ? `${n} of ${total(s)} hidden` : 'Off'}</span>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}

/** /blocking/hide/:site — every switch for one site, grouped. */
export function HideSiteEditor() {
  const { site: id = '' } = useParams()
  const site = siteById(id)
  const { d, save, locked } = useDistractions()
  const nav = useNavigate()
  if (!site) return <Navigate to="/blocking" replace />
  const s = d[site.id] ?? {}
  const on = siteOn(d, site.id)
  const n = hiddenCount(d, site)
  const optOf = (k?: string) => (k ? optionsOf(site).find((p) => p.key === k) : undefined)
  const the = (o: HideOption) => o.label.replace(/^(Hide|Block) (the )?/, 'the ')

  const row = (o: HideOption) => {
    const value = !!s[o.key]
    const parent = optOf(o.parent)
    const needs = optOf(o.needs)
    const covered = !!parent && !!s[parent.key]
    const waiting = !!needs && !s[needs.key]
    const lockedOn = locked && value
    const line = covered ? `Already hidden with ${the(parent!)}` : waiting ? `Works once \u201c${needs!.label}\u201d is on` : o.sub
    return (
      <div key={o.key} className={cx('r', (o.parent || o.needs) && 'sub', (covered || waiting) && 'covered')}>
        {(o.parent || o.needs) && <Icon name="subdir" size={18} className="c-faint" />}
        <span className="text">
          <span className="t-bl">{o.label}</span>
          {line && <span className="t-bs c-muted">{line}</span>}
        </span>
        <span className="end">
          {lockedOn && <Icon name="lock" size={18} className="c-faint" />}
          <Switch on={value} label={o.label} disabled={lockedOn || (waiting && !value)}
            onChange={(v) => save(site.id, v && !on ? { [o.key]: v, on: true } : { [o.key]: v })} />
        </span>
      </div>
    )
  }

  return (
    <>
      <div className="page-head editor-head" style={{ alignItems: 'center' }}>
        <IBtn icon="back" label="Back" onClick={() => nav('/blocking')} />
        <div className="title">
          <h1 className="t-hl">{site.name}</h1>
          <span className="t-bs c-muted">What to hide on {site.domain} in every browser with Gatekeeper. Changes apply within seconds.</span>
        </div>
      </div>
      <StrictBanner what={`What's hidden on ${site.name}`} />

      <div className="card pad">
        <div className="row gap-12">
          <span className={cx('lead-icon', on && n > 0 && 'on')}><Icon name={SITE_ICON[site.id]} /></span>
          <div className="col grow">
            <span className="t-tm">Hide distractions on {site.name}</span>
            <span className="t-bs c-muted">{!n ? 'Turn on what you want gone below.' : on ? `${n} of ${total(site)} hidden` : `Off for now: ${n} switches kept for when you turn it back on`}</span>
          </div>
          {locked && on && n > 0 && <Icon name="lock" size={18} className="c-faint" />}
          <Switch on={on} label={`Hide distractions on ${site.name}`} disabled={locked && on} onChange={(v) => save(site.id, { on: v })} />
        </div>
      </div>

      <div className={cx('hide-groups', !on && 'off')}>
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
