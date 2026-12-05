// Export browser profiles to a file, and import them from a Gatekeeper or Dawdle Block file.
import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store'
import { host, supabase } from '../supabase'
import { useStrict } from '../strict'
import { openPath } from '../nav'
import type { BlockSet } from '../../../shared/model'
import { normalizeBlockConfig } from '../../../shared/model'
import { exportFileName, exportProfiles, mergeRules, parseImport, type ParsedImport } from '../../../shared/transfer'
import { Btn, Dialog, Field, IBtn, Select } from '../ui/kit'
import { Icon } from '../ui/Icon'

/** Files can't be picked or saved inside the Android app's web view. */
export const canTransfer = () => host() !== 'android'

export function downloadProfiles(sets: BlockSet[], name: string) {
  const blob = new Blob([JSON.stringify(exportProfiles(sets), null, 2)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = exportFileName(name)
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}

export function ExportButton({ set }: { set: BlockSet }) {
  if (!canTransfer()) return null
  return <IBtn icon="download" label="Export to a file" onClick={() => downloadProfiles([set], set.name)} />
}

const NEW = '__new__'

/** "Import" on the Blocking page: pick a file, then add it as a new profile or into an existing one. */
export function ImportButton({ kind = 'tonal', asMenuItem }: { kind?: 'tonal' | 'text' | 'outlined'; asMenuItem?: boolean }) {
  const input = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<{ name: string; data: ParsedImport } | null>(null)
  const { toast } = useStore()
  if (!canTransfer()) return null
  const pick = async (f: File | undefined) => {
    if (!f) return
    try {
      setFile({ name: f.name, data: parseImport(await f.text()) })
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e))
    }
    if (input.current) input.current.value = ''
  }
  return (
    <>
      <input ref={input} type="file" accept=".json,application/json" hidden onChange={(e) => pick(e.target.files?.[0])} />
      {asMenuItem
        ? <button type="button" className="menu-item" onClick={() => input.current?.click()}><Icon name="upload" />Import from a file</button>
        : <Btn kind={kind} icon="upload" onClick={() => input.current?.click()}>Import</Btn>}
      {file && <ImportDialog fileName={file.name} data={file.data} onClose={() => setFile(null)} />}
    </>
  )
}

