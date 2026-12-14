// The top of the phone's dashboard when this phone is missing something Gatekeeper needs: the one
// problem that matters most, what it breaks, one tap to the exact screen, and how many more there
// are. It goes away by itself once allowed (the app re-reads when you come back from Settings).
// While blocking can't work it stays; the rest can be put away for three days. Styled like the
// Strict Mode card. Computers have no such permissions, so it's phone-only.
import { useState } from 'react'
import { openPermission, openPhone, type PermissionNudge } from '../phone'
import { Icon, type IconName } from '../ui/Icon'
import { Btn, cx } from '../ui/kit'
import { haptic } from '../ui/haptic'

const LATER_KEY = 'gk.permissions.later'
const LATER_MS = 3 * 24 * 3600_000

const ICONS: Record<PermissionNudge['id'], IconName> = { accessibility: 'accessibility', stopped: 'warn', overlay: 'layers', usage: 'insights', battery: 'charging' }

function laterUntil(id: string): number {
  try { return (JSON.parse(localStorage.getItem(LATER_KEY) ?? '{}') as Record<string, number>)[id] ?? 0 } catch { return 0 }
}

export function PermissionCard({ nudge }: { nudge: PermissionNudge | undefined }) {
  const [, redraw] = useState(0)
  if (!nudge) return null
  if (!nudge.critical && laterUntil(nudge.id) > Date.now()) return null
  const later = () => {
    try {
      const all = JSON.parse(localStorage.getItem(LATER_KEY) ?? '{}') as Record<string, number>
      all[nudge.id] = Date.now() + LATER_MS
      localStorage.setItem(LATER_KEY, JSON.stringify(all))
    } catch { /* private mode: it just stays */ }
    redraw((n) => n + 1)
  }
  return (
    <section className={cx('perm-card', nudge.critical && 'critical')} aria-label="Permission needed" role={nudge.critical ? 'alert' : undefined}>
      <div className="pc-head">
        <span className="pc-icon"><Icon name={ICONS[nudge.id] ?? 'warn'} /></span>
        <span className="pc-text">
          <span className="pc-title">{nudge.title}</span>
          <span className="pc-line">{nudge.breaks}</span>
          {nudge.restrictedHelp && <span className="pc-line">{nudge.restrictedHelp}</span>}
        </span>
      </div>
      <div className="pc-actions">
        {nudge.more > 0 && <Btn kind="text" className="pc-more" onClick={() => openPhone('/phone/setup')}>{nudge.more} more needed</Btn>}
        <span className="grow" />
        {!nudge.critical && <Btn kind="text" onClick={later}>Not now</Btn>}
        {nudge.restrictedHelp && <Btn kind="text" onClick={() => openPermission('appInfo')}>App info</Btn>}
        <Btn kind="filled" onClick={() => { haptic('tick'); openPermission(nudge.id) }}>{nudge.action}</Btn>
      </div>
    </section>
  )
}
