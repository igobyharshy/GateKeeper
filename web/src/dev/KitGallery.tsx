// /dev/kit (dev server only): every phone kit component in its states, for screenshots and review.
// Not part of the production build (App.tsx only routes here when import.meta.env.DEV).
import { useState } from 'react'
import { useStore } from '../store'
import { Icon } from '../ui/Icon'
import {
  Badge, Banner, Btn, Card, Chip, Confirm, Dialog, Empty, Fab, Field, IBtn, ListGroup, ListRow, Meter, SectionHeader, Seg, Select,
  Skeleton, Switch, TopBar, useBack,
} from '../ui/kit'

export default function KitGallery() {
  const { toast } = useStore()
  const back = useBack('/settings')
  const [on, setOn] = useState(true)
  const [seg, setSeg] = useState<'day' | 'week' | 'month'>('day')
  const [chip, setChip] = useState(true)
  const [text, setText] = useState('')
  const [pick, setPick] = useState<'a' | 'b'>('a')
  const [sheet, setSheet] = useState(false)
  const [step, setStep] = useState<'main' | 'more'>('main')
  const [confirm, setConfirm] = useState(false)
  return (
    <>
      <TopBar title="Kit" back={back} actions={<IBtn icon="search" label="Search" />} />
      <Banner tone="error" icon="warn" title="Blocking is off on this phone" line="Android turned off a permission Gatekeeper needs." action={{ label: 'Turn on', run: () => toast('Turn on') }} />
      <Banner tone="active" icon="lockOpen" title="Strict Mode unlocked until 3:40 PM" action={{ label: 'Lock now', run: () => toast('Lock now') }} />
      <Banner tone="info" icon="info" title="Something to know" line="One line about it." action={{ label: 'Open', run: () => toast('Open') }} />

      <SectionHeader title="List rows" action={<Btn kind="text">See all</Btn>} />
      <ListGroup>
        <ListRow lead={<Icon name="today" />} title="One line, bare icon" trail="chev" onClick={() => toast('Row')} />
        <ListRow lead={<Icon name="phone" />} title="Two lines" sub="Supporting text that can run to a second line when it is long enough to wrap" meta="3h 2m" trail="chev" onClick={() => toast('Row')} />
        <ListRow lead={<Icon name="block" />} title="Switch only: tap the row" sub={on ? 'On' : 'Off'} onClick={() => setOn(!on)} trail={<Switch on={on} label="Example" onChange={setOn} />} />
        <ListRow title="Delete something" danger onClick={() => setConfirm(true)} />
      </ListGroup>
      <ListGroup>
        <ListRow box lead={<Icon name="block" />} title="Boxed lead" sub="40 px tile" trail="chev" href="/blocking" />
        <ListRow box lead={<Icon name="schedule" />} title="Meta and chevron" meta="Off" trail="chev" onClick={() => toast('Row')} />
      </ListGroup>

      <SectionHeader title="Cards and status" />
      <Card title="Card title" actions={<IBtn icon="moreV" label="More" />}>
        <span className="t-bm c-muted">Card body text, 16 px padding on every side.</span>
        <div className="row gap-8"><Badge>Off</Badge><Badge tone="on">On · locks at 10:00 AM</Badge><Badge tone="locked" icon="lock">Locked</Badge></div>
        <Meter label="YouTube rabbit holes" value={18} max={30} valueText="18 of 30 min" />
        <Meter label="Over the limit" value={42} max={30} valueText="42 of 30 min" sub="Blocked since 4:10 PM" />
      </Card>

      <SectionHeader title="Controls" />
      <Card>
        <Seg full value={seg} onChange={setSeg} items={[{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }]} />
        <div className="chip-row">
          <Chip kind="assist" icon="add">Assist</Chip>
          <Chip kind="filter" sel={chip} onClick={() => setChip(!chip)}>Filter</Chip>
          <Chip kind="input">Input chip</Chip>
          <Chip kind="filter">One more</Chip>
          <Chip kind="filter">And another</Chip>
        </div>
        <div className="row gap-8 wrap"><Btn>Filled</Btn><Btn kind="tonal" icon="add">Tonal</Btn><Btn kind="outlined">Outlined</Btn><Btn kind="text">Text</Btn></div>
        <div className="add-line"><Field label="Website" value={text} onChange={setText} placeholder="reddit.com or a page" /><Btn>Add</Btn></div>
        <Select value={pick} onChange={setPick} options={[{ value: 'a', label: 'First choice' }, { value: 'b', label: 'Second choice' }]} />
        <div className="row gap-16"><Switch on={on} label="On" onChange={setOn} /><Switch on={!on} label="Off" onChange={(v) => setOn(!v)} /><Switch on={false} label="Disabled" disabled onChange={() => {}} /></div>
        <div className="row gap-8 wrap">
          <Btn kind="tonal" onClick={() => toast('Figma is now in Design', { action: { label: 'Undo', run: () => toast('Undone') } })}>Snackbar with Undo</Btn>
          <Btn kind="tonal" onClick={() => { setStep('main'); setSheet(true) }}>Sheet</Btn>
          <Btn kind="tonal" onClick={() => setConfirm(true)}>Confirm</Btn>
        </div>
      </Card>

      <SectionHeader title="Loading and empty" />
      <Skeleton variant="hero" />
      <Skeleton variant="list" rows={2} />
      <Card><Empty icon="block" title="Nothing blocked yet" body="Short body text." action={<Btn icon="add">New profile</Btn>} /></Card>

      <Fab icon="add" label="New profile" onClick={() => toast('New profile')} />
      {sheet && (
        <Dialog title={step === 'main' ? 'Figma' : 'Category'} onClose={() => setSheet(false)} view={step} onBack={step === 'more' ? () => setStep('main') : undefined}>
          {step === 'main' ? (
            <ListGroup>
              <ListRow title="Category" sub="Design · Well spent" trail="chev" onClick={() => setStep('more')} />
              <ListRow title="Block" sub="Not blocked" trail="chev" onClick={() => setStep('more')} />
            </ListGroup>
          ) : (
            <ListGroup>
              <ListRow title="Design" trail={<Icon name="check" />} onClick={() => { setStep('main'); toast('Figma is now in Design', { action: { label: 'Undo', run: () => {} } }) }} />
              <ListRow title="Development" onClick={() => setStep('main')} />
            </ListGroup>
          )}
        </Dialog>
      )}
      {confirm && <Confirm title="Remove Home PC?" body="Its history goes with it. This can't be undone." confirm="Remove" danger
        alt={{ label: 'Turn off instead', run: () => toast('Turned off') }} onConfirm={() => toast('Removed')} onClose={() => setConfirm(false)} />}
    </>
  )
}
