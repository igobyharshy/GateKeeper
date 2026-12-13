// "When you were blocked" this week, for the Dashboard. Self-contained: it reads this phone's plan and
// journal through the app's bridge and shows nothing in a browser, on a computer, before the plan is
// set up, or in a week without blocks. The Dashboard session places it (this feature doesn't edit
// Dashboard pages): <AnchorWeekCard />, after the day's charts on the phone layout only.
import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { feelingLabel, isSetUp, summarize, weekStart } from '../../../shared/anchors'
import { Btn, Card } from '../ui/kit'
import { useAnchorSource, useHere, useJournal } from './source'
import { JOURNAL_PATH } from './paths'
import '../styles/anchors.css'

export function AnchorWeekCard() {
  return useHere() ? <Live /> : null
}

function Live() {
  const src = useAnchorSource()
  const nav = useNavigate()
  const since = useMemo(() => weekStart(new Date()), [])
  const { entries } = useJournal(since)
  const plan = useMemo(() => src.plan(), [src, entries]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!plan || !isSetUp(plan) || !entries.length) return null
  const sum = summarize(entries, since, Date.now() + 1)
  const top = sum.feelings[0]
  return (
    <Card className="an-week" title="When you were blocked" actions={<Btn kind="text" onClick={() => nav(JOURNAL_PATH)}>Journal</Btn>}>
      <p className="big">
        {sum.blocks} {sum.blocks === 1 ? 'block' : 'blocks'} this week.
        {sum.chose > 0 && ` You chose something else ${sum.chose === 1 ? 'once' : `${sum.chose} times`}.`}
      </p>
      {top && <p>Most often: {feelingLabel(plan, top.id).toLowerCase()}.</p>}
    </Card>
  )
}
