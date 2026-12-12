// Devices on a phone: every phone, computer and browser on the account. Tap one to rename it, say
// which computer a browser runs on, or remove it (which deletes its history, so it asks first).
import { useState } from 'react'
import { Icon, type IconName } from '../ui/Icon'
import { Btn, Confirm, Dialog, Empty, ListGroup, ListRow, SectionHeader, Select, Skeleton, TopBar } from '../ui/kit'
import { haptic } from '../ui/haptic'
import { lockProps } from '../strictLock'
import { AutoField, Note, SaveError } from './parts'
import type { SaveState } from './You'

export interface DeviceView {
  id: string
  icon: IconName
  /** As listed: "Pixel 9a", or "Vivaldi on Home PC" for a browser on a computer. */
  title: string
  /** The name you can change. */
  name: string
  /** Listed under its computer. */
  sub: boolean
  isBrowser: boolean
  parentId: string | null
  /** "Windows 11 · 8.0.0". */
  detail: string
  /** "Synced 4 min ago", "Not synced for 9 days", "Never synced". */
  synced: string
  /** Hasn't synced for days: said in the error colour. */
  stale: boolean
}
export interface Download { key: string; icon: IconName; title: string; line: string; href: string }

export function DevicesPage({ devices, computers, downloads, loading, locked, onRename, onLink, onRemove, onBack, save }: {
  devices: DeviceView[]; computers: { id: string; name: string }[]; downloads: Download[]; loading?: boolean; locked: boolean
  onRename: (id: string, name: string) => void; onLink: (id: string, computerId: string | null) => void; onRemove: (id: string) => void
  onBack: () => void; save?: SaveState
}) {
  const [open, setOpen] = useState<string | null>(null)
  const [asking, setAsking] = useState<DeviceView | null>(null)
  const cur = devices.find((d) => d.id === open)
  return (
    <>
      <TopBar title="Devices" back={onBack} />
      <div className="set-page">
        <SaveError {...save} />
        {loading ? <div className="set-first-block"><Skeleton variant="list" remember="devices" /></div>
          : devices.length === 0 ? <Empty icon="devices" title="No devices yet" body="Add one below." />
            : (
              <ListGroup className="set-first">
                {devices.map((d) => (
                  <ListRow key={d.id} box className={[d.sub && 'sub', d.stale && 'stale'].filter(Boolean).join(' ') || undefined} lead={<Icon name={d.icon} />}
                    title={d.title} sub={d.synced} trail="chev" onClick={() => setOpen(d.id)} />
                ))}
              </ListGroup>
            )}
        <SectionHeader title="Add a device" />
        <div className="lgroup">
          {downloads.map((d) => (
            <div key={d.key} className="lrow two">
              <a className="lrow-main" href={d.href} download>
                <span className="lrow-lead box"><Icon name={d.icon} /></span>
                <span className="lrow-text"><span className="lrow-title">{d.title}</span><span className="lrow-sub">{d.line}</span></span>
              </a>
              <Icon name="download" className="lrow-chev" />
            </div>
          ))}
        </div>
      </div>
      {cur && (
        <Dialog title={cur.title} onClose={() => setOpen(null)}>
          <AutoField label="Name" value={cur.name} allowEmpty={false} onCommit={(name) => onRename(cur.id, name)} />
          {cur.isBrowser && computers.length > 0 && (
            <div className="col gap-4">
              <Select label="Runs on" value={cur.parentId ?? ''} onChange={(v) => { haptic('tick'); onLink(cur.id, v || null) }}
                options={[{ value: '', label: 'No computer with Gatekeeper' }, ...computers.map((c) => ({ value: c.id, label: c.name }))]} />
              <span className="field-help">So its time isn’t counted twice. Gatekeeper usually sets this itself.</span>
            </div>
          )}
          <span className="t-bm c-muted">{[cur.detail, cur.synced].filter(Boolean).join(' · ')}</span>
          {locked && <Note icon="lock">Strict Mode is on, so devices can’t be removed now.</Note>}
          <Btn kind="error-text" icon="trash" className="set-sheet-danger" disabled={locked} {...lockProps(locked)} onClick={() => { setAsking(cur); setOpen(null) }}>Remove device</Btn>
        </Dialog>
      )}
      {asking && (
        <Confirm danger title={`Remove ${asking.title}?`} body="Its history is deleted from your account. This can’t be undone." confirm="Remove"
          onConfirm={() => { haptic('confirm'); onRemove(asking.id) }} onClose={() => setAsking(null)} />
      )}
    </>
  )
}
