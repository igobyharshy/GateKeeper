// Hide distractions: switch off parts of YouTube, Instagram and Reddit in every browser with the
// extension (Unhook and IGPlus, inside Gatekeeper). Saved in settings.distractions; changes save at once.
// Block adult content lives here too (settings.distractions.adult), with the same Strict Mode rules.
// Strict Mode: while locked, a switch can be turned on but not off (the database enforces it too).
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate, useParams, Navigate, useLocation } from 'react-router-dom'
import { useStore } from '../store'
import { supabase } from '../supabase'
import { OtherLockNote, StrictBanner, useLock } from '../strict'
import { LOCK_WHY } from '../strictLock'
import { phoneSyncNow } from '../phone'
import { HIDE_SITES, ON_PHONE, PHONE_LABEL, browserOnly, optionsOf, siteById, siteOn, type Distractions, type HideOption, type HideSite, type SiteId } from '../../../shared/declutter'
import { Icon, type IconName } from '../ui/Icon'
import { Dialog, Pane, Skeleton, Switch, TopBar, cx, lastHeight, rememberHeight, useBack, useNarrow } from '../ui/kit'
import { AppMark } from '../ui/AppMark'
import { TickRow } from '../blocking/DeskForm'
import { PauseScreen } from '../blocking/PauseScreen'
import { usePauseSetting } from '../blocking/prefs'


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
      toast(/strict/i.test(r.error.message) ? 'Strict Mode is on, so that stays on until you unlock.' : 'Couldn’t save. Check your connection and try again.')
      return
    }
    window.postMessage({ type: 'gatekeeper:block-sets-changed' }, location.origin)
    phoneSyncNow()
  }
  return { d, save, locked }
}

/** Something is hidden on [site] right now, so changing it loosens what protects you. */
const anyHidden = (d: Distractions, site: HideSite) => siteOn(d, site.id) && optionsOf(site).some((o) => !!d[site.id]?.[o.key])

/** The line on the pause before Hide distractions opens, the profile editor's own. */
const HIDE_PAUSE = 'A short pause before you change this. Take a breath.'

/** Switches that hide something (not \u201cOpen Subscriptions instead\u201d, which only redirects). */
const hiddenCount = (d: Distractions, site: HideSite) => optionsOf(site).filter((o) => !o.needs && d[site.id]?.[o.key]).length
const total = (site: HideSite) => optionsOf(site).filter((o) => !o.needs).length

/** Block adult content on a computer: the phone's three rows and words (AdultGroup), in the PC's list rows.
 *  The extras show while the main switch is on. Turning it off waits for the pause ([pauseFor]). */
export function AdultCard({ pauseFor }: { pauseFor: (title: string, line: string, run: () => void) => void }) {
  const { d, save, locked } = useDistractions()
  const a = d.adult ?? {}
  const on = a.on === true
  const row = (key: 'on' | 'safeSearch' | 'redditNsfw', icon: IconName, title: string, sub: string, value: boolean) => {
    const lockedOn = locked && on && value
    const change = (v: boolean) => {
      const run = () => void save('adult', { [key]: v })
      if (key === 'on' && !v) pauseFor('Block adult sites', 'A short pause before turning this off.', run)
      else run()
    }
    return (
      <div key={key} className="r adult-row">
        <span className={cx('lead-icon', value && on && 'on')}><Icon name={icon} /></span>
        <span className="text"><span className="t-bl">{title}</span><span className="t-bs c-muted">{lockedOn ? 'Strict Mode keeps this on' : sub}</span></span>
        <span className="end">
          {lockedOn && <Icon name="lock" size={18} className="c-faint" />}
          <Switch on={value} label={title} disabled={lockedOn} why={LOCK_WHY} onChange={change} />
        </span>
      </div>
    )
  }
  return (
    <section className="col gap-8" aria-labelledby="adult-h">
      <h2 className="sec-label" id="adult-h">Adult content</h2>
      <div className="rows">
        {row('on', 'shield', 'Block adult sites', 'Porn and other adult sites', on)}
        {on && row('safeSearch', 'search', 'Safe search', 'Google, Bing, DuckDuckGo', a.safeSearch !== false)}
        {on && row('redditNsfw', 'visibilityOff', 'Hide NSFW on Reddit', 'Not in feeds or search', a.redditNsfw !== false)}
      </div>
    </section>
  )
}

/** The name shown for a site: X is called X now (the extension keeps its own word). */
export const siteName = (s: HideSite) => (s.id === 'twitter' ? 'X' : s.name)

const SITE_DOMAIN: Record<SiteId, string> = { youtube: 'youtube.com', instagram: 'instagram.com', reddit: 'reddit.com', twitter: 'x.com' }

