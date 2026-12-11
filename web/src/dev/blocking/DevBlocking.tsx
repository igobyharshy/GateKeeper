// /dev/blocking/<screen>: the phone's Blocking screens with fake data, for review and screenshots.
// Not linked anywhere, needs no sign-in, and makes no network calls: every change stays on the
// page. States come from the address (?state=…, ?strict=…) or the links at the bottom.
//   blocking  ?state=default|empty|one|many|long|archived|error|selection|locked   &inset=48 adds a gesture bar
//             &pause=off: the 10-second pause is off (Settings → Blocking), so turning a profile off doesn't wait
//   profile   ?state=default|long|draft|archived|locked|error|channels   &sheet=1 opens the rules, &select=1 selects three
//             (channels: a YouTube channels sheet with many rules and long names)
//   pause     ?reduced=1  ?state=long
//   strict    every Strict Mode card
//   strict-list   ?state=default|several|browser   the device list
//   strict-pc     ?state=off|locked|unlocked|on|timer|pin|typing|no-partner   Computers and browsers
//   strict-phone  ?state=off|locked|unlocked|unknown|long   another phone, seen in a browser
//   adult     ?state=off|on|locked
//   move      ?state=default|empty|many
//   settings  ?state=default|off|shown|locked   Settings → Blocking (the pause, Hide distractions on phones)
import { useEffect, useState, type ReactNode } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { isArchived, pauseNeeded, profileLine, whenLine } from '../../../../shared/profiles'
import { DEFAULT_STRICT, type BlockSet, type StrictSettings } from '../../../../shared/model'
import type { Rule } from '../../../../shared/rules'
import { ProfileList, type Scope } from '../../blocking/ProfileList'
import { StrictCard, type StrictDevice } from '../../blocking/StrictCard'
import { confirmLine, pcWords, phoneWords, type StrictWords } from '../../blocking/strictWords'
import { StrictDeviceList, type StrictListRow } from '../../blocking/StrictDeviceList'
import { StrictComputers } from '../../blocking/StrictComputers'
import { StrictPhonePage } from '../../blocking/StrictPhonePage'
import { AdultGroup, type AdultKey } from '../../blocking/AdultGroup'
import { PauseScreen } from '../../blocking/PauseScreen'
import { BlockingSettingsPage } from '../../settings/Blocking'
import { SelAction, SelectionBar } from '../../blocking/SelectionBar'
import { ProfileHeader } from '../../blocking/ProfileHeader'
import { MoveView } from '../../blocking/MoveView'
import { RuleList } from '../../components/RuleEditor'
import { Icon } from '../../ui/Icon'
import { Btn, Dialog, Fab, Field as TextField, IBtn, ListGroup, ListRow, SnackbarHost, Switch, TopBar, type Snack } from '../../ui/kit'
import { LONG_NAME, MANY_CHANNELS, MANY_SITES, profiles } from './fake'
import { UnlockProto } from './UnlockProto'

const SCREENS: Record<string, string[]> = {
  blocking: ['default', 'empty', 'one', 'many', 'long', 'archived', 'error', 'selection', 'locked'],
  profile: ['default', 'long', 'draft', 'archived', 'locked', 'error', 'channels'],
  pause: ['default', 'long'],
  strict: ['default'],
  'strict-list': ['default', 'several', 'browser'],
  'strict-pc': ['off', 'locked', 'unlocked', 'on', 'timer', 'pin', 'typing', 'partner', 'no-partner'],
  'strict-phone': ['off', 'locked', 'unlocked', 'unknown', 'long'],
  adult: ['off', 'on', 'locked'],
  move: ['default', 'empty', 'many'],
  settings: ['default', 'off', 'shown', 'locked'],
  'unlock-a': ['default'],
  'unlock-b': ['default'],
}
const ERROR = "Couldn't save. Check your connection."

