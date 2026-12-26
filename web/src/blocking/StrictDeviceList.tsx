// Strict Mode's device list on a phone: one line on what it is, then every device with where it
// stands and what happens next ("Locked · Wait 15 min to unlock"). Each row opens its page.
// Every device has its own: the one you're on first, then your computers (a browser goes with the
// computer it is on), then your phones.
import { Icon, type IconName } from '../ui/Icon'
import { ListGroup, ListRow, SectionHeader, cx } from '../ui/kit'
import { STRICT_INTRO, type StrictWords } from './strictWords'

export interface StrictListRow {
  id: string
  name: string
  icon: IconName
  words: StrictWords
  /** here: the device you're on; pc: a computer (with its browsers); phones: another phone. */
  group?: 'here' | 'pc' | 'phones'
}

const stateLine = (w: StrictWords) => (
  <span className={cx('sx-row-state', w.state)}>
    {w.state !== 'off' && w.state !== 'unknown' && <Icon name={w.icon} size={16} />}
    {[w.word, w.line].filter(Boolean).join(' · ')}
  </span>
)

export function StrictDeviceList({ rows, onOpen }: { rows: StrictListRow[]; onOpen: (id: string) => void }) {
  const grouped = rows.some((r) => r.group)
  const row = (r: StrictListRow) => (
    <ListRow key={r.id} box lead={<Icon name={r.icon} />} title={r.name} trail="chev" onClick={() => onOpen(r.id)} sub={stateLine(r.words)} />
  )
  if (!grouped) return (
    <>
      <p className="sx-intro">{STRICT_INTRO}</p>
      <ListGroup>{rows.map(row)}</ListGroup>
    </>
  )
  const here = rows.filter((r) => r.group === 'here')
  const pcs = rows.filter((r) => r.group === 'pc')
  const phones = rows.filter((r) => r.group === 'phones')
  // "Other computers" under this computer, "Other phones" under this phone.
  const herePhone = here.length > 0 && here[0].icon === 'phone'
  const pcTitle = here.length && !herePhone ? 'Other computers' : 'Computers'
  const phoneTitle = herePhone ? 'Other phones' : 'Phones'
  return (
    <>
      <p className="sx-intro">{STRICT_INTRO}</p>
      {here.length > 0 && <ListGroup>{here.map(row)}</ListGroup>}
      {pcs.length > 0 && (
        <section className="sx-group" aria-label={pcTitle}>
          <SectionHeader title={pcTitle} />
          <ListGroup>{pcs.map(row)}</ListGroup>
        </section>
      )}
      {phones.length > 0 && (
        <section className="sx-group" aria-label={phoneTitle}>
          <SectionHeader title={phoneTitle} />
          <ListGroup>{phones.map(row)}</ListGroup>
        </section>
      )}
    </>
  )
}