/** On Blocking, under the profiles. */
export function DistractionCards({ pauseFor }: { pauseFor: (title: string, line: string, run: () => void) => void }) {
  const { d, save, locked } = useDistractions()
  const nav = useNavigate()
  const phoneUi = useNarrow()
  const { pathname } = useLocation()
  return (
    <section className="col gap-8">
      <h2 className="sec-label">Hide distractions</h2>
      <div className="hide-tiles">
        {HIDE_SITES.map((s) => {
          const on = siteOn(d, s.id)
          const n = hiddenCount(d, s)
          return (
            <div key={s.id} className={cx('hide-tile click state', (!on || !n) && 'paused', pathname === `/blocking/hide/${s.id}` && 'on')} role="link" tabIndex={0} aria-current={pathname === `/blocking/hide/${s.id}` ? 'true' : undefined}
              onClick={() => nav(`/blocking/hide/${s.id}`)} onKeyDown={(e) => e.key === 'Enter' && nav(`/blocking/hide/${s.id}`)}>
              <AppMark label={siteName(s)} domain={SITE_DOMAIN[s.id]} size={phoneUi ? 36 : 24} />
              <span className="col grow" style={{ minWidth: 0 }}>
                <span className="t-bl">{siteName(s)}</span>
                <span className="t-bs c-muted ellipsis">{!n ? 'Choose what to hide' : on ? `${n} hidden` : 'Off'}</span>
              </span>
              {/* Phones: with nothing chosen yet there is nothing to switch, so the tile just opens. */}
              {phoneUi && !n ? <Icon name="chevRight" className="c-faint" /> : <span onClick={(e) => e.stopPropagation()}>
                <Switch on={on && n > 0} label={`Hide distractions on ${siteName(s)}`} disabled={(locked && on && n > 0) || n === 0} why={locked && on && n > 0 ? LOCK_WHY : undefined}
                  onChange={(v) => (v ? void save(s.id, { on: true }) : pauseFor(`Hide on ${siteName(s)}`, 'A short pause before turning this off.', () => void save(s.id, { on: false })))} />
              </span>}
            </div>
          )
        })}
      </div>
    </section>
  )
}

/** A phone switch that also stands for browser switches: "Open Subscriptions instead of Home" in the YouTube app
 *  is the hidden feed there, and in browsers the feed plus the Subscriptions redirect. */
const PHONE_ALSO: Partial<Record<SiteId, Record<string, string[]>>> = { youtube: { feed: ['homeToSubs'] } }

/** Phones (F-011): one card per app, folded so every app fits on one screen. Its header opens what works in the
 *  app, with the phone's own words; "More in browsers" opens a sheet with the rest of the site's switches
 *  (browsers with the extension). An app with nothing for the phone opens that sheet from its header. Every row
 *  is its own switch, and saves at once. */