/** A snackbar of the page's own (the app's lives in the store). */
function useSnack() {
  const [snack, setSnack] = useState<Snack | null>(null)
  const show = (msg: string, action?: Snack['action']) => {
    const id = Date.now()
    setSnack({ id, msg, action })
    window.setTimeout(() => setSnack((s) => (s?.id === id ? null : s)), action ? 8000 : 4000)
  }
  return { show, host: <SnackbarHost snack={snack} onDismiss={() => setSnack(null)} /> }
}

export default function DevBlocking() {
  const { screen = 'blocking' } = useParams()
  const [q] = useSearchParams()
  // &inset=48: a gesture bar of that height, as inside the Android app (no web navigation bar there either).
  const inset = q.get('inset')
  useEffect(() => {
    if (!inset) return
    document.documentElement.style.setProperty('--sab', `${Number(inset) || 0}px`)
    return () => { document.documentElement.style.removeProperty('--sab') }
  }, [inset])
  const state = q.get('state') ?? SCREENS[screen]?.[0] ?? 'default'
  const page: Record<string, ReactNode> = {
    blocking: <BlockingDev state={state} pauseParam={q.get('pause')} />,
    profile: <ProfileDev state={state} sheet={q.get('sheet') === '1'} select={q.get('select') === '1'} />,
    pause: <PauseDev state={state} reduced={q.get('reduced') === '1'} />,
    strict: <StrictDev />,
    'strict-list': <StrictListDev state={state} />,
    'strict-pc': <StrictPcDev key={state} state={state} />,
    'strict-phone': <StrictPhoneDev state={state} />,
    adult: <AdultDev state={state} />,
    move: <MoveDev state={state} />,
    settings: <SettingsDev key={state} state={state} />,
    'unlock-a': <UnlockProto key="a" variant="a" />,
    'unlock-b': <UnlockProto key="b" variant="b" />,
  }
  return (
    <>
      {page[screen] ?? <TopBar title="No such screen" />}
      {!screen.startsWith('unlock-') && <nav className="dev-states" aria-label="Dev states">
        {Object.entries(SCREENS).map(([s, states]) => (
          <div key={s} className="row gap-8 wrap">
            <b className="t-ls">{s}</b>
            {states.map((x) => <a key={x} className="t-bs" href={`/dev/blocking/${s}?state=${x}`}>{x}</a>)}
          </div>
        ))}
      </nav>}
    </>
  )
}

