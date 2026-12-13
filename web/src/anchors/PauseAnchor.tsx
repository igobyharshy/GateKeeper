// The Instead card on the 10-second profile pause (PauseScreen.tsx): only anchors that keep you on
// the screen (no links or apps, which would leave it), no feelings and nothing logged: the pause
// isn't a block. Nothing when the plan isn't set up, or in a browser.
import { useState } from 'react'
import { isSetUp, pickOrder, STAY_KINDS } from '../../../shared/anchors'
import { useAnchorSource } from './source'
import { InsteadCard } from './InsteadCard'

const DAY = 86_400_000

export function PauseAnchor() {
  const src = useAnchorSource()
  // Read once, before the first paint: the pause never changes under the person's eyes.
  const [order] = useState(() => {
    const plan = src.plan()
    if (!plan || !isSetUp(plan)) return []
    const now = Date.now()
    return pickOrder(plan, { now: new Date(now), journal: src.journal(now - 30 * DAY), kinds: STAY_KINDS })
  })
  if (!order.length) return null
  return <InsteadCard order={order} className="pause-anchor" />
}