export function HideCardsPhone({ pauseFor }: { pauseFor: (title: string, line: string, run: () => void) => void }) {
  const { d, save, locked } = useDistractions()
  const { loaded } = useStore()
  const [open, setOpen] = useState<Set<SiteId>>(new Set())
  const [sheet, setSheet] = useState<SiteId | null>(null)
  // The pause: opening an app that hides something waits 10 seconds first, once per visit to Blocking.
  // Nothing hidden yet means nothing to loosen, so it opens at once (pauseFor also skips it while locked or off).
  const passed = useRef(new Set<SiteId>())
  const afterPause = (site: HideSite, run: () => void) => {
    if (passed.current.has(site.id) || !anyHidden(d, site)) return run()
    pauseFor(`Hide on ${siteName(site)}`, HIDE_PAUSE, () => { passed.current.add(site.id); run() })
  }
  const toggle = (site: HideSite) => {
    if (open.has(site.id)) return setOpen((cur) => { const next = new Set(cur); next.delete(site.id); return next })
    afterPause(site, () => setOpen((cur) => new Set(cur).add(site.id)))
  }
  // There is no main switch on phones: turning one on while the site is off turns on just that one.
  const flip = (site: HideSite, key: string, v: boolean) => {
    const also = Object.fromEntries((PHONE_ALSO[site.id]?.[key] ?? []).map((k) => [k, v]))
    if (!v || siteOn(d, site.id)) return void save(site.id, { [key]: v, ...also })
    const others = locked ? {} : Object.fromEntries(optionsOf(site).filter((o) => o.key !== key && d[site.id]?.[o.key]).map((o) => [o.key, false]))
    void save(site.id, { ...others, [key]: true, ...also, on: true })
  }
  const folded = (site: HideSite) => {
    const skip = new Set(Object.values(PHONE_ALSO[site.id] ?? {}).flat())
    return browserOnly(site).filter((o) => !skip.has(o.key))
  }
  const value = (site: HideSite, key: string) => siteOn(d, site.id) && !!d[site.id]?.[key]
  const row = (site: HideSite, key: string, label: string, disabled = false, line = '') => {
    const v = value(site, key)
    const lockedOn = locked && v
    const off = lockedOn || disabled || !loaded
    return (
      <div key={key} className={cx('hd-row', !off && 'click state')} onClick={() => !off && flip(site, key, !v)}>
        <span className="hd-text"><span className="t-bl">{label}</span>{line && <span className="t-bs c-muted">{line}</span>}</span>
        {lockedOn && <Icon name="lock" size={18} className="c-faint" />}
        {/* Until the first load says what is on, no switch shows (or takes) a wrong state. */}
        <span className={cx('hd-sw', !loaded && 'wait')}><Switch on={v} label={label} disabled={lockedOn || disabled} why={lockedOn ? LOCK_WHY : undefined} onChange={(x) => flip(site, key, x)} /></span>
      </div>
    )
  }
  const browserRow = (site: HideSite, o: HideOption) => {
    const opt = (k?: string) => (k ? optionsOf(site).find((p) => p.key === k) : undefined)
    const parent = opt(o.parent), needs = opt(o.needs)
    const covered = !!parent && value(site, parent.key)
    const waiting = !!needs && !value(site, needs.key)
    const line = covered ? `Hidden with ${parent!.label.replace(/^(Hide|Block) (the )?/, 'the ')}` : waiting ? `Needs \u201c${needs!.label}\u201d` : ''
    return row(site, o.key, o.label, waiting && !value(site, o.key), line)
  }
  const nameOf = siteName
  const sheetSite = sheet ? siteById(sheet) : undefined
  return (
    <section className="col gap-8">
      <h2 className="sec-label">Hide distractions</h2>
      {HIDE_SITES.map((s) => {
        const phone = ON_PHONE[s.id] ?? []
        const name = nameOf(s)
        const n = phone.filter((k) => value(s, k)).length
        const b = folded(s).filter((o) => value(s, o.key)).length
        const sub = !loaded ? '\u00A0' : !phone.length ? (b ? `${b} hidden in browsers` : 'Works in browsers only') : n ? `${n} hidden on this phone` : 'Nothing hidden on this phone'
        const isOpen = open.has(s.id)
        const browsersOnly = !phone.length
        return (
          <div key={s.id} className={cx('hd-card', isOpen && 'open')}>
            <button type="button" className="hd-head state" aria-expanded={browsersOnly ? undefined : isOpen}
              aria-haspopup={browsersOnly ? 'dialog' : undefined} disabled={!loaded} onClick={() => (browsersOnly ? afterPause(s, () => setSheet(s.id)) : toggle(s))}>
              <AppMark label={name} domain={SITE_DOMAIN[s.id]} size={36} />
              <span className="hd-text"><span className="t-bl">{name}</span><span className="t-bs c-muted">{sub}</span></span>
              <Icon name={browsersOnly ? 'chevRight' : isOpen ? 'chevUp' : 'chevDown'} className="c-faint" />
            </button>
            {isOpen && !browsersOnly && (
              <div className="hd-body">
                {phone.map((k) => row(s, k, PHONE_LABEL[s.id]?.[k] ?? k))}
                <button type="button" className="hd-more state" aria-haspopup="dialog" onClick={() => setSheet(s.id)}>
                  <span className="hd-text"><span className="t-bl">More in browsers</span>{b > 0 && <span className="t-bs c-muted">{b} on</span>}</span>
                  <Icon name="chevRight" className="c-faint" />
                </button>
              </div>
            )}
          </div>
        )
      })}
      {sheetSite && (
        <Dialog title={`${nameOf(sheetSite)} in browsers`} close onClose={() => setSheet(null)}>
          <p className="t-bs c-muted hd-sheet-line">With the extension on a computer</p>
          <div className="hd-sheet">{folded(sheetSite).map((o) => browserRow(sheetSite, o))}</div>
        </Dialog>
      )}
    </section>
  )
}

