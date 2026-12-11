// Who gets a Strict Mode unlock ask. Everyone is ticked until you untick someone; at least one
// stays ticked (an ask nobody gets can never be answered). Saved as [] when it's everyone, so a
// partner added later is asked too.
import { useEffect, useState } from 'react'
import { supabase } from '../supabase'
import { Icon } from '../ui/Icon'
import { cx } from '../ui/kit'

export interface PartnerChoice { id: string; name: string }

/** The account's partners, one per person (null while loading). */
export function useStrictPartners(): PartnerChoice[] | null {
  const [list, setList] = useState<PartnerChoice[] | null>(null)
  useEffect(() => {
    let live = true
    void supabase.rpc('strict_partners').then(({ data }) => { if (live) setList((data as PartnerChoice[] | null) ?? []) })
    return () => { live = false }
  }, [])
  return list
}

/** Ticked ids: [] / missing means everyone. */
export function chosenOf(list: PartnerChoice[], chosen?: string[]): Set<string> {
  const known = (chosen ?? []).filter((id) => list.some((p) => p.id === id))
  return new Set(known.length ? known : list.map((p) => p.id))
}

/** "Alex", "Alex and Sam", "3 partners", "every partner". */
export function askedLine(list: PartnerChoice[], chosen?: string[]): string {
  const set = chosenOf(list, chosen)
  if (list.length > 1 && set.size === list.length) return 'Asks every partner'
  const names = list.filter((p) => set.has(p.id)).map((p) => p.name)
  return `Asks ${names.length <= 2 ? names.join(' and ') : `${names.length} partners`}`
}

export function PartnerPick({ list, chosen, onChange, disabled, labelledBy }: {
  list: PartnerChoice[]; chosen?: string[]; onChange: (ids: string[]) => void; disabled?: boolean; labelledBy?: string
}) {
  const set = chosenOf(list, chosen)
  const toggle = (id: string) => {
    const next = new Set(set)
    if (next.has(id)) next.delete(id); else next.add(id)
    if (!next.size) return
    onChange(next.size === list.length ? [] : list.filter((p) => next.has(p.id)).map((p) => p.id))
  }
  return (
    <div className="spk" role="group" aria-labelledby={labelledBy}>
      {list.map((p) => {
        const on = set.has(p.id)
        const last = on && set.size === 1
        return (
          <button key={p.id} type="button" role="checkbox" aria-checked={on} disabled={disabled || last} className={cx('spk-row', on && 'on')} onClick={() => toggle(p.id)}>
            <span className="spk-face" aria-hidden>{p.name.trim().charAt(0).toUpperCase() || '?'}</span>
            <span className="spk-name">{p.name}</span>
            <Icon name={on ? 'checkBox' : 'checkBoxOff'} className="spk-box" />
          </button>
        )
      })}
    </div>
  )
}
