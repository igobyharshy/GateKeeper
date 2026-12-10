// Tracking on a phone: what counts beyond the app in front, by where it happens (phones, browsers,
// computers). Switches save at once; PC apps that count in the background open a sheet each.
import { useState } from 'react'
import type { BackgroundWhen } from '../../../shared/model'
import { fmtDuration } from '../../../shared/stats'
import { AppMark } from '../ui/AppMark'
import { Icon } from '../ui/Icon'
import { Btn, Dialog, Field, ListGroup, ListRow, SectionHeader, Switch, TopBar } from '../ui/kit'
import { haptic } from '../ui/haptic'
import { PickSheet, SaveError } from './parts'
import type { SaveState } from './You'

export interface TrackingSwitches { calls: boolean; media: boolean; inApps: boolean; privateTabs: boolean }
export interface BackgroundAppView { app: string; name: string; when: BackgroundWhen }
export interface PcApp { app: string; name: string; seconds: number }

const WHEN: Record<BackgroundWhen, { label: string; line: string; row: string }> = {
  visible: { label: 'While it’s visible', line: 'Open and not minimized, on any screen', row: 'Counts while visible' },
  running: { label: 'While it’s running', line: 'Also minimized or in the tray', row: 'Counts while running, even minimized' },
}

export function TrackingPage({ switches, hasPc, background, picker, onSwitch, onPicker, onAdd, onWhen, onRemove, onBack, save }: {
  switches: TrackingSwitches; hasPc: boolean; background: BackgroundAppView[]
  /** The "add a PC app" sheet: open or not, and the apps once they've loaded (null while loading). */
  picker: { open: boolean; apps: PcApp[] | null }
  onSwitch: (key: keyof TrackingSwitches, on: boolean) => void; onPicker: (open: boolean) => void
  onAdd: (a: PcApp) => void; onWhen: (app: string, when: BackgroundWhen) => void; onRemove: (app: BackgroundAppView) => void
  onBack: () => void; save?: SaveState
}) {
  const [open, setOpen] = useState<string | null>(null)
  const cur = background.find((b) => b.app === open)
  const row = (key: keyof TrackingSwitches, icon: Parameters<typeof Icon>[0]['name'], title: string, sub: string) => {
    const toggle = () => { haptic('tick'); onSwitch(key, !switches[key]) }
    return <ListRow lead={<Icon name={icon} />} title={title} sub={sub} onClick={toggle} trail={<Switch on={switches[key]} label={title} onChange={toggle} />} />
  }
  return (
    <>
      <TopBar title="Tracking" back={onBack} />
      <div className="set-page">
        <SaveError {...save} />
        <SectionHeader title="On phones" />
        <ListGroup>
          {row('calls', 'call', 'Calls', 'Phone and app calls, also with the screen off')}
          {row('media', 'play', 'Playing in the background', 'Music and video while you’re in another app')}
          {row('inApps', 'apps', 'Inside apps', 'Each reel, Short, video and post. Never messages.')}
        </ListGroup>
        <SectionHeader title="In browsers" />
        <ListGroup>
          {row('privateTabs', 'visibilityOff', 'Private tabs', 'Count incognito and private tabs too')}
        </ListGroup>
        {hasPc && (
          <>
            <SectionHeader title="On computers" />
            <ListGroup>
              {background.map((b) => (
                <ListRow key={b.app} lead={<AppMark label={b.name} app={b.app} size={24} />} title={b.name} sub={WHEN[b.when].row} trail="chev" onClick={() => setOpen(b.app)} />
              ))}
              <ListRow lead={<Icon name="add" />} title="Add a PC app" sub="Count it even when it isn’t the window in front" onClick={() => onPicker(true)} />
            </ListGroup>
          </>
        )}
      </div>
      {cur && (
        <PickSheet title={cur.name} value={cur.when} onClose={() => setOpen(null)}
          options={(['visible', 'running'] as const).map((w) => ({ value: w, label: WHEN[w].label, sub: WHEN[w].line }))}
          onPick={(w) => { haptic('tick'); onWhen(cur.app, w) }}
          footer={<Btn kind="error-text" icon="trash" className="set-sheet-danger" onClick={() => { setOpen(null); onRemove(cur) }}>Stop counting it</Btn>} />
      )}
      {picker.open && <AppPickSheet apps={picker.apps} exclude={new Set(background.map((b) => b.app))} onClose={() => onPicker(false)} onPick={(a) => { onPicker(false); onAdd(a) }} />}
    </>
  )
}

/** PC apps from the last two weeks, most used first, to count in the background. */
function AppPickSheet({ apps, exclude, onPick, onClose }: { apps: PcApp[] | null; exclude: Set<string>; onPick: (a: PcApp) => void; onClose: () => void }) {
  const [q, setQ] = useState('')
  const needle = q.trim().toLowerCase()
  const list = (apps ?? []).filter((a) => !exclude.has(a.app.toLowerCase()) && (!needle || a.name.toLowerCase().includes(needle) || a.app.toLowerCase().includes(needle)))
  return (
    <Dialog title="Add a PC app" onClose={onClose} full close>
      <Field value={q} onChange={setQ} placeholder="Search PC apps" />
      <div className="pick-list">
        {apps == null ? <span className="set-pick-empty t-bm">Loading your PC apps…</span>
          : !list.length ? <span className="set-pick-empty t-bm">{apps.length ? `Nothing matches “${q.trim()}”.` : 'No apps from your computers in the last two weeks.'}</span>
            : list.slice(0, 150).map((a) => (
              <button key={a.app} type="button" className="pick-row state" onClick={() => onPick(a)}>
                <span className="pick-lead"><AppMark label={a.name} app={a.app} size={24} /></span>
                <span className="pick-text"><span className="t-bl">{a.name}</span><span className="t-bm">{a.app}</span></span>
                {a.seconds > 0 && <span className="set-trail-text t-num">{fmtDuration(a.seconds)}</span>}
              </button>
            ))}
      </div>
    </Dialog>
  )
}