function BlockingDev({ state, pauseParam }: { state: string; pauseParam: string | null }) {
  const locked = state === 'locked'
  const [sets, setSets] = useState<BlockSet[]>(() => profiles(state))
  const [sel, setSel] = useState<{ scope: Scope; ids: Set<string> } | null>(state === 'selection' ? { scope: 'active', ids: new Set([profiles(state)[0]?.id ?? '']) } : null)
  const [open, setOpen] = useState(state === 'archived')
  const [pause, setPause] = useState<{ title: string; line: string; run: () => void } | null>(null)
  const [adult, setAdult] = useState({ on: true, safeSearch: true, redditNsfw: false })
  const pauseOn = pauseParam !== 'off'
  const snack = useSnack()
  useEffect(() => { if (state === 'error') snack.show(ERROR) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const flip = (id: string, on: boolean) => {
    if (state === 'error') { snack.show(ERROR); return }
    setSets((l) => l.map((b) => (b.id === id ? { ...b, enabled: on } : b)))
    if (!on) snack.show(`${sets.find((b) => b.id === id)?.name} is off`, { label: 'Undo', run: () => flip(id, true) })
  }
  const devices: StrictDevice[] = locked ? [here(W.locked), pcs(W.pcLocked)] : [here(W.off), pcs(W.pcOff)]
  return (
    <>
      {sel ? (
        <SelectionBar count={sel.ids.size} onExit={() => setSel(null)} actions={<>
          <SelAction icon="copy" label="Duplicate" onClick={() => setSel(null)} />
          <SelAction icon="archive" label="Archive" disabled={locked} onClick={() => setSel(null)} />
          <SelAction icon="trash" label="Delete" disabled={locked} onClick={() => setSel(null)} />
          <SelAction icon="moreV" label="More" />
        </>} />
      ) : <TopBar title="Blocking" />}
      {!sel && sets.some((b) => !isArchived(b)) && <Fab icon="add" label="New profile" onClick={() => snack.show('New profile')} />}
      <StrictCard devices={devices} onOpen={() => snack.show('Opens Strict Mode')} />
      <ProfileList items={sets.map((b) => ({ id: b.id, name: b.name, enabled: b.enabled, archived: isArchived(b), line: profileLine(b) }))}
        locked={locked} selected={sel?.ids ?? null} scope={sel?.scope ?? null} archivedOpen={open || sel?.scope === 'archived'} onArchivedOpen={setOpen}
        onOpen={(id) => snack.show(`Opens ${sets.find((b) => b.id === id)?.name}`)}
        onToggle={(id, on) => {
          const b = sets.find((x) => x.id === id)!
          if (!on && pauseNeeded(b, { locked, pauseOff: !pauseOn })) setPause({ title: b.name, line: 'A short pause before turning this off.', run: () => flip(id, false) })
          else flip(id, on)
        }}
        onLongPress={(id, scope) => setSel({ scope, ids: new Set([id]) })}
        onSelect={(id) => setSel((s) => { if (!s) return s; const ids = new Set(s.ids); if (ids.has(id)) ids.delete(id); else ids.add(id); return ids.size ? { ...s, ids } : null })}
        onNew={() => snack.show('New profile')} />
      <AdultGroup {...adult} locked={locked} onChange={(k: AdultKey, v) => setAdult((a) => ({ ...a, [k]: v }))} />
      {pause && <PauseScreen title={pause.title} line={pause.line} onCancel={() => setPause(null)} onContinue={() => { const p = pause; setPause(null); p.run() }} />}
      {snack.host}
    </>
  )
}

/** Settings → Blocking: the pause (off waits for the pause; locked stays as it is) and Hide distractions on phones. */
function SettingsDev({ state }: { state: string }) {
  const [pause, setPause] = useState(state !== 'off')
  const [show, setShow] = useState(state === 'shown')
  const snack = useSnack()
  return (
    <>
      <BlockingSettingsPage pause={pause} pauseLocked={state === 'locked'} showHide={show}
        onPause={setPause} onShowHide={setShow} onBack={() => snack.show('Back to Settings')} />
      {snack.host}
    </>
  )
}

function ProfileDev({ state, sheet, select }: { state: string; sheet: boolean; select: boolean }) {
  const locked = state === 'locked'
  const draft = state === 'draft'
  const base = profiles(state === 'long' ? 'long' : state === 'archived' ? 'archived' : 'default')
  const p = state === 'archived' ? base[base.length - 1] : base[state === 'long' ? 0 : 1]
  const [name, setName] = useState(draft ? 'New profile' : p.name)
  const [on, setOn] = useState(p.enabled)
  const channels = state === 'channels'
  const [rules, setRules] = useState<Rule[]>(draft ? [] : channels ? MANY_CHANNELS : state === 'long' ? MANY_SITES : p.config.block)
  const [open, setOpen] = useState(sheet)
  const [scrolled, setScrolled] = useState(false)
  const snack = useSnack()
  const archived = state === 'archived'
  useEffect(() => { if (state === 'error') snack.show(ERROR) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // ?select=1: the first rule long-pressed, then the 2nd and 4th tapped: three selected.
  useEffect(() => {
    if (!select || !open) return
    const t = window.setTimeout(() => {
      const lines = () => [...document.querySelectorAll<HTMLElement>('.rule-line.touch')]
      lines()[0]?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
      // (A real long-press ends with a release tap the list swallows; this stands in for it.)
      ;[0, 1, 3].forEach((n, k) => window.setTimeout(() => lines()[n]?.click(), 60 * (k + 1)))
    }, 300)
    return () => window.clearTimeout(t)
  }, [select, open])
  const setList = (next: Rule[]) => {
    if (state === 'error') { snack.show(ERROR); return }
    const before = rules
    setRules(next)
    const gone = before.filter((r) => !next.includes(r))
    if (gone.length && next.length < before.length) snack.show(gone.length === 1 ? `Removed ${gone[0].value}` : `Removed ${gone.length} rules`, { label: 'Undo', run: () => setRules(before) })
  }
  return (
    <>
      <TopBar back={() => history.back()} title={<span className={scrolled ? 'tb-name on' : 'tb-name'}>{name}</span>} docTitle={name}
        actions={draft ? undefined : archived ? <IBtn icon="unarchive" label="Restore" /> : <><Switch on={on} label="On" disabled={locked && on} onChange={setOn} /><IBtn icon="moreV" label="More" /></>} />
      <ProfileHeader name={name} editable={!locked} select={draft} onRename={setName} onHidden={setScrolled}
        summary={draft && !rules.length ? 'Add something to block' : archived ? 'Archived' : on ? whenLine(p.config) : 'Off'} />
      <ListGroup>
        <ListRow box lead={<Icon name={channels ? 'video' : 'globe'} />} title={`${channels ? 'YouTube channels' : 'Websites'}${rules.length ? ` · ${rules.length}` : ''}`} sub={rules.slice(0, 2).map((r) => r.label || r.value).join(', ')} trail="chev" onClick={() => setOpen(true)} />
        <ListRow box lead={<Icon name="schedule" />} title="Schedule and limits" sub={whenLine(p.config)} trail="chev" />
        <ListRow box lead={<Icon name="checkCircle" />} title="Never block" sub="Nothing" trail="chev" />
      </ListGroup>
      {open && (
        <Dialog title={channels ? 'YouTube channels' : 'Websites'} close onClose={() => setOpen(false)} width={640}>
          {locked && <span className="prof-locked-line">Strict Mode is locked: you can add, not remove.</span>}
          {!locked && (
            <form className="add-line" onSubmit={(e) => e.preventDefault()}>
              <TextField value="" onChange={() => {}} placeholder={channels ? 'Channel name or @handle' : 'Website, like example.com'} />
              <Btn type="submit" icon="add" disabled>Add</Btn>
            </form>
          )}
          <RuleList rules={rules} plain hideAdd touch disabled={locked} fields={[channels ? 'ytChannel' : 'domain']} emptyText="No websites yet." onChange={setList}
            onMove={(picked, done) => { done(); snack.show(`Moved ${picked.length} to Short videos`) }} />
        </Dialog>
      )}
      {snack.host}
    </>
  )
}

function PauseDev({ state, reduced }: { state: string; reduced: boolean }) {
  const [shown, setShown] = useState(true)
  const [key, setKey] = useState(0)
  return (
    <>
      <TopBar title="Pause" />
      <span className="t-bm c-muted">{shown ? '' : 'Left the pause.'} <a href="#again" onClick={(e) => { e.preventDefault(); setKey(key + 1); setShown(true) }}>Show it again</a></span>
      {shown && <PauseScreen key={key} title={state === 'long' ? LONG_NAME : 'Work hours'} line="A short pause before you change this. Take a breath." reducedMotion={reduced}
        onCancel={() => setShown(false)} onContinue={() => setShown(false)} />}
    </>
  )
}

/** Made-up devices in every Strict Mode state, for the card (and the list and pages below). */
const W = {
  off: phoneWords({ on: false, locked: false }),
  locked: phoneWords({ on: true, locked: true, method: 'cooldown' }),
  unlocked: phoneWords({ on: true, locked: false, unlockedUntil: Date.now() + 12 * 60_000 }),
  unknown: phoneWords(undefined),
  pcOff: pcWords({ ...DEFAULT_STRICT, enabled: false }),
  pcLocked: pcWords({ ...DEFAULT_STRICT, enabled: true, method: 'cooldown', cooldownMinutes: 15 }),
  pcUnlocked: pcWords({ ...DEFAULT_STRICT, enabled: true, unlockedUntil: Date.now() + 12 * 60_000 }),
}
const here = (words: StrictWords): StrictDevice => ({ name: 'This phone', kind: 'phone', words })
const pcs = (words: StrictWords): StrictDevice => ({ name: 'Computers and browsers', kind: 'pc', words })
const STRICT_CASES: [string, StrictDevice[]][] = [
  ['Off everywhere', [here(W.off), pcs(W.pcOff)]],
  ['Computers locked, this phone off', [here(W.off), pcs(W.pcLocked)]],
  ['This phone unlocked for 12 min', [here(W.unlocked), pcs(W.pcOff)]],
  ['Locked everywhere', [here(W.locked), pcs(W.pcLocked)]],
  ['Several phones (one never set up, a long name)', [here(W.locked), pcs(W.pcUnlocked), { name: 'Work phone', kind: 'phone', words: W.off },
    { name: LONG_NAME, kind: 'phone', words: W.unknown }, { name: 'Old tablet', kind: 'phone', words: W.off }]],
  ['In a browser: computers first, then phones', [pcs(W.pcOff), { name: 'Pixel', kind: 'phone', words: W.locked }]],
  ['In a browser, no phones', [pcs(W.pcOff)]],
]

function StrictDev() {
  return (
    <>
      <TopBar title="Strict Mode card" />
      {STRICT_CASES.map(([t, d]) => (
        <section key={t} className="col gap-8">
          <h2 className="sec-label">{t}</h2>
          <StrictCard devices={d} onOpen={() => {}} />
        </section>
      ))}
    </>
  )
}

function StrictListDev({ state }: { state: string }) {
  const snack = useSnack()
  const rows: StrictListRow[] = state === 'browser'
    ? [{ id: 'pc', name: 'Computers and browsers', icon: 'pc', words: W.pcOff }, { id: 'p1', name: 'Pixel', icon: 'phone', words: W.locked }]
    : state === 'several'
      ? [{ id: 'here', name: 'This phone', icon: 'phone', words: W.locked, group: 'here' },
        { id: 'c1', opens: 'pc', name: 'Home PC', icon: 'pc', words: W.pcUnlocked, group: 'pc', sub: 'With Chrome, Firefox' },
        { id: 'c2', opens: 'pc', name: 'Work laptop', icon: 'pc', words: W.pcUnlocked, group: 'pc', sub: 'With Edge' },
        { id: 'c3', opens: 'pc', name: 'Chrome', icon: 'web', words: W.pcUnlocked, group: 'pc', sub: 'Browser' },
        { id: 'p1', name: 'Work phone', icon: 'phone', words: W.off, group: 'phones' }, { id: 'p2', name: LONG_NAME, icon: 'phone', words: W.unknown, group: 'phones' },
        { id: 'p3', name: 'Old tablet', icon: 'phone', words: W.unlocked, group: 'phones' }]
      : [{ id: 'here', name: 'This phone', icon: 'phone', words: W.off }, { id: 'pc', name: 'Computers and browsers', icon: 'pc', words: W.pcLocked }]
  return (
    <>
      <TopBar title="Strict Mode" back={() => history.back()} />
      <StrictDeviceList rows={rows} onOpen={(id) => snack.show(`Opens ${rows.find((r) => r.id === id)?.name}`)} />
      {snack.host}
    </>
  )
}

const FAKE_PARTNERS = [{ id: 'p1', name: 'Sam' }, { id: 'p2', name: 'Jordan' }, { id: 'p3', name: 'Riley' }]

/** Computers and browsers with fake settings: choices change the page; nothing is saved anywhere. */
function StrictPcDev({ state }: { state: string }) {
  const start: StrictSettings = {
    ...DEFAULT_STRICT, method: state === 'timer' ? 'timer' : state === 'pin' ? 'pin' : state === 'typing' ? 'typing' : state === 'partner' ? 'partner' : 'cooldown', cooldownMinutes: 15,
    enabled: state === 'locked' || state === 'unlocked' || state === 'on' || state === 'timer',
    unlockedUntil: state === 'unlocked' ? Date.now() + 12 * 60_000 : undefined,
    lockedUntil: state === 'timer' ? Date.now() + 3 * 86_400_000 : undefined,
    schedule: state === 'on' ? { on: true, days: [true, true, true, true, true, false, false], from: 0, to: 1 } : undefined,
  }
  const [st, setSt] = useState<StrictSettings>(start)
  const [draft, setDraft] = useState<StrictSettings>(start)
  const [pin, setPin] = useState('')
  const [confirm, setConfirm] = useState(false)
  const snack = useSnack()
  const words = pcWords(st)
  const apply = (next: StrictSettings) => { setSt(next); setDraft(next) }
  return (
    <>
      <TopBar title="Computers and browsers" back={() => history.back()} />
      <StrictComputers st={st} draft={draft} words={words} editable={words.state !== 'locked'} partners={state !== 'no-partner'} partnerList={state === 'no-partner' ? [] : FAKE_PARTNERS} pin={pin} onPin={setPin}
        onSavePin={() => { setPin(''); snack.show('PIN changed') }} onSet={(p) => setDraft((d) => ({ ...d, ...p }))}
        onTurnOn={() => setConfirm(true)} onTurnOff={() => { apply({ ...draft, enabled: false, unlockedUntil: undefined }); snack.show('Strict Mode is off') }}
        onUnlock={() => { apply({ ...st, unlockedUntil: Date.now() + 15 * 60_000 }); snack.show('Unlocked for 15 min') }}
        onLockNow={() => apply({ ...st, unlockedUntil: undefined })} />
      {confirm && (
        <Dialog title="Turn on Strict Mode?" onClose={() => setConfirm(false)}
          actions={<><Btn kind="text" onClick={() => setConfirm(false)}>Not yet</Btn><Btn icon="lock" onClick={() => { setConfirm(false); apply({ ...draft, enabled: true, hasPin: draft.method === 'pin' || draft.hasPin }); snack.show('Strict Mode is on') }}>Turn on</Btn></>}>
          <span className="t-bm">{confirmLine(draft)}</span>
        </Dialog>
      )}
      {snack.host}
    </>
  )
}

function StrictPhoneDev({ state }: { state: string }) {
  const snack = useSnack()
  const words = state === 'locked' || state === 'long' ? W.locked : state === 'unlocked' ? W.unlocked : state === 'unknown' ? W.unknown : W.off
  const name = state === 'long' ? LONG_NAME : 'Pixel'
  return (
    <>
      <TopBar title={name} back={() => history.back()} />
      <StrictPhonePage name={name} words={words} method={state === 'unknown' || state === 'off' ? undefined : 'cooldown'} seen={state === 'unknown' ? 'Never seen' : 'Seen 5 min ago'}
        onComputers={() => snack.show('Opens Computers and browsers')} />
      {snack.host}
    </>
  )
}

function AdultDev({ state }: { state: string }) {
  const [a, setA] = useState({ on: state !== 'off', safeSearch: true, redditNsfw: true })
  return (
    <>
      <TopBar title="Adult content" />
      <AdultGroup {...a} locked={state === 'locked'} onChange={(k, v) => setA((x) => ({ ...x, [k]: v }))} />
    </>
  )
}

function MoveDev({ state }: { state: string }) {
  const sets = state === 'empty' ? [] : profiles(state === 'many' ? 'many' : 'default')
  const snack = useSnack()
  return (
    <>
      <TopBar title="Move" />
      <Dialog title="Websites" close onClose={() => {}} width={640}>
        <MoveView count={2} mode="move" targets={sets.map((b) => ({ id: b.id, name: b.name, line: profileLine(b) }))}
          onPick={(id) => snack.show(`Moved 2 to ${sets.find((b) => b.id === id)?.name}`)} onNew={(n) => snack.show(`Moved 2 to ${n}`)} onBack={() => {}} />
      </Dialog>
      {snack.host}
    </>
  )
}
