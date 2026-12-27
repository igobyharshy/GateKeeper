// Reels and posts seen (Build 53): how many, in which apps, and when. Phones: a card on the
// dashboard (its apps open their sheet). Computers: a line in the summary and the list's own tab,
// with every app's parts and whose reels and posts they were on the right. Counted on the phone:
// each one stayed on screen 1.5 s, once a day each (shared/seen.ts).
import { createContext, useContext, useMemo, useState } from 'react'
import { APP_PART, SOCIAL_LABEL } from '../../../shared/breakdown'
import { countOf, countsLabel, seenInside, seenSlots, seenSummary, wordsFor, seenAppOf, seenSiteOf, isSiteKey, type Counts, type SeenRow, type SeenSummary } from '../../../shared/seen'
import { AppMark } from '../ui/AppMark'
import { Icon } from '../ui/Icon'
import { cx } from '../ui/kit'
import { Trend } from '../report/parts'
import { Head } from './DeskPanes'

/** The period's reels and posts (on the chosen device), for the breakdowns inside each app. */
export const SeenCtx = createContext<SeenRow[] | null>(null)
/** A browser's site shows its own mark, not an app's. */
const siteMark = (key: string) => (isSiteKey(key) ? { domain: key, web: true } : {})

export const useSeenRows = () => useContext(SeenCtx)

/** This app's reels and posts in the period, or null when none were counted. */
export function useSeenIn(app: string | null | undefined) {
  const rows = useSeenRows()
  return useMemo(() => (rows && app ? seenInside(rows, app) : null), [rows, app])
}

const fmt = (n: number) => n.toLocaleString()

/** How the period's slots are drawn: the hours of a day, or the days of a longer period. */
export interface SeenScale { from: number; edges: number[]; labels: string[]; tips: string[] }

/** Phones: Reels and posts, with the apps they were in. Tapping an app opens it. */
export function SeenCard({ s, before, perDay, periodWord, emptyWord, onApp }: {
  s: SeenSummary
  /** The period before's count (both kinds), for the trend. */
  before?: number
  /** Days counted, when more than one: the "a day" line. */
  perDay?: number
  periodWord: string
  /** "today", "these 7 days"…: the line when nothing was counted. */
  emptyWord: string
  onApp?: (app: string) => void
}) {
  const [all, setAll] = useState(false)
  const total = countOf(s)
  if (!total) return (
    <section className="card pad seen-card is-empty" aria-label="Reels and posts">
      <div className="card-head"><h2 className="t-tm">Reels and posts</h2><span className="t-bm c-muted">None {emptyWord}</span></div>
    </section>
  )
  const max = Math.max(1, ...s.apps.map(countOf))
  const shown = all ? s.apps : s.apps.slice(0, 5)
  return (
    <section className="card pad seen-card" aria-label="Reels and posts">
      <div className="card-head"><h2 className="t-tm">Reels and posts</h2></div>
      <div className="seen-nums">
        <Num n={s.reels} word={s.reels === 1 ? 'Reel' : 'Reels'} kind="reel" />
        <Num n={s.posts} word={s.posts === 1 ? 'post' : 'posts'} kind="post" />
      </div>
      <p className="t-bm c-muted seen-sum t-num">
        <span>{fmt(total)} in all{perDay && perDay > 1 ? ` · ${fmt(Math.round(total / perDay))} a day` : ''}</span>
        {!!before && <span className="row gap-4">·<Trend now={total} before={before} />vs {periodWord}</span>}
      </p>
      <div className="seen-apps">
        {shown.map((a) => {
          const w = wordsFor(seenSiteOf(a.app))
          const inner = (
            <>
              <AppMark label={a.label} app={a.app} {...siteMark(a.app)} size={32} />
              <span className="seen-app-text">
                <span className="t-bl ellipsis">{a.label}</span>
                <span className="t-bs c-muted t-num ellipsis">{countsLabel(a, w)}</span>
              </span>
              <span className="t-tm t-num">{fmt(countOf(a))}</span>
              <Split c={a} max={max} />
            </>
          )
          return onApp ? <button key={a.app} type="button" className="seen-app state" onClick={() => onApp(a.app)}>{inner}</button>
            : <div key={a.app} className="seen-app">{inner}</div>
        })}
      </div>
      {s.apps.length > 5 && <button type="button" className="link t-bm" onClick={() => setAll(!all)}>{all ? 'Fewer' : `${s.apps.length - 5} more`}</button>}
    </section>
  )
}

function Num({ n, word, kind }: { n: number; word: string; kind: 'reel' | 'post' }) {
  return (
    <span className="seen-num">
      <i className={cx('seen-key', kind)} aria-hidden />
      <span className="t-hs t-num">{fmt(n)}</span>
      <span className="t-bl c-muted">{word}</span>
    </span>
  )
}

/** One bar: reels then posts, its length against the most in any app. */
function Split({ c, max }: { c: Counts; max: number }) {
  return (
    <span className="seen-bar" aria-hidden>
      {c.reels > 0 && <i className="reel" style={{ width: `${(c.reels / max) * 100}%` }} />}
      {c.posts > 0 && <i className="post" style={{ width: `${(c.posts / max) * 100}%` }} />}
    </span>
  )
}

