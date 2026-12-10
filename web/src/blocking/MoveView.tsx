// Where picked rules go (owner's list 7): the other profiles as rows, then a new profile with its
// name typed in place. Shown inside the rules' sheet; Back returns to the rules.
import { useState } from 'react'
import { Icon } from '../ui/Icon'
import { Btn, Field, IBtn, useBackCloses } from '../ui/kit'

export interface MoveTarget { id: string; name: string; line: string }

export function MoveView({ count, mode, targets, onPick, onNew, onBack }: {
  count: number; mode: 'move' | 'copy'; targets: MoveTarget[]
  onPick: (id: string) => void; onNew: (name: string) => void; onBack: () => void
}) {
  const [name, setName] = useState('')
  useBackCloses(onBack)
  const what = `${count} rule${count === 1 ? '' : 's'}`
  const ok = name.trim().length > 0
  return (
    <div className="col gap-12 move-view">
      <div className="mv-head">
        <IBtn icon="back" label="Back to the rules" onClick={() => history.state?.gkSheet ? history.back() : onBack()} />
        <span className="mv-title">{mode === 'move' ? `Move ${what} to` : `Copy ${what} to`}</span>
      </div>
      {targets.length > 0 && (
        <div className="lgroup">
          {targets.map((t) => (
            <div key={t.id} className="lrow two">
              <button type="button" className="lrow-main" onClick={() => onPick(t.id)}>
                <span className="lrow-lead box"><Icon name="block" /></span>
                <span className="lrow-text"><span className="lrow-title">{t.name}</span><span className="lrow-sub">{t.line}</span></span>
              </button>
            </div>
          ))}
        </div>
      )}
      <form className="mv-new" onSubmit={(e) => { e.preventDefault(); if (ok) onNew(name.trim()) }}>
        <Field label="Or a new profile" value={name} placeholder="Its name" onChange={setName} />
        <Btn type="submit" kind="tonal" disabled={!ok}>{mode === 'move' ? 'Move' : 'Copy'}</Btn>
      </form>
    </div>
  )
}