function ImportDialog({ fileName, data, onClose }: { fileName: string; data: ParsedImport; onClose: () => void }) {
  const { blockSets, blockSetsChanged, toast } = useStore()
  const { locked } = useStrict()
  const nav = useNavigate()
  const [target, setTarget] = useState<string>(NEW)
  const single = data.profiles.length === 1
  const [name, setName] = useState(single ? data.profiles[0].name : '')
  const [busy, setBusy] = useState(false)
  const block = data.profiles.flatMap((p) => p.config.block)
  const allow = data.profiles.flatMap((p) => p.config.allow)
  const into = blockSets.find((b) => b.id === target)
  // While Strict Mode is locked, an existing profile can gain blocks but not exceptions.
  const dropAllow = !!into && locked && allow.length > 0
  const preview = into ? mergeRules(normalizeBlockConfig(into.config), { block, allow: dropAllow ? [] : allow }) : null

  const run = async () => {
    setBusy(true)
    try {
      if (!into) {
        const base = blockSets.reduce((m, b) => Math.max(m, b.position ?? 0), -1) + 1
        const rows = data.profiles.map((p, i) => ({ name: (single ? name.trim() : p.name) || p.name, enabled: p.enabled, position: base + i, config: p.config }))
        const res = await supabase.from('block_sets').insert(rows).select('id')
        if (res.error) throw new Error(res.error.message)
        await blockSetsChanged()
        const n = block.length + allow.length
        toast(single ? `Imported “${rows[0].name}” with ${n} rule${n === 1 ? '' : 's'}.` : `Imported ${rows.length} profiles.`)
        onClose()
        if (single && res.data?.[0]) openPath(nav, `/blocking/browser/${(res.data[0] as { id: string }).id}`)
      } else {
        // Read it fresh so an edit made elsewhere isn't overwritten.
        const fresh = await supabase.from('block_sets').select('config').eq('id', into.id).single()
        if (fresh.error) throw new Error(fresh.error.message)
        const m = mergeRules(normalizeBlockConfig(fresh.data.config), { block, allow: dropAllow ? [] : allow })
        if (m.addedBlock + m.addedAllow > 0) {
          const res = await supabase.from('block_sets').update({ config: m.config }).eq('id', into.id)
          if (res.error) throw new Error(/strict/i.test(res.error.message) ? 'Strict Mode is locked, so that can’t change. Unlock it first.' : res.error.message)
          await blockSetsChanged()
        }
        const had = block.length + (dropAllow ? 0 : allow.length) - m.addedBlock - m.addedAllow
        toast(`Added ${m.addedBlock + m.addedAllow} rule${m.addedBlock + m.addedAllow === 1 ? '' : 's'} to ${into.name}${had ? ` (${had} already there)` : ''}.`)
        onClose()
        openPath(nav, `/blocking/browser/${into.id}`)
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e))
      setBusy(false)
    }
  }

  const options = [
    { value: NEW, label: single ? 'A new profile' : `${data.profiles.length} new profiles` },
    ...blockSets.map((b) => ({ value: b.id, label: b.name })),
  ]
  return (
    <Dialog title="Import browser profiles" onClose={onClose} width={480}
      actions={<><Btn kind="text" onClick={onClose}>Cancel</Btn><Btn icon="check" disabled={busy || (!!preview && preview.addedBlock + preview.addedAllow === 0)} onClick={run}>{busy ? 'Importing…' : 'Import'}</Btn></>}>
      <div className="row gap-12">
        <span className="lead-icon"><Icon name="upload" /></span>
        <span className="col" style={{ minWidth: 0 }}>
          <span className="t-bl ellipsis">{fileName}</span>
          <span className="t-bs c-muted">{data.source === 'dawdle' ? 'Dawdle Block save file' : 'Gatekeeper export'} · {block.length} blocked · {allow.length} allowed</span>
        </span>
      </div>
      {!single && (
        <div className="rows flat">
          {data.profiles.map((p, i) => (
            <div key={i} className="r"><Icon name="web" size={18} className="c-muted" /><span className="text"><span className="t-bm ellipsis">{p.name}</span></span><span className="t-bs c-muted">{p.config.block.length} blocked · {p.config.allow.length} allowed</span></div>
          ))}
        </div>
      )}
      <label className="col gap-4"><span className="t-bs c-muted">Add to</span><Select value={target} onChange={setTarget} options={options} /></label>
      {!into && single && <Field label="Name" value={name} onChange={setName} />}
      <span className="t-bs c-muted">
        {into
          ? preview!.addedBlock + preview!.addedAllow === 0
            ? `Everything in this file is already in ${into.name}.`
            : `Adds ${preview!.addedBlock} blocked${preview!.addedAllow ? ` and ${preview!.addedAllow} allowed` : ''} to ${into.name}. Its schedule and allowance stay as they are.`
          : data.source === 'dawdle'
            ? 'Keeps the block set’s days, hours and daily allowance. YouTube channels match by their channel ID, or by name when YouTube doesn’t show the ID.'
            : 'Keeps each profile’s days, hours and daily allowance.'}
      </span>
      {dropAllow && <span className="t-bs c-muted"><Icon name="lock" size={14} style={{ verticalAlign: -2 }} /> Strict Mode is locked, so the {allow.length} allowed {allow.length === 1 ? 'rule is' : 'rules are'} left out.</span>}
      {data.skipped.length > 0 && <span className="t-bs c-muted">Left out (Gatekeeper can’t match these): {data.skipped.slice(0, 5).join(', ')}{data.skipped.length > 5 ? ` and ${data.skipped.length - 5} more` : ''}.</span>}
    </Dialog>
  )
}
