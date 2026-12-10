// Strict Mode's device list on a phone: one line on what it is, then every device with where it
// stands and what happens next ("Locked · Wait 15 min to unlock"). Each row opens its page.
import { Icon, type IconName } from '../ui/Icon'
import { ListGroup, ListRow, cx } from '../ui/kit'
import type { StrictWords } from './strictWords'

export interface StrictListRow { id: string; name: string; icon: IconName; words: StrictWords }

export function StrictDeviceList({ rows, onOpen }: { rows: StrictListRow[]; onOpen: (id: string) => void }) {
  return (
    <>
      <p className="sx-intro">Strict Mode keeps your blocks in place. Turning one off takes a step you choose, like a short wait. Each phone has its own; computers and browsers share one.</p>
      <ListGroup>
        {rows.map((r) => (
          <ListRow key={r.id} box lead={<Icon name={r.icon} />} title={r.name} trail="chev" onClick={() => onOpen(r.id)}
            sub={<span className={cx('sx-row-state', r.words.state)}>
              {r.words.state !== 'off' && r.words.state !== 'unknown' && <Icon name={r.words.icon} size={16} />}
              {[r.words.word, r.words.line].filter(Boolean).join(' · ')}
            </span>} />
        ))}
      </ListGroup>
    </>
  )
}
