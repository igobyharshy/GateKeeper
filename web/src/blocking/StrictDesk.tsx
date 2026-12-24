// Strict Mode on a computer, the parts the computers' page and a phone's page share: the state and its
// one action, the hours, and what it keeps you from. The words come from strictWords.ts.
import type { ReactNode } from 'react'
import type { StrictSchedule } from '../../../shared/model'
import { Icon } from '../ui/Icon'
import { Seg, cx } from '../ui/kit'
import { TimeField } from '../ui/TimeField'
import { DayPick, FormRow, HoursBar, spanWords } from './DeskForm'
import { KEEPS_TITLE, STATUS_TITLES, type StrictWords } from './strictWords'

/** The state in the shared words, who it is about, and what you can do about it now. */
export function StrictStatus({ words, line, about, actions, note, children }: {
  words: StrictWords; line: string; about: string; actions?: ReactNode
  /** Why the action can't be used yet; its place is kept. */
  note?: string; children?: ReactNode
}) {
  return (
    <div className={cx('strict-hero', words.state !== 'off' && words.state !== 'unknown' && 'on', words.state === 'locked' && 'locked')}>
      <span className="hero-icon"><Icon name={words.icon} size={20} /></span>
      <div className="col grow">
        <span aria-live="polite"><span className="t-tl">{STATUS_TITLES[words.state]}</span> <span className="t-bm">{line}</span></span>
        <span className="t-bs c-muted">{about}</span>
        {children}
      </div>
      <div className="strict-act">{note && <span className="t-bs c-muted">{note}</span>}{actions}</div>
    </div>
  )
}

/** What Strict Mode keeps you from, as it says on the phone. */
export function StrictKeeps({ list }: { list: string[] }) {
  return <FormRow label={KEEPS_TITLE}><ul className="strict-list">{list.map((l) => <li key={l}><Icon name="close" size={16} />{l}</li>)}</ul></FormRow>
}

/** Locked whenever it's on, or only at certain hours: the days, the times, and the day drawn as a bar. */
export function StrictHours({ sch, onChange }: { sch: StrictSchedule; onChange: (s: StrictSchedule, delay?: number) => void }) {
  const days = (d: boolean[]) => { if (d.some(Boolean)) onChange({ ...sch, days: d }) }
  return (
    <FormRow label="Locked" hint={sch.on ? `${spanWords(sch.from, sch.to)}. Free outside these hours.` : undefined}>
      <div className="fm-line">
        <Seg label="Only at certain hours" value={sch.on ? 'some' : 'all'} items={[{ value: 'all', label: 'Whenever it\u2019s on' }, { value: 'some', label: 'Only at certain hours' }]} onChange={(v) => onChange({ ...sch, on: v === 'some' })} />
      </div>
      {sch.on && (
        <>
          <DayPick days={sch.days} onChange={days} />
          <div className="fm-line">
            <TimeField label="From" value={sch.from} onChange={(from) => onChange({ ...sch, from }, 800)} />
            <span className="c-muted">to</span>
            <TimeField label="To" value={sch.to} onChange={(to) => onChange({ ...sch, to }, 800)} />
          </div>
          <HoursBar from={sch.from} to={sch.to} onChange={(from, to) => onChange({ ...sch, from, to })} />
        </>
      )}
    </FormRow>
  )
}