/** Computers: the summary's line, "214 reels · 86 posts"; it opens the list's Reels and posts tab. */
export function SeenLine({ s, onOpen }: { s: SeenSummary; onOpen: () => void }) {
  if (!countOf(s)) return null
  return (
    <button type="button" className="seen-line state t-bm" onClick={onOpen} data-tip="Reels and posts, app by app">
      <Icon name="swipe" size={16} /><span className="t-num">{countsLabel(s)}</span>
    </button>
  )
}

/** Computers: the right-hand pane: the counts, when they happened, and (one app) its parts and whose. */
export function SeenPane({ rows, app, scale, onApp }: { rows: SeenRow[]; app: string | null; scale: SeenScale; onApp: (app: string | null) => void }) {
  const mine = useMemo(() => (app ? rows.filter((r) => seenAppOf(r) === app) : rows), [rows, app])
  const s = useMemo(() => seenSummary(mine), [mine])
  const inside = useMemo(() => (app ? seenInside(rows, app) : null), [rows, app])
  const slots = useMemo(() => seenSlots(mine, scale.from, 0, scale.labels.length, scale.edges), [mine, scale])
  const site = app ? seenSiteOf(app) : null
  const w = wordsFor(site)
  const label = app ? s.apps[0]?.label ?? app : 'All apps'
  const parts = inside ? [...inside.parts.entries()].sort((a, b) => countOf(b[1]) - countOf(a[1])) : []
  const groups = inside ? [...inside.groups.entries()].sort((a, b) => countOf(b[1]) - countOf(a[1])).slice(0, 30) : []
  return (
    <div className="where-pane seen-pane">
      <Head mark={app ? <AppMark label={label} app={app} {...siteMark(app)} size={24} /> : <span className="seen-all"><Icon name="reels" size={20} /></span>} title={app ? `${label}: Reels and posts` : 'Reels and posts'}>
        {app && <button type="button" className="btn text" onClick={() => onApp(null)}>All apps</button>}
      </Head>
      <div className="pane-body">
        <div className="seen-nums">
          {(!app || s.reels > 0) && <Num n={s.reels} word={s.reels === 1 ? w.reel : w.reels} kind="reel" />}
          {(!app || s.posts > 0) && <Num n={s.posts} word={s.posts === 1 ? w.post : w.posts} kind="post" />}
        </div>
        <SeenBars slots={slots} scale={scale} words={w} />
        {!app && (
          <section className="seen-sec">
            <div className="where-h"><h3>Apps</h3></div>
            {s.apps.map((a) => (
              <button key={a.app} type="button" className="seen-tr state" onClick={() => onApp(a.app)}>
                <AppMark label={a.label} app={a.app} {...siteMark(a.app)} size={20} />
                <span className="ellipsis">{a.label}</span>
                <span className="t-bs c-muted t-num">{countsLabel(a, wordsFor(seenSiteOf(a.app)))}</span>
              </button>
            ))}
          </section>
        )}
        {parts.length > 0 && (
          <section className="seen-sec">
            <div className="where-h"><h3>In the app</h3></div>
            {parts.map(([p, c]) => (
              <div key={p} className="seen-tr">
                <span className="ellipsis">{APP_PART[p] ?? p.replace(/^\w/, (x) => x.toUpperCase())}</span>
                <span className="t-bs c-muted t-num">{countsLabel(c, w)}</span>
              </div>
            ))}
          </section>
        )}
        {groups.length > 0 && (
          <section className="seen-sec">
            <div className="where-h"><h3>{SOCIAL_LABEL[site ?? 'app'].groups}</h3></div>
            {groups.map(([k, g]) => (
              <div key={k} className="seen-tr">
                <span className="ellipsis">{g.label}</span>
                <span className="t-bs c-muted t-num">{countsLabel(g, w)}</span>
              </div>
            ))}
          </section>
        )}
      </div>
    </div>
  )
}

/** Columns, reels under posts, one per hour or day; a tip says each one's counts. */
function SeenBars({ slots, scale, words }: { slots: Counts[]; scale: SeenScale; words: ReturnType<typeof wordsFor> }) {
  const max = Math.max(1, ...slots.map(countOf))
  const every = Math.ceil(slots.length / 8)
  return (
    <div className="seen-cols" role="img" aria-label={`${words.reels} and ${words.posts} by ${slots.length === 24 ? 'hour' : 'day'}`}>
      {slots.map((c, i) => (
        <span key={i} className="seen-col" data-tip={countOf(c) ? `${scale.tips[i]} · ${countsLabel(c, words)}` : `${scale.tips[i]} · none`}>
          <span className="stack">
            {c.posts > 0 && <i className="post" style={{ height: `${(c.posts / max) * 100}%` }} />}
            {c.reels > 0 && <i className="reel" style={{ height: `${(c.reels / max) * 100}%` }} />}
          </span>
          <span className="t-ls c-muted">{i % every === 0 ? scale.labels[i] : ''}</span>
        </span>
      ))}
    </div>
  )
}
