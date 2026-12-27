// Apps on your computers (as the Windows app recorded them), and the two things you can do with
// one from the dashboard: count it in the background, and block it with a profile.
import { useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store'
import { saveError } from '../blocking/useProfileActions'
import { supabase } from '../supabase'
import { addKey, todayKey, useDays } from '../data'
import { DEFAULT_BLOCK_CONFIG, type BackgroundApp, type BackgroundWhen, type BlockSet, type BlockSetConfig } from '../../../shared/model'
import { sameRule, type Rule } from '../../../shared/rules'
import { browserOfWindow, fmtDuration, machineOf } from '../../../shared/stats'
import { AppMark } from '../ui/AppMark'
import { Icon } from '../ui/Icon'
import { Dialog, Field, cx } from '../ui/kit'
import { MoreMenu } from '../ui/Menu'
import { useQuickBlocks } from '../blocking/QuickBlocks'
import { rememberName, seenNames } from './appNames'
import { quickKind } from '../../../shared/quickBlocks'

export interface ComputerApp { app: string; name: string; seconds: number }

/** Apps seen on your Windows computers in the last two weeks, most used first. Browsers are left out. */
export function useComputerApps(): { apps: ComputerApp[]; loading: boolean } {
  const { settings, deviceMap } = useStore()
  const today = todayKey(settings?.day_start_minute ?? 0)
  const { days, loading } = useDays(addKey(today, -13), addKey(today, 1))
  const apps = useMemo(() => {
    const m = new Map<string, ComputerApp>()
    for (const d of days) for (const r of d.rows) {
      if ((r.source !== 'window' && r.source !== 'background') || browserOfWindow(r.app) || ['unknown', 'explorer.exe', 'gatekeeper.exe', 'lockapp.exe'].includes(r.app.toLowerCase())) continue
      if (deviceMap.get(machineOf(r.device_id, deviceMap))?.kind !== 'windows') continue
      const k = r.app.toLowerCase()
      const a = m.get(k) ?? { app: k, name: r.app_name || k, seconds: 0 }
      a.seconds += Number(r.seconds) || 0
      m.set(k, a)
    }
    const list = [...m.values()].sort((a, b) => b.seconds - a.seconds)
    remember(list)
    return list
  }, [days, deviceMap])
  return { apps, loading }
}

/** Apps on your Android phones (as each phone reported them), most used in the last two weeks first. */
export function usePhoneApps(): { apps: ComputerApp[]; loading: boolean } {
  const { settings, devices, deviceMap } = useStore()
  const today = todayKey(settings?.day_start_minute ?? 0)
  const { days, loading } = useDays(addKey(today, -13), addKey(today, 1))
  const apps = useMemo(() => {
    const m = new Map<string, ComputerApp>()
    for (const d of devices) if (d.kind === 'android') for (const a of d.meta?.apps ?? []) m.set(a.pkg, { app: a.pkg, name: a.label, seconds: 0 })
    for (const d of days) for (const r of d.rows) {
      if (deviceMap.get(r.device_id)?.kind !== 'android') continue
      const a = m.get(r.app) ?? { app: r.app, name: r.app_name || r.app, seconds: 0 }
      a.seconds += Number(r.seconds) || 0
      m.set(r.app, a)
    }
    const list = [...m.values()].sort((a, b) => b.seconds - a.seconds || a.name.localeCompare(b.name))
    remember(list)
    return list
  }, [days, devices, deviceMap])
  return { apps, loading }
}

/**
 * An app's name for a rule that only holds its id (com.instagram.android, code.exe): what a phone
 * reported for it, else what the Windows app recorded once the app lists were read this session.
 */
export function useAppName(): (app: string) => string | undefined {
  const { devices } = useStore()
  const phone = useMemo(() => {
    const m = new Map<string, string>()
    for (const d of devices) if (d.kind === 'android') for (const a of d.meta?.apps ?? []) m.set(a.pkg.toLowerCase(), a.label)
    return m
  }, [devices])
  return (app: string) => phone.get(app.toLowerCase()) ?? seenNames.get(app.toLowerCase())
}
const remember = (apps: ComputerApp[]) => { for (const a of apps) rememberName(a.app, a.name) }

/** Which apps to offer first: the device you're on. */
export function appKinds(hasPc: boolean, hasPhone: boolean): ('pc' | 'phone')[] {
  const k: ('pc' | 'phone')[] = []
  if (hasPc) k.push('pc')
  if (hasPhone) k.push('phone')
  return window.GatekeeperAndroid ? k.reverse() : k
}

/** A searchable list of apps to pick from (PC or phone), placed right in the page. */
export function AppChooser({ onPick, exclude, kinds = ['pc'], height = 380, lead }: {
  onPick: (a: ComputerApp, kind: 'pc' | 'phone') => void; exclude?: Set<string>; kinds?: ('pc' | 'phone')[]; height?: number
  /** Something to put at the start of the search line (a page's own picker). */
  lead?: ReactNode
}) {
  const [kind, setKind] = useState(kinds[0] ?? 'pc')
  const pc = useComputerApps()
  const phone = usePhoneApps()
  const { apps, loading } = kind === 'phone' ? phone : pc
  const [q, setQ] = useState('')
  const needle = q.trim().toLowerCase()
  const list = apps.filter((a) => !exclude?.has(a.app.toLowerCase()) && (!needle || a.name.toLowerCase().includes(needle) || a.app.toLowerCase().includes(needle)))
  return (
    <div className="col gap-8 app-chooser">
      <div className="row gap-8">
        {lead}
        {kinds.length > 1 && (
          <span className="mini-seg" role="radiogroup">
            {kinds.map((k) => <button key={k} type="button" role="radio" aria-checked={kind === k} className={cx('state', kind === k && 'on')} onClick={() => setKind(k)}>{k === 'phone' ? 'Phone' : 'PC'}</button>)}
          </span>
        )}
        <Field value={q} onChange={setQ} placeholder={`Search ${kind === 'phone' ? 'phone' : 'PC'} apps`} sm style={{ flex: 1 }} />
      </div>
      <div className="sort-list" style={{ maxHeight: height }}>
        {loading && !apps.length && <span className="t-bm c-muted" style={{ padding: 12 }}>Loading…</span>}
        {!loading && !list.length && <span className="t-bm c-muted" style={{ padding: 12 }}>{apps.length ? 'No match.' : kind === 'phone' ? 'Open Gatekeeper on your phone once to list its apps.' : 'No apps recorded on a Windows computer yet.'}</span>}
        {list.slice(0, 150).map((a) => (
          <button key={a.app} type="button" className="sort-row state" onClick={() => onPick(a, kind)}>
            <AppMark label={a.name} app={a.app} size={28} />
            <span className="col grow" style={{ minWidth: 0 }}><span className="ellipsis">{a.name}</span><span className="t-bs c-faint ellipsis">{a.app}</span></span>
            {a.seconds > 0 && <span className="t-bs c-muted t-num">{fmtDuration(a.seconds)}</span>}
            <Icon name="add" size={18} className="c-muted" />
          </button>
        ))}
      </div>
    </div>
  )
}

/** Pick one app in a dialog (a sheet on phones). */
export function AppPicker({ title, onPick, onClose, exclude, kinds = ['pc'] }: {
  title: string; onPick: (a: ComputerApp, kind: 'pc' | 'phone') => void; onClose: () => void; exclude?: Set<string>; kinds?: ('pc' | 'phone')[]
}) {
  return (
    <Dialog title={title} onClose={onClose} width={480} close>
      <AppChooser onPick={onPick} exclude={exclude} kinds={kinds} />
    </Dialog>
  )
}

/** Saves the background apps and tells the Windows app (and the extension) in this window right away. */
export function useBackgroundApps(): [BackgroundApp[], (next: BackgroundApp[]) => Promise<void>] {
  const { settings, saveSettings } = useStore()
  const list = settings?.tracking?.background ?? []
  const save = async (next: BackgroundApp[]) => {
    await saveSettings({ tracking: { ...(settings?.tracking ?? {}), background: next } })
    window.postMessage({ type: 'gatekeeper:block-sets-changed' }, location.origin)
  }
  return [list, save]
}

/** "In the background: Off · Visible · Running" for one app. */
export function BackgroundChoice({ app, name }: { app: string; name: string }) {
  const [list, save] = useBackgroundApps()
  const cur = list.find((b) => b.app === app.toLowerCase())?.when ?? 'off'
  const set = (when: BackgroundWhen | 'off') => {
    const rest = list.filter((b) => b.app !== app.toLowerCase())
    void save(when === 'off' ? rest : [...rest, { app: app.toLowerCase(), name, when }])
  }
  const opts: { v: BackgroundWhen | 'off'; label: string; tip: string }[] = [
    { v: 'off', label: 'Off', tip: 'Only while it’s the window in front' },
    { v: 'visible', label: 'Visible', tip: 'Also while it’s open and not minimized, on any monitor' },
    { v: 'running', label: 'Running', tip: 'Also while it’s minimized or in the tray' },
  ]
  return (
    <span className="bg-choice">
      <span className="t-bs c-muted">Count in the background</span>
      <span className="mini-seg" role="radiogroup">
        {opts.map((o) => <button key={o.v} type="button" role="radio" aria-checked={cur === o.v} className={cx('state', cur === o.v && 'on')} data-tip={o.tip} onClick={() => set(o.v)}>{o.label}</button>)}
      </span>
    </span>
  )
}

/** The profiles that already block exactly this. */
const blockedBy = (sets: BlockSet[], rule: Rule) => sets.filter((b) => b.config.block.some((r) => sameRule(r, rule)))

/** A menu's items: add an app or a site to a profile, start a new profile with it, or block it for now. */
export function BlockItems({ rule, label }: { rule: Rule; label: string }) {
  const { blockSets, blockSetsChanged, toast } = useStore()
  const nav = useNavigate()
  const inSet = new Set(blockedBy(blockSets, rule).map((b) => b.id))
  const quick = useQuickBlocks()
  // Only a whole app or site can be blocked for now (not a title or a page).
  const canQuick = (rule.field === 'app' || rule.field === 'domain') && rule.op === 'equals'
  const add = async (id: string) => {
    if (id === 'new') {
      const config: BlockSetConfig = { ...DEFAULT_BLOCK_CONFIG, block: [rule], allow: [] }
      const res = await supabase.from('block_sets').insert({ name: label, config, position: blockSets.length }).select('id').single()
      if (res.error) { toast(saveError(res.error.message)); return }
      await blockSetsChanged()
      // Straight to its days, hours and daily allowance.
      nav(`/blocking/browser/${(res.data as { id: string }).id}`)
      return
    }
    const b = blockSets.find((x) => x.id === id)!
    const fresh = await supabase.from('block_sets').select('config').eq('id', id).single()
    const cfg = (fresh.data as { config: BlockSetConfig } | null)?.config ?? b.config
    const res = await supabase.from('block_sets').update({ config: { ...cfg, block: [...(cfg.block ?? []), rule] } }).eq('id', id)
    if (res.error) { toast(saveError(res.error.message)); return }
    await blockSetsChanged()
    toast(`Added ${label} to ${b.name}`)
  }
  return (
    <>
      <span className="menu-label">Add to a profile</span>
      {blockSets.map((b) => (
        <button key={b.id} type="button" role="menuitem" className="menu-item" disabled={inSet.has(b.id)} onClick={() => void add(b.id)}>
          <Icon name={inSet.has(b.id) ? 'check' : 'block'} /><span className="grow ellipsis">{b.name}</span>
        </button>
      ))}
      <button type="button" role="menuitem" className="menu-item" onClick={() => void add('new')}><Icon name="add" />New profile</button>
      {canQuick && <>
        <div className="menu-sep" role="separator" />
        <span className="menu-label">Block for now, on every device</span>
        <button type="button" role="menuitem" className="menu-item" onClick={() => void quick.block(quickKind(rule.value), rule.value, label, false)}><Icon name="timer" />For 1 hour</button>
        <button type="button" role="menuitem" className="menu-item" onClick={() => void quick.block(quickKind(rule.value), rule.value, label, true)}><Icon name="today" />Until tomorrow</button>
      </>}
    </>
  )
}

/** "Block ▾" in an app's or site's header (computers). It says so when a profile already has it. */
export function BlockMenu({ rule, label }: { rule: Rule; label: string }) {
  const { blockSets } = useStore()
  const by = blockedBy(blockSets, rule).map((b) => b.name)
  return (
    <MoreMenu label={`Block ${label}`} trigger={({ onClick, expanded }) => (
      <button type="button" className="select-btn state block-btn" onClick={onClick} aria-haspopup="menu" aria-expanded={expanded} data-tip={by.length ? `In ${by.join(', ')}` : undefined}>
        <Icon name="block" /><span className="ellipsis">{by.length ? `In ${by.join(', ')}` : 'Block'}</span><Icon name="chevDown" />
      </button>
    )}><BlockItems rule={rule} label={label} /></MoreMenu>
  )
}
