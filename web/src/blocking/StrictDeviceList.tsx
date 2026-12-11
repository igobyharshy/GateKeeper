// Strict Mode's device list on a phone: one line on what it is, then every device with where it
// stands and what happens next ("Locked · Wait 15 min to unlock"). Each row opens its page.
// Computers and browsers share one Strict Mode: they're listed by name under one heading that says
// so and where it stands, and each opens that one page. Each phone has its own.
import { Icon, type IconName } from '../ui/Icon'
import { ListGroup, ListRow, SectionHeader, cx } from '../ui/kit'
import { STRICT_INTRO, type StrictWords } from './strictWords'

export interface StrictListRow {
  id: string
  name: string
  icon: IconName
  words: StrictWords
  /** here: this phone; pc: a computer or browser (shared Strict Mode); phones: another phone. */
  group?: 'here' | 'pc' | 'phones'
  /** A computer's or browser's own line ("With Chrome, Firefox"); its state is said once, above. */
  sub?: string
  /** The page it opens ('pc' for every computer and browser); its own id otherwise. */
  opens?: string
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
    <ListRow key={r.id} box lead={<Icon name={r.icon} />} title={r.name} trail="chev" onClick={() => onOpen(r.opens ?? r.id)}
      sub={r.group === 'pc' ? r.sub : stateLine(r.words)} />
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
  return (
    <>
      <p className="sx-intro">{STRICT_INTRO}</p>
      {here.length > 0 && <ListGroup>{here.map(row)}</ListGroup>}
      {pcs.length > 0 && (
        <section className="sx-group" aria-label="Computers and browsers">
          <SectionHeader title="Computers and browsers" />
          <p className="sx-group-note">{stateLine(pcs[0].words)}<span className="sx-group-shared">One Strict Mode for all of these</span></p>
          <ListGroup>{pcs.map(row)}</ListGroup>
        </section>
      )}
      {phones.length > 0 && (
        <section className="sx-group" aria-label={here.length ? 'Other phones' : 'Phones'}>
          <SectionHeader title={here.length ? 'Other phones' : 'Phones'} />
          <ListGroup>{phones.map(row)}</ListGroup>
        </section>
      )}
    </>
  )
}
