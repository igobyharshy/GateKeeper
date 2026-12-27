// Profile helpers shared by the Blocking page and the profile editor (pages/ProfileEditor.tsx).
import { useEffect, useRef, useState } from 'react'
import { clock12 } from '../strict'
import type { BlockSetConfig } from '../../../shared/model'
import { Icon } from '../ui/Icon'
import { Btn, Dialog, Field, cx, useEsc } from '../ui/kit'

/** "30 Reels, 100 posts a day", or "80 Reels and posts a day" while counted together, or null. */
export function scrolledLine(c: BlockSetConfig): string | null {
  const s = c.phone?.scrolls ?? 0, r = c.phone?.reels ?? 0, p = c.phone?.posts ?? 0
  if (s) return `${s} Reels and posts a day`
  if (!r && !p) return null
  return `${[r ? `${r} Reels` : null, p ? `${p} posts` : null].filter(Boolean).join(', ')} a day`
}

export function summary(c: BlockSetConfig): string {
  const parts: string[] = []
  const counted = scrolledLine(c)
  parts.push(c.allowanceMinutes > 0 ? `${c.allowanceMinutes} min a day, then blocked` : counted ? `${counted}, then blocked` : 'Always blocked')
  if (c.allowanceMinutes > 0 && counted) parts.push(counted)
  const allDays = c.days.every(Boolean)
  const weekdays = c.days.slice(0, 5).every(Boolean) && !c.days[5] && !c.days[6]
  parts.push(allDays ? 'every day' : weekdays ? 'weekdays' : `${c.days.filter(Boolean).length} days a week`)
  if (c.from !== c.to) parts.push(`${clock12(c.from)}–${clock12(c.to)}`)
  return parts.join(' · ')
}

/** "30 min a day · weekdays · 9 AM–6 PM", or "Always" when nothing narrows it. */
export function shortSummary(c: BlockSetConfig): string {
  const counted = scrolledLine(c)
  const parts: string[] = [c.allowanceMinutes > 0 ? `${c.allowanceMinutes} min a day` : counted ?? 'Always']
  if (c.allowanceMinutes > 0 && counted) parts.push(counted)
  const weekdays = c.days.slice(0, 5).every(Boolean) && !c.days[5] && !c.days[6]
  if (!c.days.every(Boolean)) parts.push(weekdays ? 'weekdays' : `${c.days.filter(Boolean).length} days a week`)
  if (c.from !== c.to) parts.push(`${clock12(c.from)}–${clock12(c.to)}`)
  return parts.join(' · ')
}

/** "Move to…" for picked rules: another profile or a new one; Copy keeps them here too (the only choice while Strict Mode is locked). */
export function MoveMenu({ others, canMove, onPick }: { others: { id: string; name: string; config: BlockSetConfig }[]; canMove: boolean; onPick: (target: string, copy: boolean) => void }) {
  const [open, setOpen] = useState(false)
  const [copy, setCopy] = useState(!canMove)
  const box = useRef<HTMLDivElement>(null)
  useEsc(() => setOpen(false), open)
  useEffect(() => {
    if (!open) return
    const out = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', out, true)
    return () => document.removeEventListener('pointerdown', out, true)
  }, [open])
  const go = (t: string) => { setOpen(false); onPick(t, copy || !canMove) }
  return (
    <div className="pop-wrap" ref={box}>
      <Btn kind="tonal" icon={copy ? 'copy' : 'move'} onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="menu">{copy ? 'Copy to…' : 'Move to…'}</Btn>
      {open && (
        <div className="menu" role="menu">
          <div className="move-mode">
            <button type="button" className={cx('state', !copy && 'on')} disabled={!canMove} title={canMove ? undefined : 'Strict Mode is on: rules can be copied, not taken out'} onClick={() => setCopy(false)}><Icon name="move" size={18} />Move</button>
            <button type="button" className={cx('state', copy && 'on')} onClick={() => setCopy(true)}><Icon name="copy" size={18} />Copy</button>
          </div>
          <span className="menu-label">{copy ? 'Copy to' : 'Move to'}</span>
          {others.map((b) => (
            <button key={b.id} type="button" role="menuitem" className="menu-item two" onClick={() => go(b.id)}>
              <Icon name="web" />
              <span className="text"><span className="ellipsis">{b.name}</span><span className="t-bs c-muted ellipsis">{b.config.block.length} rule{b.config.block.length === 1 ? "" : "s"} · {summary(b.config)}</span></span>
            </button>
          ))}
          <button type="button" role="menuitem" className="menu-item two" onClick={() => go('new')}>
            <Icon name="add" />
            <span className="text"><span>New profile…</span><span className="t-bs c-muted">With its own days, hours and allowance</span></span>
          </button>
        </div>
      )}
    </div>
  )
}

export function NewProfileDialog({ count, copy, onClose, onCreate }: { count: number; copy: boolean; onClose: () => void; onCreate: (name: string) => void }) {
  const [n, setN] = useState('')
  const ok = n.trim().length > 0
  return (
    <Dialog title="New browser profile" onClose={onClose}
      actions={<><Btn kind="text" onClick={onClose}>Cancel</Btn><Btn icon={copy ? 'copy' : 'move'} disabled={!ok} onClick={() => onCreate(n.trim())}>{copy ? 'Copy' : 'Move'} {count} rule{count === 1 ? '' : 's'}</Btn></>}>
      <span className="t-bm c-muted">The new profile starts blocked all day, every day. You can change that right after.</span>
      <Field label="Name" value={n} autoFocus placeholder="Reddit at night, Work hours…" onChange={setN} onKeyDown={(e) => e.key === 'Enter' && ok && onCreate(n.trim())} style={{ ['--label-bg' as string]: 'var(--surface-high)' }} />
    </Dialog>
  )
}

