import { useState } from 'react'
import { useStore } from '../store'
import { supabase } from '../supabase'
import { Dialog, Icon } from '../components/ui'
import type { Device } from '../../../shared/model'

const REPO = 'https://github.com/igobyharshy/GateKeeper/releases'

export const DOWNLOADS = [
  { key: 'android', icon: 'smartphone', cls: 'c-secondary', title: 'Android', body: 'Blocks apps, keywords and sections. Sends app time.', href: `${REPO}/download/latest/Gatekeeper.apk`, cta: 'Download APK' },
  { key: 'windows', icon: 'computer', cls: 'c-primary', title: 'Windows', body: 'Tracks apps and windows, even offline. Opens this dashboard.', href: `${REPO}/download/desktop-latest/Gatekeeper-Setup.exe`, cta: 'Download for Windows' },
  { key: 'chrome', icon: 'public', cls: 'c-tertiary', title: 'Chrome, Edge, Brave', body: 'Site time and block sets. Load unpacked from the zip.', href: `${REPO}/download/extension-latest/gatekeeper-chrome.zip`, cta: 'Download extension' },
  { key: 'firefox', icon: 'public', cls: 'c-warn', title: 'Firefox', body: 'Same extension for Firefox (install the .xpi).', href: `${REPO}/download/extension-latest/gatekeeper-firefox.xpi`, cta: 'Download for Firefox' },
]

const ICON: Record<string, string> = { android: 'smartphone', windows: 'computer', chrome: 'public', firefox: 'public', edge: 'public', web: 'public', other: 'devices' }

export function ago(iso?: string | null): string {
  if (!iso) return 'Never synced'
  const s = (Date.now() - new Date(iso).getTime()) / 1000
  if (s < 90) return 'Synced just now'
  if (s < 3600) return `Synced ${Math.round(s / 60)} min ago`
  if (s < 86400) return `Synced ${Math.round(s / 3600)} h ago`
  return `Synced ${Math.round(s / 86400)} d ago`
}

export default function Devices() {
  const { devices, reload, toast } = useStore()
  const [edit, setEdit] = useState<Device | null>(null)
  const [name, setName] = useState('')

  return (
    <div className="page narrow">
      <div className="tab-header">
        <div>
          <h1 className="display-s">Devices</h1>
          <p className="body-m muted">Everything signed in to your account. Each one keeps working offline and syncs later.</p>
        </div>
      </div>

      {devices.length > 0 && (
        <>
          <div className="section-label">Connected</div>
          <div className="group">
            {devices.map((d) => (
              <div key={d.id} className="item clickable" onClick={() => { setEdit(d); setName(d.name) }}>
                <span className="circle c-primary"><Icon name={ICON[d.kind] ?? 'devices'} /></span>
                <div className="text">
                  <span className="headline">{d.name}</span>
                  <span className="supporting">{d.platform ?? d.kind} · {ago(d.last_seen_at)}</span>
                </div>
                <Icon name="edit" className="muted" />
              </div>
            ))}
          </div>
        </>
      )}

      <div className="section-label">Add a device</div>
      <div className="grid two">
        {DOWNLOADS.map((d) => (
          <div key={d.key} className="card stack" style={{ gap: 12 }}>
            <div className="row">
              <span className={`tile ${d.cls}`}><Icon name={d.icon} /></span>
              <div className="title-m">{d.title}</div>
            </div>
            <div className="body-m muted">{d.body}</div>
            <div><a className="btn tonal" href={d.href}><Icon name="download" /> {d.cta}</a></div>
          </div>
        ))}
      </div>
      <div className="card high" style={{ marginTop: 16 }}>
        <div className="body-m muted">
          <b>Chrome:</b> unzip, open <span className="code">chrome://extensions</span>, turn on Developer mode, then “Load unpacked”.{' '}
          <b>Firefox:</b> open the .xpi. Sign in from the extension's popup with this account.
        </div>
      </div>

      {edit && (
        <Dialog
          title="Device"
          onClose={() => setEdit(null)}
          actions={
            <>
              <button className="btn danger" onClick={async () => {
                await supabase.from('devices').delete().eq('id', edit.id)
                setEdit(null); await reload(); toast('Device removed with its history')
              }}><Icon name="delete" /> Remove</button>
              <span className="spacer" />
              <button className="btn text" onClick={() => setEdit(null)}>Cancel</button>
              <button className="btn filled" onClick={async () => {
                await supabase.from('devices').update({ name: name.trim() || edit.name }).eq('id', edit.id)
                setEdit(null); await reload(); toast('Renamed')
              }}>Save</button>
            </>
          }
        >
          <div className="field"><label>Name</label><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div className="body-s muted" style={{ marginTop: 12 }}>Removing a device deletes its usage history too.</div>
        </Dialog>
      )}
    </div>
  )
}
