import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useStore } from '../store'
import { addDays, iso, today, useUsage, type Usage } from '../usage'
import { Cookie, Icon, KIND_COLOR, KIND_LABEL, Stars } from '../components/ui'
import { UNCATEGORIZED, categorize, computeDay, fmtDuration, isBrowserWindow, subjectOf } from '../../../shared/stats'
import type { CategoryKind, Device } from '../../../shared/model'
import type { CategoryIndex, DayStats } from '../../../shared/stats'

const KINDS: CategoryKind[] = ['productive', 'neutral', 'distracting']

export function dayLabel(d: Date, dsm: number): string {
  const t = today(dsm)
  if (iso(d) === iso(t)) return 'Today'
  if (iso(d) === iso(addDays(t, -1))) return 'Yesterday'
  return d.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })
}

export function DayPicker({ date, setDate, dsm }: { date: Date; setDate: (d: Date) => void; dsm: number }) {
  const isToday = iso(date) === iso(today(dsm))
  return (
    <div className="row" style={{ gap: 4 }}>
      <button className="icon-btn" aria-label="Previous day" onClick={() => setDate(addDays(date, -1))}><Icon name="chevron_left" /></button>
      <span className="title-m" style={{ minWidth: 120, textAlign: 'center' }}>{dayLabel(date, dsm)}</span>
      <button className="icon-btn" aria-label="Next day" disabled={isToday} style={{ opacity: isToday ? 0.3 : 1 }} onClick={() => setDate(addDays(date, 1))}><Icon name="chevron_right" /></button>
    </div>
  )
}

export default function Dashboard({ embed }: { embed?: boolean }) {
  const { settings, devices, catIndex, goals, session } = useStore()
  const dsm = settings?.day_start_minute ?? 0
  const [date, setDate] = useState(() => today(dsm))
  const u = useUsage(date)
  const nav = useNavigate()
  const name = settings?.display_name || session?.user.email?.split('@')[0] || ''
  const hasData = u.week.some((w) => w.stats.totalS > 0)

  return (
    <div className="page">
      <div className="tab-header">
        <div>
          <h1 className="display-s">{greeting()}{name ? `, ${name}` : ''}</h1>
          <p className="body-m muted">{hasData ? 'Your time across every device' : 'Connect a device to start seeing your time'}</p>
        </div>
        <DayPicker date={date} setDate={setDate} dsm={dsm} />
      </div>

      {!hasData && !u.loading ? (
        <NoData devices={devices} onConnect={() => nav('/devices')} />
      ) : (
        <div className="grid two" style={{ alignItems: 'start' }}>
          <div className="grid">
            <ScoreCard u={u} />
            <TimeCard stats={u.day.stats} goals={goals} />
            <DevicesCard stats={u.day.stats} devices={devices} />
            <HoursCard u={u} idx={catIndex} />
          </div>
          <div className="grid">
            <CategoryTreeCard stats={u.day.stats} idx={catIndex} />
            <TopItemsCard stats={u.day.stats} idx={catIndex} embed={embed} />
            <WeekCard u={u} date={date} setDate={setDate} />
          </div>
        </div>
      )}
    </div>
  )
}

