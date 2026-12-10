import { useState } from 'react'
import { Banner } from '../../ui/kit'
import { CategoryList } from '../../settings/categories/List'
import type { TestResult } from '../../settings/categories/model'
import type { DevScreen, DevKit } from '../DevSettings'
import { failing } from '../fake'
import { catsFor, rows, type FakeCat } from '../fakeCategories'

function test(cats: FakeCat[], q: string): TestResult {
  const hits = cats.filter((c) => c.rules.some((r) => q.toLowerCase().includes(r.value.toLowerCase()) || r.value.toLowerCase().includes(q.toLowerCase())))
  if (!hits.length) return { winner: null, others: [] }
  const [w, ...rest] = hits
  return { winner: { path: w.name, rule: `Site contains “${w.rules[0].value}”`, feeling: 'Bad', color: w.color }, others: rest.map((o) => ({ path: o.name, rule: `Site contains “${o.rules[0].value}”`, why: `${w.name} is listed first` })) }
}

function List({ state, kit }: { state: string; kit: DevKit }) {
  const [cats, setCats] = useState(() => catsFor(state))
  const [err, setErr] = useState<string | null>(null)
  const move = (id: string, dir: -1 | 1) => {
    if (failing(state)) { setErr('Failed to fetch'); return }
    const c = cats.find((x) => x.id === id)!
    const sib = cats.filter((x) => x.parentId === c.parentId)
    const a = cats.indexOf(c), b = cats.indexOf(sib[sib.indexOf(c) + dir])
    const n = [...cats]; [n[a], n[b]] = [n[b], n[a]]; setCats(n)
  }
  const locked = state === 'locked'
  return (
    <CategoryList rows={rows(cats)} loading={state === 'loading'} locked={locked} save={{ error: err, onRetry: () => setErr(null) }}
      notice={locked ? <Banner tone="info" icon="lock" title="Strict Mode is on" line="Categories can’t change while Strict Mode is on." action={{ label: 'Unlock', run: () => kit.toast('Unlock (fake)') }} /> : null}
      notSorted={{ seconds: state === 'one' ? 0 : 18300, feeling: 'Neutral' }}
      onOpen={(id) => kit.toast(`Opens ${id}`)} onNotSorted={() => kit.toast('Opens Not sorted')} onNew={() => kit.toast('Opens New category')}
      onMove={move} test={(q) => test(cats, q)} onBack={() => kit.toast('Back')} />
  )
}

const screen: DevScreen = {
  title: 'Categories',
  states: ['many', 'empty', 'one', 'long', 'error', 'locked', 'loading'],
  render: (state, kit) => <List state={state} kit={kit} />,
}
export default screen