/** /blocking/hide/:site — every switch for one site, grouped. */
export function HideSiteEditor() {
  const { site: id = '' } = useParams()
  const site = siteById(id)
  const { d, save, locked } = useDistractions()
  const { devices, loaded } = useStore()
  const phone = devices.some((x) => x.kind === 'android')
  const phoneUi = useNarrow()
  const toBlocking = useBack('/blocking')
  const groups = useRef<HTMLDivElement>(null)
  // The pause, as in the profile editor: a site that hides something waits 10 seconds before its switches
  // show, once per visit. Not while Strict Mode is locked (nothing can be turned off then) or with the pause off.
  const pause = usePauseSetting()
  const [gate, setGate] = useState<{ id: string; state: 'wait' | 'pause' | 'open' }>({ id, state: 'wait' })
  const gateNow = gate.id === id ? gate.state : 'wait'
  useEffect(() => {
    if (gateNow !== 'wait' || !loaded || !site) return
    setGate({ id, state: pause.on && !locked && anyHidden(d, site) ? 'pause' : 'open' })
  }, [gateNow, loaded, site, id, d, locked, pause.on])
  useEffect(() => { if (loaded && site && groups.current) rememberHeight(`hide-${site.id}`, groups.current.offsetHeight) }, [loaded, site, d, gateNow])
  if (!site) return <Navigate to="/blocking" replace />
  const s = d[site.id] ?? {}
  const on = siteOn(d, site.id)
  const n = hiddenCount(d, site)
  const status = !n ? 'Nothing hidden yet' : on ? `${n} of ${total(site)} hidden` : 'Off'
  const master = <Switch on={on} label={`Hide distractions on ${siteName(site)}`} disabled={locked && on} why={LOCK_WHY} onChange={(v) => save(site.id, { on: v })} />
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
    const set = (v: boolean) => save(site.id, v && !on ? { [o.key]: v, on: true } : { [o.key]: v })
    // A computer: a tick box in front of the words, so a whole site fits on one screen.
    if (!phoneUi) return (
      <TickRow key={o.key} on={value} label={o.label} sub={!!(o.parent || o.needs)} tip={line || o.sub || undefined} disabled={lockedOn || (waiting && !value)} why={lockedOn ? LOCK_WHY : undefined} dim={covered || waiting} onChange={set}
        end={<>{phone && ON_PHONE[site.id]?.includes(o.key) && <Icon name="phone" size={14} className="c-faint" />}{lockedOn && <Icon name="lock" size={14} className="c-faint" />}</>} />
    )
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
            onChange={set} />
        </span>
      </div>
    )
  }

  const skeleton = <Skeleton variant="box" height={lastHeight(`hide-${site.id}`) ? `${lastHeight(`hide-${site.id}`)}px` : `calc(${optionsOf(site).length} * var(--skel-hide-option) + ${site.groups.length} * var(--skel-hide-group))`} />
  const ready = loaded && gateNow === 'open'
  const opened = () => setGate({ id, state: 'open' })
  // A computer: the pause waits in the pane itself, beside the list, so picking something else leaves it.
  if (!phoneUi && gateNow === 'pause') return (
    <Pane className="prof-wait">
      <PauseScreen inline title={`Hide on ${siteName(site)}`} line={HIDE_PAUSE} onCancel={toBlocking} onContinue={opened} />
    </Pane>
  )

  // Phones: the groups' own height until the first load says what is on, so no switch shows (or takes) a wrong state.
  if (phoneUi && !ready) return (
    <>
      <TopBar back={toBlocking} title={`Hide on ${siteName(site)}`} />
      <span className="t-bm c-muted">{'\u00A0'}</span>
      {skeleton}
      {gateNow === 'pause' && <PauseScreen title={`Hide on ${siteName(site)}`} line={HIDE_PAUSE} onCancel={toBlocking} onContinue={opened} />}
    </>
  )

  // A computer: the same, under its own header (the switch waits too).
  const inPane = (body: ReactNode) => (
    <Pane title={`Hide on ${siteName(site)}`} sub={ready ? status : '\u00A0'} lead={<AppMark label={siteName(site)} domain={SITE_DOMAIN[site.id]} size={28} />}
      actions={ready && <>{locked && on && n > 0 && <Icon name="lock" size={16} className="c-faint" />}{master}</>}>
      {body}
    </Pane>
  )
  if (!ready) return inPane(skeleton)

  const switches = (
    <>
      <StrictBanner />
      <OtherLockNote />

      <div ref={groups} className={cx('hide-groups', !on && 'off')}>
        {site.groups.map((g) => (
          <div key={g.title} className="card hide-group">
            {phoneUi ? <h2 className="t-ts">{g.title}</h2> : <h3>{g.title}</h3>}
            <div className={phoneUi ? 'rows flat' : 'ticks'}>{g.options.map(row)}</div>
          </div>
        ))}
      </div>
    </>
  )
  if (!phoneUi) return inPane(switches)
  return (
    <>
      <TopBar back={toBlocking} title={`Hide on ${siteName(site)}`}
        actions={<>{locked && on && n > 0 && <Icon name="lock" size={18} className="c-faint" />}{master}</>} />
      <span className="t-bm c-muted">{status}</span>
      {switches}
    </>
  )
}
