// What you can do to whole profiles (on, off, archive, restore, duplicate, delete), with the phone's rules:
// loosening something that protects you waits for the 10-second pause (pauseNeeded, set in Settings →
// Blocking), tightening never waits, and every removal can be undone. Shared by the phone's Blocking page
// and the computer's, so the two can't drift apart.
import { useState, type ReactNode } from 'react'
import { useStore } from '../store'
import { supabase } from '../supabase'
import { useLock } from '../strict'
import { archivePatch, copyName, isArchived, pauseNeeded, restorePatch } from '../../../shared/profiles'
import type { BlockSet } from '../../../shared/model'
import { PauseScreen } from './PauseScreen'
import { usePauseSetting } from './prefs'
import { Confirm } from '../ui/kit'

/** Plain words for a failed write. */
export function saveError(message: string): string {
  return /strict/i.test(message) ? 'Strict Mode is locked, so that can’t change until you unlock it.' : 'Couldn’t save. Check your connection and try again.'
}

export const nameOf = (list: BlockSet[]) => (list.length === 1 ? list[0].name : `${list.length} profiles`)

export const PAUSE_OFF = 'A short pause before turning this off.'
export const PAUSE_ARCHIVE = 'A short pause before you put this away.'
export const PAUSE_DELETE = 'A short pause before you delete this.'

interface Pause { title: string; line: string; run: () => void }

export function useProfileActions() {
  const { blockSets, blockSetsChanged, toast } = useStore()
  const { locked } = useLock()
  const pauseSetting = usePauseSetting()
  const [pause, setPause] = useState<Pause | null>(null)
  const [confirmDel, setConfirmDel] = useState<BlockSet[] | null>(null)

  const needPause = (list: BlockSet[]) => list.some((b) => pauseNeeded(b, { locked, pauseOff: !pauseSetting.on }))
  /** Runs [run] now, or after the pause when [list] holds something that protects you. */
  const gate = (list: BlockSet[], line: string, run: () => void) => (needPause(list) ? setPause({ title: nameOf(list), line, run }) : run())
  /** The pause for something that isn't a profile (adult content): only when the pause is on and nothing is locked. */
  const pauseFor = (title: string, line: string, run: () => void) => (pauseSetting.on && !locked ? setPause({ title, line, run }) : run())

  const update = async (b: BlockSet, row: Partial<BlockSet>) => {
    const r = await supabase.from('block_sets').update(row).eq('id', b.id)
    if (r.error) { toast(saveError(r.error.message)); return false }
    return true
  }
  const setOn = async (list: BlockSet[], on: boolean, undo = true) => {
    const ok = (await Promise.all(list.map((b) => update(b, { enabled: on })))).every(Boolean)
    await blockSetsChanged()
    if (ok && !on && undo) toast(`${nameOf(list)} ${list.length === 1 ? 'is' : 'are'} off`, { action: { label: 'Undo', run: () => void setOn(list, true, false) } })
  }
  const archive = async (list: BlockSet[]) => {
    const ok = (await Promise.all(list.map((b) => update(b, archivePatch(b))))).every(Boolean)
    await blockSetsChanged()
    if (ok) toast(`Archived ${nameOf(list)}`, { action: { label: 'Undo', run: () => void restore(list.map((b) => ({ ...b, ...archivePatch(b) })), false) } })
  }
  const restore = async (list: BlockSet[], say = true) => {
    const ok = (await Promise.all(list.map((b) => update(b, restorePatch(b))))).every(Boolean)
    await blockSetsChanged()
    if (ok && say) toast(`Restored ${nameOf(list)}`)
  }
  const remove = async (list: BlockSet[]) => {
    const r = await supabase.from('block_sets').delete().in('id', list.map((b) => b.id))
    if (r.error) { toast(saveError(r.error.message)); return }
    await blockSetsChanged()
    toast(`Deleted ${nameOf(list)}`, {
      action: {
        label: 'Undo',
        run: async () => {
          const back = await supabase.from('block_sets').insert(list.map(({ id, name, enabled, position, config }) => ({ id, name, enabled, position, config })))
          if (back.error) toast(saveError(back.error.message))
          await blockSetsChanged()
        },
      },
    })
  }
  const duplicate = async (list: BlockSet[]) => {
    const names = blockSets.map((b) => b.name)
    let pos = Math.max(0, ...blockSets.map((b) => b.position)) + 1
    const rows = list.map((b) => {
      const { archived: _a, ...config } = b.config
      const name = copyName(b.name, names)
      names.push(name)
      return { name, enabled: false, position: pos++, config }
    })
    const r = await supabase.from('block_sets').insert(rows)
    if (r.error) { toast(saveError(r.error.message)); return }
    await blockSetsChanged()
    toast(list.length === 1 ? `Made ${rows[0].name}. It’s off for now.` : `Made ${rows.length} copies. They’re off for now.`)
  }

  /** Turning off waits; turning on never does. */
  const toggle = (b: BlockSet, on: boolean) => (on ? void setOn([b], true) : gate([b], PAUSE_OFF, () => void setOn([b], false)))
  const askArchive = (list: BlockSet[]) => gate(list, PAUSE_ARCHIVE, () => void archive(list))
  /** Active profiles wait for the pause first; archived ones go straight to the confirm. */
  const askDelete = (list: BlockSet[]) => (list.every(isArchived) ? setConfirmDel(list) : gate(list, PAUSE_DELETE, () => setConfirmDel(list)))

  /** The pause and the delete confirm, wherever the page puts its overlays. */
  const overlays: ReactNode = (
    <>
      {pause && <PauseScreen title={pause.title} line={pause.line} onCancel={() => setPause(null)} onContinue={() => { const p = pause; setPause(null); p.run() }} />}
      {confirmDel && (
        <Confirm title={`Delete ${nameOf(confirmDel)}?`} danger confirm="Delete"
          body={confirmDel.length === 1 ? `Its ${confirmDel[0].config.block.length} rule${confirmDel[0].config.block.length === 1 ? ' goes' : 's go'} too, on every device.` : 'Their rules go too, on every device.'}
          alt={confirmDel.some((b) => !isArchived(b)) ? { label: 'Archive instead', run: () => void archive(confirmDel.filter((b) => !isArchived(b))) } : undefined}
          onConfirm={() => void remove(confirmDel)} onClose={() => setConfirmDel(null)} />
      )}
    </>
  )

  return { locked, pauseSetting, gate, pauseFor, setOn, archive, restore, remove, duplicate, toggle, askArchive, askDelete, setConfirmDel, overlays }
}
