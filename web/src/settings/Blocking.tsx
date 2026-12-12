// Settings → Blocking on a phone: how blocking behaves (what's blocked stays on the Blocking page).
// Switches save at once. Turning the pause off waits for the pause itself; while Strict Mode is
// locked the pause stays as it is.
import { useState } from 'react'
import { Icon } from '../ui/Icon'
import { ListGroup, ListRow, SectionHeader, Switch, TopBar } from '../ui/kit'
import { haptic } from '../ui/haptic'
import { PauseScreen } from '../blocking/PauseScreen'
import { PAUSE_OFF_LINE, PAUSE_TITLE, pauseLine } from '../blocking/prefs'
import { SaveError } from './parts'
import type { SaveState } from './You'

export function BlockingSettingsPage({ pause, pauseLocked, onPause, onBack, save }: {
  pause: boolean; pauseLocked: boolean
  onPause: (on: boolean) => void; onBack: () => void; save?: SaveState
}) {
  const [waiting, setWaiting] = useState(false)
  const setPause = (on: boolean) => {
    if (pauseLocked) return
    haptic('tick')
    if (on) onPause(true)
    else setWaiting(true)
  }
  return (
    <>
      <TopBar title="Blocking" back={onBack} />
      <div className="set-page">
        <SaveError {...save} />
        <SectionHeader title="Before changes" />
        <ListGroup>
          <ListRow lead={<Icon name="hourglass" />} title={PAUSE_TITLE} sub={pauseLine(pause, pauseLocked)} disabled={pauseLocked} onClick={() => setPause(!pause)}
            trail={<Switch on={pause} label={PAUSE_TITLE} disabled={pauseLocked} onChange={setPause} />} />
        </ListGroup>
      </div>
      {waiting && <PauseScreen title={PAUSE_TITLE} line={PAUSE_OFF_LINE} onCancel={() => setWaiting(false)} onContinue={() => { setWaiting(false); onPause(false) }} />}
    </>
  )
}
