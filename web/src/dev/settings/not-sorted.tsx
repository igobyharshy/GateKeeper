import { useState } from 'react'
import { Banner } from '../../ui/kit'
import { NotSortedList } from '../../settings/categories/NotSorted'
import type { ItemRow } from '../../settings/categories/model'
import type { DevScreen, DevKit } from '../DevSettings'
import { LONG, failing } from '../fake'
import { MANY, options, UNSORTED } from '../fakeCategories'

function start(state: string): ItemRow[] | null {
  if (state === 'loading') return null
  if (state === 'empty') return []
  if (state === 'one') return [UNSORTED[0]]
  if (state === 'long') return [{ ...UNSORTED[0], label: LONG, sub: `${LONG}.exe` }, ...UNSORTED.slice(1)]
  if (state === 'many') return Array.from({ length: 6 }, (_, i) => UNSORTED.map((u) => ({ ...u, key: `${u.key}${i}`, seconds: u.seconds - i * 60 }))).flat()
  return UNSORTED
}

function NotSorted({ state, kit }: { state: string; kit: DevKit }) {
  const [items, setItems] = useState(() => start(state))
  const [rating, setRating] = useState(5)
  const [err, setErr] = useState<string | null>(null)
  const locked = state === 'locked'
  return (
    <NotSortedList rating={rating} items={items} more={state === 'many' ? 12 : 0} categories={options(MANY)} locked={locked}
      notice={locked ? <Banner tone="info" icon="lock" title="Strict Mode is on" line="Categories can’t change while Strict Mode is on." action={{ label: 'Unlock', run: () => kit.toast('Unlock (fake)') }} /> : null}
      save={{ error: err, onRetry: () => setErr(null) }} onBack={() => kit.toast('Back')}
      onRate={(v) => (failing(state) ? setErr('Failed to fetch') : setRating(v))}
      onAssign={(it, id) => {
        if (failing(state)) { setErr('Failed to fetch'); return }
        if (id === 'new') { kit.toast(`Opens New category with ${it.label}`); return }
        const before = items
        setItems((l) => l?.filter((x) => x.key !== it.key) ?? l)
        kit.toast(`${it.label} → ${MANY.find((c) => c.id === id)?.name}`, { label: 'Undo', run: () => setItems(before) })
      }} />
  )
}

const screen: DevScreen = {
  title: 'Not sorted',
  states: ['one', 'empty', 'many', 'long', 'error', 'locked', 'loading', 'five'],
  render: (state, kit) => <NotSorted state={state} kit={kit} />,
}
export default screen
