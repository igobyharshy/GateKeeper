import { useState } from 'react'
import { sameRule, type Rule } from '../../../../shared/rules'
import { Banner } from '../../ui/kit'
import { CategoryEditor } from '../../settings/categories/Editor'
import type { CatDraft } from '../../settings/categories/model'
import type { DevScreen, DevKit } from '../DevSettings'
import { LONG, failing } from '../fake'
import { COLORS, MANY, options, PREVIEW, ratingOf } from '../fakeCategories'

function start(state: string): CatDraft | null {
  if (state === 'gone' || state === 'loading') return null
  if (state === 'new' || state === 'empty') return { id: null, name: '', rating: 5, color: COLORS[6], parentId: null, rules: [] }
  if (state === 'inside') return { id: 'docs', name: 'Documentaries', rating: null, color: COLORS[4], parentId: 'video', rules: MANY[3].rules }
  if (state === 'long') return { id: 'long', name: LONG, rating: 7, color: COLORS[9], parentId: 'vfx', rules: [{ field: 'title', op: 'contains', value: LONG }] }
  const many: Rule[] = Array.from({ length: 12 }, (_, i) => ({ field: 'domain', op: 'equals', value: `site-number-${i + 1}.example.com` }))
  if (state === 'many') return { id: 'social', name: 'Social media', rating: 2, color: COLORS[1], parentId: null, rules: [...MANY[0].rules, ...many] }
  return { id: 'video', name: 'Video', rating: 3, color: COLORS[0], parentId: null, rules: MANY[1].rules }
}

function Editor({ state, kit }: { state: string; kit: DevKit }) {
  const [cat, setCat] = useState(() => start(state))
  const [err, setErr] = useState<string | null>(null)
  const locked = state === 'locked'
  const change = (p: Partial<CatDraft>) => {
    if (failing(state)) { setErr('Failed to fetch'); return }
    setCat((c) => (c ? { ...c, ...p, id: c.id ?? ((p.name ?? c.name).trim() ? 'created' : null) } : c))
  }
  const parent = cat?.parentId ? MANY.find((c) => c.id === cat.parentId) : undefined
  return (
    <CategoryEditor cat={cat} status={state === 'loading' ? 'loading' : state === 'gone' ? 'gone' : 'ready'} locked={locked} colors={COLORS}
      notice={locked ? <Banner tone="info" icon="lock" title="Strict Mode is on" line="Categories can’t change while Strict Mode is on." action={{ label: 'Unlock', run: () => kit.toast('Unlock (fake)') }} /> : null}
      parents={options(MANY, cat?.id ? [cat.id] : [])} others={options(MANY, cat?.id ? [cat.id] : [])}
      inherit={parent ? { name: parent.name, rating: ratingOf(MANY, parent) } : null}
      alsoIn={(r) => MANY.filter((c) => c.id !== cat?.id && c.rules.some((x) => sameRule(x, r))).map((c) => ({ id: c.id, name: c.name }))}
      preview={state === 'new' || state === 'empty' ? [] : PREVIEW} insideCount={cat?.id === 'video' ? 2 : 0}
      save={{ error: err, onRetry: () => setErr(null) }} onBack={() => kit.toast('Back')} onChange={change}
      onRemoveRule={(r) => { const before = cat!.rules; change({ rules: cat!.rules.filter((x) => x !== r) }); kit.toast(`${r.value} removed`, { label: 'Undo', run: () => change({ rules: before }) }) }}
      onMoveRule={(r, to) => { change({ rules: cat!.rules.filter((x) => x !== r) }); kit.toast(`${r.value} moved to ${MANY.find((c) => c.id === to)?.name}`) }}
      onTakeRule={(r, from) => { change({ rules: [...cat!.rules, r] }); kit.toast(`${r.value} moved here from ${MANY.find((c) => c.id === from)?.name}`) }}
      onDelete={() => kit.toast(`${cat?.name} deleted`, { label: 'Undo', run: () => kit.toast('Restored (fake)') })} />
  )
}

const screen: DevScreen = {
  title: 'A category',
  states: ['one', 'new', 'inside', 'many', 'long', 'error', 'locked', 'gone', 'loading'],
  render: (state, kit) => <Editor state={state} kit={kit} />,
}
export default screen
