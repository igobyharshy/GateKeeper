// /dev/anchors/<screen>: "When you're blocked" with fake data, for review and screenshots at 412 px.
// Not linked anywhere, needs no sign-in, makes no network calls; every change stays on the page.
// Dev server and Vercel preview builds only (App.tsx), never production. States come from the
// address (?state=…) or the links at the bottom.
//   block     the phone's block screen with it   ?state=note|think|do|link|app|breathe|feelings|words|long|only-feelings|none|why|quick|right-away
//             &reduced=1: reduced motion (the circle stays still, the seconds are written)
//   blocking  the Blocking page with its card   ?state=new|default|count
//   page      When you're blocked   ?state=new|default|ask|many|full|only-ask|browser
//   sheet     one anchor's sheet   ?state=note|new-note|think|new-do|link|link-blocked|app|breathe|for
//   journal   ?state=default|empty|quiet-week|many|long   &entry=1 opens one
//   pause     the 10-second profile pause with it   ?state=note|breathe|long|none   &reduced=1
//   cards     every state of the Blocking card, and the Dashboard's card
import { useEffect, useState, type ReactNode } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { blockedBy, defaultPlan, normalizePlan, type Anchor, type AnchorPlan } from '../../../../shared/anchors'
import { normalizeBlockConfig, type BlockSet } from '../../../../shared/model'
import { profileLine, isArchived } from '../../../../shared/profiles'
import { AnchorsPageView } from '../../anchors/AnchorsPage'
import { AnchorWeekCard } from '../../anchors/AnchorWeekCard'
import { JournalPageView } from '../../anchors/JournalPage'
import { AnchorSourceProvider, usePlan, useJournal } from '../../anchors/source'
import { WhenBlockedCard, WhenBlockedCardView } from '../../anchors/WhenBlockedCard'
import { PauseScreen } from '../../blocking/PauseScreen'
import { ProfileList } from '../../blocking/ProfileList'
import { StrictCard } from '../../blocking/StrictCard'
import { phoneWords, pcWords } from '../../blocking/strictWords'
import { DEFAULT_STRICT } from '../../../../shared/model'
import { SnackbarHost, TopBar, type Snack } from '../../ui/kit'
import { BlockReplica } from './BlockReplica'
import { ANCHORS, APPS, fakeJournal, fakePlan, memorySource, planShowing } from './fake'

const SCREENS: Record<string, string[]> = {
  block: ['note', 'think', 'do', 'link', 'app', 'breathe', 'feelings', 'words', 'long', 'only-feelings', 'none', 'why', 'quick', 'right-away'],
  blocking: ['new', 'default', 'count'],
  page: ['new', 'default', 'ask', 'many', 'full', 'only-ask', 'browser'],
  sheet: ['note', 'new-note', 'think', 'new-do', 'link', 'link-blocked', 'app', 'breathe', 'for'],
  journal: ['default', 'empty', 'quiet-week', 'many', 'long'],
  pause: ['note', 'breathe', 'long', 'none'],
  cards: ['default'],
}

const HOUR = 3_600_000
const rule = (field: 'domain' | 'app', value: string) => ({ field, op: 'equals' as const, value })
/** Made-up profiles, so links and apps can be blocked: example-videos.com and two apps. */
const PROFILES: BlockSet[] = [
  { id: 'p1', name: 'Evenings', enabled: true, position: 1, created_at: new Date(Date.now() - 900 * HOUR).toISOString(),
    config: normalizeBlockConfig({ block: [rule('domain', 'example-videos.com'), rule('app', 'org.example.shortvideos'), rule('app', 'org.example.photofeed')] }) },
  { id: 'p2', name: 'Work hours', enabled: true, position: 2, created_at: new Date(Date.now() - 800 * HOUR).toISOString(),
    config: normalizeBlockConfig({ block: [rule('domain', 'example-news.com')], days: [true, true, true, true, true, false, false], from: 9 * 60, to: 18 * 60 }) },
]
const guard = (a: Anchor) => blockedBy(a, PROFILES, [])

/** A snackbar of the page's own (the app's lives in the store). */
function useSnack() {
  const [snack, setSnack] = useState<Snack | null>(null)
  const show = (msg: string, opts?: { action?: Snack['action'] }) => {
    const id = Date.now()
    setSnack({ id, msg, action: opts?.action })
    window.setTimeout(() => setSnack((s) => (s?.id === id ? null : s)), opts?.action ? 8000 : 4000)
  }
  return { show, host: <SnackbarHost snack={snack} onDismiss={() => setSnack(null)} /> }
}

