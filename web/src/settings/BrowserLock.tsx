// Settings → This computer (the Windows app, Build 38+): Gatekeeper kept in this computer's browsers by
// browser policy, so it can't be turned off or removed there (desktop/src/browsers.ts). Windows asks for an
// administrator's OK each time it changes. Turning it off waits for the pause and is refused in Strict Mode.
import { useEffect, useState } from 'react'
import { FormRow, SwitchLine } from '../blocking/DeskForm'
import { useLock } from '../strict'
import { Icon } from '../ui/Icon'
import { Btn, Switch, cx } from '../ui/kit'

type BrowserState = 'missing' | 'unavailable' | 'locked' | 'open'
interface Status { on: boolean; browsers: { key: string; name: string; state: BrowserState }[] }
type Bridge = { browsers?(): Promise<Status>; setBrowserLock?(on: boolean): Promise<{ ok: boolean; error?: string }> }
const bridge = () => (window as unknown as { GatekeeperDesktop?: Bridge }).GatekeeperDesktop

export const hasBrowserLock = () => typeof bridge()?.browsers === 'function'

const LOCKED = 'Strict Mode is locked, so this can only get stricter'
const STATE: Record<Exclude<BrowserState, 'missing'>, string> = { locked: 'Locked', open: 'Not locked', unavailable: 'Not available yet' }
const PRIVATE = 'Chrome, Edge and Brave open private windows once you allow Gatekeeper in them: Extensions › Gatekeeper › Details.'

function useBrowserLock() {
  const [st, setSt] = useState<Status | null>(null)
  const [pending, setPending] = useState<boolean | null>(null)
  const [error, setError] = useState<string | null>(null)
  const load = () => bridge()?.browsers?.().then(setSt, () => {})
  useEffect(() => { void load() }, [])
  const set = async (on: boolean) => {
    setPending(on)
    setError(null)
    const r = await bridge()?.setBrowserLock?.(on).catch(() => ({ ok: false, error: 'Couldn’t change your browsers. Try again.' }))
    if (r && !r.ok && r.error) setError(r.error)
    await load()
    setPending(null)
  }
  const shown = st?.browsers.filter((b) => b.state !== 'missing') ?? []
  return {
    loaded: !!st, on: pending ?? st?.on ?? false, busy: pending !== null, error, set, shown,
    rest: !!st?.on && shown.some((b) => b.state === 'open'),
    chromium: shown.some((b) => b.key !== 'firefox' && b.state === 'locked'),
  }
}

function List({ shown }: { shown: ReturnType<typeof useBrowserLock>['shown'] }) {
  return (
    <ul className="bl-list" aria-label="Browsers on this computer">
      {shown.map((b) => (
        <li key={b.key} className={cx('bl-row', b.state !== 'locked' && 'c-muted')}>
          <Icon name={b.state === 'locked' ? 'lock' : 'lockOpen'} size={18} />
          <span>{b.name}</span>
          <span className="c-muted">{STATE[b.state as keyof typeof STATE]}</span>
        </li>
      ))}
    </ul>
  )
}

/** On the Settings page, as a form row. */
export function BrowserLockDesk() {
  const v = useBrowserLock()
  const { locked } = useLock()
  const keep = locked && v.on
  return (
    <FormRow label="Browsers" hint="Gatekeeper can’t be turned off or removed in them. Windows asks for your OK.">
      <SwitchLine on={v.on} label="Keep Gatekeeper in your browsers" disabled={!v.loaded || v.busy || keep} why={keep ? LOCKED : undefined} onChange={(on) => void v.set(on)} />
      {v.shown.length > 0 && <div className="fm-under"><List shown={v.shown} /></div>}
      {v.rest && <div className="fm-line fm-under"><Btn kind="tonal" className="xs" icon="lock" disabled={v.busy} onClick={() => void v.set(true)}>Lock in the rest</Btn></div>}
      {v.chromium && <p className="fm-under t-bs c-muted">{PRIVATE}</p>}
      {v.error && <p className="fm-under t-bs c-error" role="alert">{v.error}</p>}
    </FormRow>
  )
}

/** In a narrow window, as a card. */
export function BrowserLockCard() {
  const v = useBrowserLock()
  const { locked } = useLock()
  const keep = locked && v.on
  return (
    <div className="set-card">
      <h3 className="t-tm">Browsers</h3>
      <div className="rows flat">
        <label className={cx('r scope-r', keep && 'off')}>
          <Icon name="lock" className="c-muted" />
          <span className="text"><span className="t-bl">Keep Gatekeeper in your browsers</span>
            <span className="t-bs c-muted">{keep ? LOCKED : 'It can’t be turned off or removed in them. Windows asks for your OK.'}</span></span>
          <Switch on={v.on} label="Keep Gatekeeper in your browsers" disabled={!v.loaded || v.busy || keep} onChange={(on) => void v.set(on)} />
        </label>
      </div>
      {v.shown.length > 0 && <List shown={v.shown} />}
      {v.rest && <div className="row gap-12 flow-foot"><Btn kind="tonal" className="xs" icon="lock" disabled={v.busy} onClick={() => void v.set(true)}>Lock in the rest</Btn></div>}
      {v.chromium && <p className="t-bs c-muted bl-note">{PRIVATE}</p>}
      {v.error && <p className="t-bs c-error bl-note" role="alert">{v.error}</p>}
    </div>
  )
}
