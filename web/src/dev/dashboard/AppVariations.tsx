// F-009: three ways to give an app its own page, in a full-height sheet that opens where you tapped
// (Back closes it). They differ in structure and emphasis, not colour:
//   1 · one calm page, in the brief's order;
//   2 · a compact top and a switch (Today · 7 days · 30 days · Pattern) over one chart area of fixed height;
//   3 · cards, with what you can act on (the limit) and the signature idea (the pattern) first.
// Dev pages only (/dev/app/1…3) until one is chosen.
import { useState } from 'react'
import { hasInside, type DetailProps } from '../../activity/Where'
import { useLens } from '../../lens'
import { cx } from '../../ui/kit'
import { AppSheet, AppTimeline, ByDevice, DayBars, Inside, LimitRow, Numbers, Pattern, Section, WorthPill, useApp } from './AppParts'

function Loading() {
  return <div className="col gap-12" aria-busy><div className="skeleton" style={{ height: 120 }} /><div className="skeleton" style={{ height: 160 }} /></div>
}

/** 1 · One calm page. */
export function AppCalm(p: DetailProps) {
  const { facts: f, key, today } = useApp(p)
  const { scope } = useLens()
  const [n, setN] = useState<7 | 30>(7)
  return (
    <AppSheet p={p} className="ad1">
      <WorthPill it={p.it} readOnly={p.readOnly} />
      {!f ? <Loading /> : (
        <>
          <Numbers f={f} />
          {scope.timeline && <Section title={key === today ? 'Today' : 'This day'}><AppTimeline it={p.it} dayKey={key} today={today} /></Section>}
          <Section title={`Last ${n} days`} className="ad-sec-days">
            <div className="ad-sec-tools"><SmallSeg value={n} onChange={setN} items={[[7, '7 days'], [30, '30 days']]} label="Days shown" /></div>
            <DayBars f={f} n={n} onClose={p.onClose} />
          </Section>
          <Section title="When you usually use it"><Pattern f={f} /></Section>
          {hasInside(p.it, scope.titles) && <Section title="Inside the app"><Inside it={p.it} /></Section>}
          {scope.devices && f.byDevice.length > 1 && <Section title="By device"><ByDevice f={f} /></Section>}
          {!p.readOnly && <Section title="Limit"><LimitRow it={p.it} f={f} readOnly={p.readOnly} /></Section>}
          {/* Later (native): "Show floating timer in this app" goes here, as one switch row. */}
        </>
      )}
    </AppSheet>
  )
}

/** 2 · A compact top, then one switch over a chart area that keeps its height. */
export function AppSwitch(p: DetailProps) {
  const { facts: f, key, today } = useApp(p)
  const { scope } = useLens()
  const [view, setView] = useState<'day' | '7' | '30' | 'pattern'>('day')
  const items: [typeof view, string][] = [['day', 'Today'], ['7', '7 days'], ['30', '30 days'], ['pattern', 'Pattern']]
  if (key !== today) items[0][1] = 'This day'
  return (
    <AppSheet p={p} className="ad2">
      <WorthPill it={p.it} readOnly={p.readOnly} />
      {!f ? <Loading /> : (
        <>
          <Numbers f={f} compact />
          <div className="ad-switch-wrap">
            <SmallSeg value={view} onChange={setView} items={scope.timeline ? items : items.slice(1)} label="Show" full />
            <div className="ad-chart">
              {view === 'day' && scope.timeline ? <AppTimeline it={p.it} dayKey={key} today={today} />
                : view === '7' ? <DayBars f={f} n={7} onClose={p.onClose} height={128} />
                  : view === '30' ? <DayBars f={f} n={30} onClose={p.onClose} height={100} />
                    : <Pattern f={f} height={104} />}
            </div>
          </div>
          {hasInside(p.it, scope.titles) && <Section title="Inside the app"><Inside it={p.it} /></Section>}
          {scope.devices && f.byDevice.length > 1 && <Section title="By device"><ByDevice f={f} /></Section>}
          {!p.readOnly && <Section title="Limit"><LimitRow it={p.it} f={f} readOnly={p.readOnly} /></Section>}
        </>
      )}
    </AppSheet>
  )
}

/** 3 · Cards: the limit and the pattern first, then the day, its history, what's inside, devices. */
export function AppCards(p: DetailProps) {
  const { facts: f, key, today } = useApp(p)
  const { scope } = useLens()
  return (
    <AppSheet p={p} className="ad3">
      <WorthPill it={p.it} readOnly={p.readOnly} />
      {!f ? <Loading /> : (
        <>
          {!p.readOnly && <div className="ad-card"><LimitRow it={p.it} f={f} readOnly={p.readOnly} /></div>}
          <div className="ad-card"><h3 className="ad-h">When you usually use it</h3><Pattern f={f} /></div>
          <div className="ad-card">
            <h3 className="ad-h">{key === today ? 'Today' : 'This day'}</h3>
            <Numbers f={f} compact />
            {scope.timeline && <AppTimeline it={p.it} dayKey={key} today={today} />}
          </div>
          <div className="ad-card"><h3 className="ad-h">Last 7 days</h3><DayBars f={f} n={7} onClose={p.onClose} /></div>
          {hasInside(p.it, scope.titles) && <div className="ad-card"><h3 className="ad-h">Inside the app</h3><Inside it={p.it} /></div>}
          {scope.devices && f.byDevice.length > 1 && <div className="ad-card"><h3 className="ad-h">By device</h3><ByDevice f={f} /></div>}
        </>
      )}
    </AppSheet>
  )
}

/** A small segmented control (kit-styled, labels only): 48 px to touch. */
function SmallSeg<T extends string | number>({ value, onChange, items, label, full }: { value: T; onChange: (v: T) => void; items: [T, string][]; label: string; full?: boolean }) {
  return (
    <div className={cx('ad-seg', full && 'full')} role="radiogroup" aria-label={label}>
      {items.map(([v, l]) => <button key={String(v)} type="button" role="radio" aria-checked={value === v} className={cx('state', value === v && 'on')} onClick={() => onChange(v)}>{l}</button>)}
    </div>
  )
}

export const APPS = [
  { n: 1, name: 'One calm page', C: AppCalm },
  { n: 2, name: 'Compact top and a switch', C: AppSwitch },
  { n: 3, name: 'Cards, limit and pattern first', C: AppCards },
]
