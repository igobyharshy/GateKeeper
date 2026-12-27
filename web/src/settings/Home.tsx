// Settings on a phone: the list of sections, grouped, each row saying what's set in it; and This
// phone, whose rows open the Android app's own screens.
import { Icon, type IconName } from '../ui/Icon'
import { Btn, Banner, ListGroup, ListRow, SectionHeader, TopBar } from '../ui/kit'
import { useUpdate, versionAction, versionLine } from '../update'

export interface HomeRow {
  id: string
  label: string
  icon: IconName
  /** What's set, on one line ("Starts at 4:00 AM"). */
  sub: string
  /** Needs you (blocking is off): the row says so in the error colour. */
  alert?: boolean
}
export interface HomeGroup { title?: string; rows: HomeRow[] }

/**
 * The sections, grouped. While the first load runs, rows keep their place and their second line
 * stays blank, so nothing moves when it arrives.
 */
export function SettingsHome({ groups, loading, onOpen }: { groups: HomeGroup[]; loading?: boolean; onOpen: (id: string) => void }) {
  return (
    <>
      <TopBar title="Settings" />
      <div className="set-page">
        {groups.map((g, i) => (
          <div key={g.title ?? i} className="col">
            {g.title ? <SectionHeader title={g.title} /> : null}
            <ListGroup className={g.title ? undefined : 'set-first'}>
              {g.rows.map((r) => (
                <ListRow key={r.id} box className={r.alert ? 'alert' : undefined} lead={<Icon name={r.alert ? 'warn' : r.icon} />}
                  title={r.label} sub={loading ? ' ' : r.sub} trail="chev" onClick={() => onOpen(r.id)} />
              ))}
            </ListGroup>
          </div>
        ))}
      </div>
    </>
  )
}

export interface PhoneStatus {
  /** Permissions still to allow for blocking to work. */
  permissionsLeft: number
  /** Android took a permission back: nothing is blocked now. */
  blockingOff: boolean
  /** Seconds the block screen stays before it closes itself (0: it stays until you go back). */
  blockSeconds: number
  browsers: number
  version: string | null
}

/** This phone: what only the phone has. Each row opens the phone's own screen for it. */
export function ThisPhone({ status, onBack, onOpen }: {
  status: PhoneStatus; onBack: () => void; onOpen: (path: string) => void
}) {
  const left = status.permissionsLeft
  const off = status.blockingOff || left > 0
  return (
    <>
      <TopBar title="This phone" back={onBack} />
      <div className="set-page">
        {off && (
          <Banner tone="error" icon="warn" title={status.blockingOff ? 'Blocking is off' : 'Blocking isn’t fully on'}
            line={left ? `Allow ${left} permission${left === 1 ? '' : 's'} so Gatekeeper can block apps.` : 'Android turned off a permission Gatekeeper needs.'}
            action={{ label: 'Allow', run: () => onOpen('/phone/setup') }} />
        )}
        <ListGroup className={off ? undefined : 'set-first'}>
          <ListRow box className={off ? 'alert' : undefined} lead={<Icon name={off ? 'warn' : 'shield'} />} title="Permissions"
            sub={left ? `${left} to allow` : status.blockingOff ? 'One was turned off' : 'All allowed'} trail="chev" onClick={() => onOpen('/phone/setup')} />
          <ListRow box lead={<Icon name="block" />} title="Block screen"
            sub={status.blockSeconds > 0 ? `Closes after ${status.blockSeconds} s` : 'What you see when something is blocked'} trail="chev" onClick={() => onOpen('/phone/block-screen')} />
          <ListRow box lead={<Icon name="globe" />} title="Browsers" sub={`${status.browsers} supported`} trail="chev" onClick={() => onOpen('/phone/browsers')} />
          <VersionRow version={status.version} />
        </ListGroup>
      </div>
    </>
  )
}

/** This phone's build, and Update when a newer one is ready (update.tsx). */
function VersionRow({ version }: { version: string | null }) {
  const u = useUpdate()
  const act = versionAction(u)
  return <ListRow box className={u?.state === 'failed' ? 'alert' : undefined} lead={<Icon name={u?.latest ? 'download' : 'info'} />} title="Version"
    sub={u ? <span aria-live="polite">{versionLine(u, version)}</span> : undefined} meta={u ? undefined : version ?? 'Unknown'}
    trail={act ? <Btn kind={act.primary ? 'filled' : 'text'} disabled={act.disabled} onClick={act.run}>{act.label}</Btn> : undefined} />
}