export default function DevAnchors() {
  const { screen = 'block' } = useParams()
  const [q] = useSearchParams()
  const state = q.get('state') ?? SCREENS[screen]?.[0] ?? 'default'
  const reduced = q.get('reduced') === '1'
  const page: Record<string, ReactNode> = {
    block: <BlockDev key={state} state={state} reduced={reduced} />,
    blocking: <BlockingDev key={state} state={state} />,
    page: <PageDev key={state} state={state} />,
    sheet: <PageDev key={`sheet-${state}`} state="default" sheet={state} />,
    journal: <JournalDev key={state} state={state} entry={q.get('entry') === '1'} />,
    pause: <PauseDev key={state} state={state} reduced={reduced} />,
    cards: <CardsDev />,
  }
  return (
    <>
      {page[screen] ?? <TopBar title="No such screen" />}
      <nav className="dev-states" aria-label="Dev states">
        {Object.entries(SCREENS).map(([s, states]) => (
          <div key={s} className="row gap-8 wrap">
            <b className="t-ls">{s}</b>
            {states.map((x) => <a key={x} className="t-bs" href={`/dev/anchors/${s}?state=${x}`}>{x}</a>)}
          </div>
        ))}
      </nav>
    </>
  )
}

function BlockDev({ state, reduced }: { state: string; reduced: boolean }) {
  const snack = useSnack()
  const kinds: Record<string, Anchor['kind']> = { note: 'note', think: 'think', do: 'do', link: 'link', app: 'app', breathe: 'breathe' }
  const plan: AnchorPlan | null = state === 'none' ? null
    : kinds[state] ? planShowing(kinds[state])
      : state === 'long' ? fakePlan('long')
        : state === 'only-feelings' ? fakePlan('only-feelings')
          : fakePlan(state === 'feelings' || state === 'words' ? 'ask' : 'default')
  return (
    <>
      <BlockReplica plan={plan} journal={[]} seconds={state === 'right-away' ? 0 : 7} quick={state === 'quick'} why={state === 'why'}
        words={state === 'words' ? 'Waiting for the bus' : null} feeling={state === 'words' ? 'bored' : null}
        reducedMotion={reduced} blocked={(a) => !!guard(a)} onSay={(m) => snack.show(m)} />
      {snack.host}
    </>
  )
}

const DEVICES = (count: boolean) => [
  { name: 'This phone', kind: 'phone' as const, words: phoneWords({ on: count, locked: count, method: 'cooldown' }) },
  { name: 'Computers and browsers', kind: 'pc' as const, words: pcWords({ ...DEFAULT_STRICT, enabled: false }) },
]

/** The Blocking page with the card under Strict Mode (profiles are made up). */
function BlockingDev({ state }: { state: string }) {
  const snack = useSnack()
  const [src] = useState(() => memorySource(state === 'new' ? defaultPlan() : fakePlan('ask'), state === 'count' ? fakeJournal('default') : []))
  return (
    <AnchorSourceProvider value={src}>
      <TopBar title="Blocking" />
      <StrictCard devices={DEVICES(state === 'count')} onOpen={() => snack.show('Opens Strict Mode')} />
      <WhenBlockedCard onOpen={() => snack.show('Opens When you’re blocked')} />
      <ProfileList items={PROFILES.map((b) => ({ id: b.id, name: b.name, enabled: b.enabled, archived: isArchived(b), line: profileLine(b) }))}
        locked={false} selected={null} scope={null} archivedOpen={false} onArchivedOpen={() => {}}
        onOpen={() => {}} onToggle={() => {}} onLongPress={() => {}} onSelect={() => {}} onNew={() => {}} />
      {snack.host}
    </AnchorSourceProvider>
  )
}

function planFor(state: string): AnchorPlan | null {
  if (state === 'browser') return null
  if (state === 'full') { const p = fakePlan('ask'); return { ...p, shown: ['bored', 'stressed', 'lonely', 'tired', 'avoiding', 'habit', 'sad', 'anxious'] } }
  if (state === 'for') return normalizePlan({ ...fakePlan('ask') })
  return fakePlan(state)
}

const SHEETS: Record<string, { a: Anchor; isNew: boolean }> = {
  note: { a: ANCHORS[1], isNew: false },
  'new-note': { a: { id: 'new-note', kind: 'note', on: true }, isNew: true },
  think: { a: ANCHORS[2], isNew: false },
  'new-do': { a: { id: 'new-do', kind: 'do', on: true }, isNew: true },
  link: { a: ANCHORS[5], isNew: false },
  'link-blocked': { a: { id: 'new-link', kind: 'link', on: true, url: 'https://example-videos.com/clip' }, isNew: true },
  app: { a: ANCHORS[7], isNew: false },
  breathe: { a: ANCHORS[0], isNew: false },
  for: { a: ANCHORS[4], isNew: false },
}

