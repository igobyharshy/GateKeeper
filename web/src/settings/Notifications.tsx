// Notifications on a phone: how you hear about partners. Saves at once.
import type { NotifyMode } from '../../../shared/model'
import { Seg, TopBar } from '../ui/kit'
import { haptic } from '../ui/haptic'
import { SaveError } from './parts'
import type { SaveState } from './You'

const ALL: { value: NotifyMode; label: string }[] = [{ value: 'off', label: 'Off' }, { value: 'app', label: 'In the app' }, { value: 'phone', label: 'Notification' }]

export function NotificationsPage({ blocked, asks, onBlocked, onAsks, onBack, save }: {
  blocked: NotifyMode; asks: Exclude<NotifyMode, 'off'>; onBlocked: (m: NotifyMode) => void; onAsks: (m: Exclude<NotifyMode, 'off'>) => void; onBack: () => void; save?: SaveState
}) {
  return (
    <>
      <TopBar title="Notifications" back={onBack} />
      <div className="set-page">
        <SaveError {...save} />
        <div className="lgroup set-first">
          <div className="set-block">
            <span className="set-block-text"><span className="t-bl">A partner hits a block</span><span className="t-bm">What they tried and when</span></span>
            <Seg full items={ALL} value={blocked} onChange={(v) => { haptic('tick'); onBlocked(v) }} />
          </div>
          <div className="set-block">
            <span className="set-block-text"><span className="t-bl">A partner asks you to unlock Strict Mode</span><span className="t-bm">They’re waiting for your answer</span></span>
            <Seg full items={ALL.slice(1) as { value: Exclude<NotifyMode, 'off'>; label: string }[]} value={asks} onChange={(v) => { haptic('tick'); onAsks(v) }} />
          </div>
        </div>
      </div>
    </>
  )
}