function greeting() {
  const h = new Date().getHours()
  return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

function NoData({ devices, onConnect }: { devices: Device[]; onConnect: () => void }) {
  return (
    <div className="card big">
      <div className="empty">
        <div className="blob"><Icon name="devices" /></div>
        <div className="headline-s">{devices.length ? 'Waiting for your first sync' : 'No devices yet'}</div>
        <div className="body-m muted" style={{ maxWidth: 420 }}>
          Install Gatekeeper on your phone, your Windows PC or your browser. Your time shows up here a minute after each sync.
        </div>
        <button className="btn filled big" style={{ marginTop: 16 }} onClick={onConnect}><Icon name="add" /> Connect a device</button>
      </div>
    </div>
  )
}

function ScoreCard({ u }: { u: Usage }) {
  const s = u.day.score
  const word = s.stars === 3 ? 'Great day' : s.stars === 2 ? 'Good day' : s.stars === 1 ? 'Could be better' : 'Rough day'
  return (
    <div className="card big tinted">
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <div className="grow stack" style={{ gap: 4 }}>
          <Stars n={s.stars} />
          <div className="headline-m">{word}</div>
          <div className="body-m" style={{ opacity: 0.85 }}>Score {s.score} of 100</div>
        </div>
        <Cookie size={88} icon={s.stars >= 2 ? 'sentiment_very_satisfied' : 'self_improvement'} bg="var(--primary)" fg="var(--on-primary)" />
      </div>
      <div className="grid three" style={{ marginTop: 20, gap: 8 }}>
        <Mini label="Level" value={u.level.name} sub={`${u.avgScore} avg · 7 days`} />
        <Mini label="Streak" value={`${u.streak} ${u.streak === 1 ? 'day' : 'days'}`} sub="2+ stars in a row" />
        <Mini label="Distracting" value={`${Math.round(s.parts.distracting * 2)}%`} sub="of the goal kept" />
      </div>
      <div className="body-s" style={{ marginTop: 12, opacity: 0.8 }}>{u.level.line}</div>
    </div>
  )
}

function Mini({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div style={{ background: 'color-mix(in srgb, var(--card) 55%, transparent)', borderRadius: 16, padding: '12px 14px' }}>
      <div className="label-m" style={{ opacity: 0.8 }}>{label}</div>
      <div className="title-l">{value}</div>
      <div className="body-s" style={{ opacity: 0.75 }}>{sub}</div>
    </div>
  )
}

function TimeCard({ stats, goals }: { stats: DayStats; goals: { screenMinutes: number; distractingMinutes: number; productiveMinutes: number } }) {
  const total = stats.totalS || 1
  return (
    <div className="card">
      <div className="label-m muted">Screen time</div>
      <div className="row" style={{ alignItems: 'baseline', gap: 12 }}>
        <span className="display-m">{fmtDuration(stats.totalS)}</span>
        <span className="body-m muted">of {fmtDuration(goals.screenMinutes * 60)} goal</span>
      </div>
      <div className="split" style={{ marginTop: 16 }}>
        {KINDS.map((k) => <div key={k} style={{ flexGrow: stats.byKind[k] / total, background: KIND_COLOR[k] }} />)}
      </div>
      <div className="stack" style={{ marginTop: 16, gap: 12 }}>
        {KINDS.map((k) => {
          const goal = k === 'distracting' ? goals.distractingMinutes : k === 'productive' ? goals.productiveMinutes : 0
          const v = stats.byKind[k]
          return (
            <div key={k} className="row">
              <span className="dot" style={{ background: KIND_COLOR[k] }} />
              <span className="body-m grow">{KIND_LABEL[k]}</span>
              <span className="title-s">{fmtDuration(v)}</span>
              {goal > 0 && (
                <span className={`status-chip ${k === 'distracting' ? (v / 60 > goal ? 'kind-distracting' : '') : v / 60 >= goal ? 'kind-productive' : ''}`}>
                  {k === 'distracting' ? `limit ${fmtDuration(goal * 60)}` : `goal ${fmtDuration(goal * 60)}`}
                </span>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

const DEVICE_ICON: Record<string, string> = { android: 'smartphone', windows: 'computer', chrome: 'public', firefox: 'public', edge: 'public', web: 'public', other: 'devices' }

function DevicesCard({ stats, devices }: { stats: DayStats; devices: Device[] }) {
  const used = devices.filter((d) => (stats.byDevice.get(d.id) ?? 0) > 0)
  return (
    <div className="card">
      <div className="row between">
        <div className="title-m">By device</div>
        <Link to="/devices" className="label-l">Manage</Link>
      </div>
      <div className="grid three" style={{ marginTop: 12, gap: 8 }}>
        <Big icon="smartphone" label="Phone" value={fmtDuration(stats.byGroup.phone)} cls="c-secondary" />
        <Big icon="computer" label="PC" value={fmtDuration(stats.byGroup.pc)} cls="c-primary" />
      </div>
      {used.length > 0 && (
        <div className="stack" style={{ marginTop: 12, gap: 4 }}>
          {used.map((d) => (
            <div key={d.id} className="row body-m">
              <span className="icon muted" style={{ fontSize: 18 }}>{DEVICE_ICON[d.kind] ?? 'devices'}</span>
              <span className="grow">{d.name}</span>
              <span className="muted">{fmtDuration(stats.byDevice.get(d.id) ?? 0)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function Big({ icon, label, value, cls }: { icon: string; label: string; value: string; cls: string }) {
  return (
    <div className="row" style={{ background: 'var(--surface)', borderRadius: 16, padding: 12 }}>
      <span className={`circle ${cls}`}><Icon name={icon} /></span>
      <div>
        <div className="label-m muted">{label}</div>
        <div className="title-l">{value}</div>
      </div>
    </div>
  )
}

function HoursCard({ u, idx }: { u: Usage; idx: CategoryIndex }) {
  const { devices } = useStore()
  const devMap = useMemo(() => new Map(devices.map((d) => [d.id, d])), [devices])
  const perHour = u.hours.map((h) => computeDay(h.rows, idx, devMap))
  const max = Math.max(1, ...perHour.map((p) => p.totalS))
  return (
    <div className="card">
      <div className="title-m">Through the day</div>
      <div className="hours" style={{ marginTop: 16 }}>
        {perHour.map((p, h) => (
          <div key={h} className="h" title={`${h}:00 · ${fmtDuration(p.totalS)}`} style={{ height: `${Math.max(3, (p.totalS / max) * 100)}%` }}>
            {KINDS.map((k) => <div key={k} style={{ flexGrow: p.byKind[k], background: KIND_COLOR[k] }} />)}
          </div>
        ))}
      </div>
      <div className="row between body-s muted" style={{ marginTop: 6 }}>
        <span>12 AM</span><span>6 AM</span><span>12 PM</span><span>6 PM</span><span>11 PM</span>
      </div>
    </div>
  )
}

function CategoryTreeCard({ stats, idx }: { stats: DayStats; idx: CategoryIndex }) {
  const [open, setOpen] = useState<Set<string>>(() => new Set((idx.children.get(null) ?? []).map((c) => c.id)))
  const toggle = (id: string) => setOpen((o) => { const n = new Set(o); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const total = stats.totalS || 1
  const rows: React.ReactElement[] = []
  const walk = (parent: string | null, depth: number) => {
    const kids = [...(idx.children.get(parent) ?? [])].sort((a, b) => (stats.byCategory.get(b.id) ?? 0) - (stats.byCategory.get(a.id) ?? 0))
    for (const c of kids) {
      const s = stats.byCategory.get(c.id) ?? 0
      if (s === 0) continue
      const hasKids = (idx.children.get(c.id) ?? []).some((k) => (stats.byCategory.get(k.id) ?? 0) > 0)
      rows.push(
        <div key={c.id} className="item clickable" style={{ ['--depth' as string]: depth } as React.CSSProperties} onClick={() => hasKids && toggle(c.id)}>
          <span className={`icon twisty ${open.has(c.id) ? 'open' : ''}`} style={{ visibility: hasKids ? 'visible' : 'hidden' }}>chevron_right</span>
          <span className="dot" style={{ background: c.color || KIND_COLOR[c.kind] }} />
          <div className="text">
            <span className="headline">{c.name}</span>
            <div className="bar-track" style={{ marginTop: 4 }}><div style={{ width: `${(s / total) * 100}%`, background: c.color || KIND_COLOR[c.kind] }} /></div>
          </div>
          <span className="trail">{fmtDuration(s)}</span>
        </div>,
      )
      if (open.has(c.id)) walk(c.id, depth + 1)
    }
  }
  walk(null, 0)
  const unc = stats.byCategory.get(UNCATEGORIZED) ?? 0
  return (
    <div className="card" style={{ padding: '20px 8px 12px' }}>
      <div className="row between" style={{ padding: '0 12px 8px' }}>
        <div className="title-m">Category tree</div>
        <Link to="/categories" className="label-l">Edit</Link>
      </div>
      <div className="tree">
        {unc > 0 && (
          <Link to="/activity?filter=uncategorized" className="item clickable" style={{ color: 'inherit' }}>
            <span className="icon twisty" style={{ visibility: 'hidden' }}>chevron_right</span>
            <span className="dot" style={{ background: 'var(--uncategorized)' }} />
            <div className="text">
              <span className="headline">Uncategorized</span>
              <div className="bar-track" style={{ marginTop: 4 }}><div style={{ width: `${(unc / total) * 100}%`, background: 'var(--uncategorized)' }} /></div>
            </div>
            <span className="trail">{fmtDuration(unc)}</span>
          </Link>
        )}
        {rows}
        {rows.length === 0 && unc === 0 && <div className="body-m muted" style={{ padding: 12 }}>Nothing yet today.</div>}
      </div>
    </div>
  )
}

function TopItemsCard({ stats, idx, embed }: { stats: DayStats; idx: CategoryIndex; embed?: boolean }) {
  const top = stats.items.slice(0, 8)
  const total = stats.totalS || 1
  return (
    <div className="card" style={{ padding: '20px 8px 12px' }}>
      <div className="row between" style={{ padding: '0 12px 8px' }}>
        <div className="title-m">Top apps and sites</div>
        <Link to={embed ? '/activity?embed=android' : '/activity'} className="label-l">See all</Link>
      </div>
      {top.map((it) => {
        const c = idx.byId.get(it.categoryId)
        const color = c ? c.color || KIND_COLOR[c.kind] : 'var(--uncategorized)'
        return (
          <div key={it.key} className="item">
            <span className="circle sm c-high"><Icon name={it.source === 'web' ? 'public' : it.source === 'app' ? 'smartphone' : 'desktop_windows'} /></span>
            <div className="text">
              <span className="headline">{it.label}</span>
              <span className="supporting">{c?.name ?? 'Uncategorized'}</span>
            </div>
            <div style={{ width: 64 }} className="hidden-sm"><div className="bar-track"><div style={{ width: `${(it.seconds / total) * 100}%`, background: color }} /></div></div>
            <span className="trail">{fmtDuration(it.seconds)}</span>
          </div>
        )
      })}
      {top.length === 0 && <div className="body-m muted" style={{ padding: 12 }}>Nothing yet.</div>}
    </div>
  )
}

function WeekCard({ u, date, setDate }: { u: Usage; date: Date; setDate: (d: Date) => void }) {
  const max = Math.max(1, ...u.week.map((w) => w.stats.totalS))
  return (
    <div className="card">
      <div className="row between">
        <div className="title-m">Last 7 days</div>
        <span className="body-s muted">{fmtDuration(u.week.reduce((a, w) => a + w.stats.totalS, 0) / 7)} a day</span>
      </div>
      <div className="week" style={{ marginTop: 16, height: 190 }}>
        {u.week.map((w) => (
          <div key={w.key} className={`col ${w.key === iso(date) ? 'sel' : ''}`} onClick={() => setDate(w.date)}>
            <span className="body-s muted">{w.stats.totalS ? fmtDuration(w.stats.totalS) : ''}</span>
            <div className="stack-bar" style={{ height: Math.max(6, (w.stats.totalS / max) * 110) }}>
              {KINDS.map((k) => <div key={k} style={{ flexGrow: w.stats.byKind[k], background: KIND_COLOR[k] }} />)}
            </div>
            <Stars n={w.score.stars} small />
            <span className="label-m muted">{w.date.toLocaleDateString([], { weekday: 'narrow' })}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

/** Used by Activity to show which items are browser windows replaced by site detail. */
export { categorize, subjectOf, isBrowserWindow }