function PageDev({ state, sheet }: { state: string; sheet?: string }) {
  const snack = useSnack()
  const [src] = useState(() => memorySource(planFor(sheet === 'for' ? 'for' : state), fakeJournal('default')))
  return (
    <AnchorSourceProvider value={src}>
      <PageInner sheet={sheet} toast={snack.show} />
      {snack.host}
    </AnchorSourceProvider>
  )
}

function PageInner({ sheet, toast }: { sheet?: string; toast: (msg: string, opts?: { action?: Snack['action'] }) => void }) {
  const { plan, here, saved, change } = usePlan()
  const [since] = useState(() => Date.now() - 90 * 24 * HOUR)
  const { entries } = useJournal(since)
  return (
    <AnchorsPageView plan={plan} here={here} saved={saved} change={change} journal={entries} blockedBy={guard} checking={false} apps={APPS}
      toast={toast} onBack={() => toast('Back to Blocking')} journalHref="/dev/anchors/journal" initialOpen={sheet ? SHEETS[sheet] : undefined} />
  )
}

function JournalDev({ state, entry }: { state: string; entry: boolean }) {
  const snack = useSnack()
  const [src] = useState(() => memorySource(fakePlan('ask'), fakeJournal(state)))
  return (
    <AnchorSourceProvider value={src}>
      <JournalInner toast={snack.show} entry={entry} />
      {snack.host}
    </AnchorSourceProvider>
  )
}

function JournalInner({ toast, entry }: { toast: (msg: string, opts?: { action?: Snack['action'] }) => void; entry: boolean }) {
  const { plan } = usePlan()
  const [since] = useState(() => Date.now() - 31 * 24 * HOUR)
  const { entries, edit } = useJournal(since)
  return <JournalPageView plan={plan} entries={entries} edit={edit} toast={toast} onBack={() => toast('Back to When you’re blocked')} initialOpen={entry ? entries[0]?.id : undefined} />
}

function PauseDev({ state, reduced }: { state: string; reduced: boolean }) {
  const snack = useSnack()
  const [src] = useState(() => memorySource(state === 'none' ? defaultPlan() : state === 'long' ? fakePlan('long') : planShowing(state === 'breathe' ? 'breathe' : 'note'), []))
  const [open, setOpen] = useState(true)
  useEffect(() => { if (!open) { const t = window.setTimeout(() => setOpen(true), 1500); return () => window.clearTimeout(t) } }, [open])
  return (
    <AnchorSourceProvider value={src}>
      <TopBar title="Short videos" />
      <p className="t-bm c-muted">The pause opens again a moment after it closes.</p>
      {open && <PauseScreen title="Short videos" line="A short pause before turning this off." reducedMotion={reduced} quick={false}
        onCancel={() => { setOpen(false); snack.show('Never mind: nothing changed') }} onContinue={() => { setOpen(false); snack.show('Continue: turned off') }} />}
      {snack.host}
    </AnchorSourceProvider>
  )
}

function CardsDev() {
  const snack = useSnack()
  const open = () => snack.show('Opens When you’re blocked')
  const [src] = useState(() => memorySource(fakePlan('ask'), fakeJournal('default')))
  const cases: [string, ReactNode][] = [
    ['Not set up', <WhenBlockedCardView plan={defaultPlan()} chose={0} onOpen={open} />],
    ['Set up, nothing chosen yet', <WhenBlockedCardView plan={fakePlan('default')} chose={0} onOpen={open} />],
    ['Set up, with what’s going on', <WhenBlockedCardView plan={fakePlan('ask')} chose={9} onOpen={open} />],
    ['Only what’s going on', <WhenBlockedCardView plan={fakePlan('only-ask')} chose={1} onOpen={open} />],
    ['The Dashboard’s card (placed by the Dashboard)', <AnchorSourceProvider value={src}><AnchorWeekCard /></AnchorSourceProvider>],
  ]
  return (
    <>
      <TopBar title="Cards" />
      {cases.map(([name, node]) => (
        <section key={name} className="col gap-8">
          <h2 className="t-ls c-muted">{name}</h2>
          {node}
        </section>
      ))}
      {snack.host}
    </>
  )
}
