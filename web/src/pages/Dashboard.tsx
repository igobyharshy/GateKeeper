import { useNavigate } from 'react-router-dom'
import { useStore } from '../store'
import { pausedLine, whenLine } from '../../../shared/phone'
import { host } from '../supabase'
import { openPath } from '../nav'
import { addKey, dayLabel, todayKey, useDays, useEvents, parseIso, type DayData } from '../data'
import { average, fmtDuration, levelFor, LEVELS, streak } from '../../../shared/stats'
import { Icon } from '../ui/Icon'
import { Btn, Empty, Stars, cx } from '../ui/kit'
import { HourChart } from '../report/charts'
import { CategoryBreakdown, RatingSplit, Trend, UsageList, deviceIcon, machineParts, machinesOf, shortDevice } from '../report/parts'

function greeting() {
  const h = new Date().getHours()
  return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

export default function Dashboard() {
  const { settings, session, catIndex, deviceMap, devices, goals, blockSets, phoneProfiles } = useStore()
  const nav = useNavigate()
  const onPhone = host() === 'android'
  const dsm = settings?.day_start_minute ?? 0
  const today = todayKey(dsm)
  const { days, loading, error } = useDays(addKey(today, -7), addKey(today, 1))
  const { events } = useEvents(today)
  const name = settings?.display_name || session?.user.email?.split('@')[0] || ''

  const t = days.find((d) => d.key === today)
  const past = days.filter((d) => d.key < today && d.score)
  const avg = average(past.map((d) => d.score!.score))
  const level = past.length ? levelFor(avg) : null
  const yesterday = days.find((d) => d.key === addKey(today, -1))
  const strk = streak(days.map((d) => d.score?.stars ?? null), (t?.score?.stars ?? 0) >= 3)

  return (
    <>
      <div className="page-head">
        <div className="title">
          <h1 className="t-hl">{greeting()}{name ? `, ${name}` : ''}</h1>
          <span className="t-bm c-muted">{parseIso(today).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })}</span>
        </div>
        <div className="actions">
          <Btn kind="tonal" icon="insights" onClick={() => nav(`/reports/day/${today}`)}>Today's report</Btn>
        </div>
      </div>

      {error && <div className="notice"><Icon name="warn" /><span className="t-bm">Couldn't load your usage: {error}</span></div>}

      {!loading && days.every((d) => !d.stats.totalS) ? (
        <div className="card pad">
          <Empty icon="devices" title="No usage yet" body="Install Gatekeeper on your phone, PC or browser and sign in with this account. Time shows up here within a minute."
            action={<Btn icon="download" onClick={() => nav('/settings/devices')} style={{ marginTop: 12 }}>Get the apps</Btn>} />
        </div>
      ) : (
        <>
          <div className="dash-cols">
            <div className="dash-col">
              <div className="o1">
                <TodayCard t={t} level={level} avg={avg} streak={strk} yesterday={yesterday} loading={loading} />
              </div>
              <div className="o3">
                <div className="card pad">
                  <div className="card-head"><span className="t-tm">Today, hour by hour</span><span className="t-bs c-muted">Coloured by your ratings</span></div>
                  <HourChart events={events} idx={catIndex} devices={deviceMap} dayStart={dsm} nowHour={new Date(Date.now() - dsm * 60_000).getHours()} />
                </div>
              </div>
              <div className="o5">
                <WeekCard days={days} today={today} />
              </div>
              <div className="o7">
                <div className="card pad">
                  <div className="card-head"><span className="t-tm">Blocking</span><Btn kind="text" onClick={() => openPath(nav, onPhone ? '/blocking/phone' : '/blocking')}>Manage</Btn></div>
                  {blockSets.length + phoneProfiles.length === 0 ? (
                    <div className="t-bm c-muted">Nothing blocked yet. Add a profile for your phone or your browsers.</div>
                  ) : (
                    <div className="rows flat">
                      {(() => {
                        const phone = phoneProfiles.map((r) => ({ key: r.id, to: `/blocking/phone/${r.device_id}/${r.id}`, icon: 'phone' as const, name: r.data.name, on: !pausedLine(r.data), line: pausedLine(r.data) ?? whenLine(r.data) }))
                        const computer = blockSets.map((b) => ({ key: b.id, to: `/blocking/browser/${b.id}`, icon: 'web' as const, name: b.name, on: b.enabled, line: b.enabled ? (b.config.allowanceMinutes ? `${b.config.allowanceMinutes} min a day` : 'Always blocked') : 'Off' }))
                        // This device's blocking first.
                        return onPhone ? [...phone, ...computer] : [...computer, ...phone]
                      })().slice(0, 6).map((x) => (
                        <button key={x.key} className="r click" onClick={() => openPath(nav, x.to)}>
                          <span className={cx('lead-icon sm', x.on && 'on')}><Icon name={x.icon} /></span>
                          <span className="text"><span className="t-bl ellipsis">{x.name}</span><span className="t-bs c-muted ellipsis">{x.line}</span></span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
            <div className="dash-col">
              <div className="o2">
                <div className="grid stats">
                  <Stat icon="hourglass" label="Screen time" value={fmtDuration(t?.score ? t.score.screenMin * 60 : 0)} sub={`Goal ${fmtDuration(goals.screenMinutes * 60)} · rated 6+ doesn't count`} pct={(t?.score?.screenMin ?? 0) / goals.screenMinutes} />
                  <Stat icon="warn" label="Low-rated time" value={fmtDuration(t?.stats.lowS ?? 0)} sub={`Budget ${fmtDuration(goals.distractingMinutes * 60)} (weighted ${fmtDuration((t?.score?.lowMin ?? 0) * 60)})`} pct={(t?.score?.lowMin ?? 0) / goals.distractingMinutes} bad />
                  <Stat icon="trophy" label="Well spent" value={fmtDuration(t?.stats.goodS ?? 0)} sub="Categories you rated 6 or more" />
                  {machinesOf(devices).filter((m) => (t?.stats.byMachine.get(m.machine.id) ?? 0) >= 60).slice(0, 3).map((m) => (
                    <Stat key={m.machine.id} icon={deviceIcon(m.machine.kind)} label={shortDevice(m.machine)} value={fmtDuration(t?.stats.byMachine.get(m.machine.id) ?? 0)} sub={t ? machineParts(m, t.stats) : ''} />
                  ))}
                </div>
              </div>
              <div className="o4">
                <div className="card pad">
                  <div className="card-head"><span className="t-tm">Top apps and sites today</span><Btn kind="text" onClick={() => nav(`/reports/day/${today}`)}>See all</Btn></div>
                  <UsageList items={t?.stats.items ?? []} total={t?.stats.totalS ?? 0} devices={deviceMap} idx={catIndex} limit={6} />
                </div>
              </div>
              <div className="o6">
                <div className="card pad">
                  <div className="card-head"><span className="t-tm">Categories today</span><Btn kind="text" onClick={() => nav('/categories')}>Edit</Btn></div>
                  {t && t.stats.totalS > 0 ? <CategoryBreakdown stats={t.stats} idx={catIndex} /> : <div className="t-bm c-muted">Nothing yet today.</div>}
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </>
  )
}

function TodayCard({ t, level, avg, streak, yesterday, loading }: { t?: DayData; level: ReturnType<typeof levelFor> | null; avg: number; streak: number; yesterday?: DayData; loading: boolean }) {
  if (loading && !t) return <div className="card skeleton" style={{ minHeight: 260 }} />
  const total = t?.stats.totalS ?? 0
  return (
    <div className="card pad hi" style={{ gap: 16 }}>
      <div className="row gap-16 wrap">
        <div className="col grow">
          <span className="t-bm c-muted">Today across all devices</span>
          <span style={{ font: '400 44px/52px var(--font)', letterSpacing: -0.5 }} className="t-num">{fmtDuration(total)}</span>
          <span className="row gap-8 t-bs">
            {yesterday?.stats.totalS ? <><Trend now={total} before={yesterday.stats.totalS} /><span className="c-muted">vs yesterday ({fmtDuration(yesterday.stats.totalS)})</span></> : null}
          </span>
        </div>
        <div className="col" style={{ alignItems: 'flex-end', gap: 4 }}>
          <Stars n={t?.score ? t.score.stars : null} size={26} />
          <span className="t-bs c-muted">{t?.score ? `${t.score.score} of 100 so far` : 'No time yet'}</span>
          {streak > 0 && <span className="row gap-4 t-ll"><Icon name="flame" size={18} />{streak}-day streak</span>}
        </div>
      </div>
      {t && total > 0 && <RatingSplit stats={t.stats} />}
      <div className="col gap-8">
        <div className="row gap-8">
          <Icon name="trophy" size={20} />
          <span className="t-tm grow">{level ? level.name : 'Your level'}</span>
          {level && <span className="t-bs c-muted">7-day average {Math.round(avg)}/100</span>}
        </div>
        <div className="ladder" aria-label="Level">
          {LEVELS.map((l) => <i key={l.n} className={cx(level && l.n < level.n && 'on', level && l.n === level.n && 'cur')} title={l.name} />)}
        </div>
        <div className="row t-bs c-muted" style={{ justifyContent: 'space-between' }}><span>{LEVELS[0].name}</span><span>{LEVELS[5].name}</span></div>
        <span className="t-bm">{level ? level.line : 'Your level shows up after a full day of tracking.'}</span>
      </div>
    </div>
  )
}

function Stat({ icon, label, value, sub, pct, bad }: { icon: Parameters<typeof Icon>[0]['name']; label: string; value: string; sub?: string; pct?: number; bad?: boolean }) {
  const over = pct != null && pct > 1
  return (
    <div className="stat">
      <span className="row gap-8 t-bs"><Icon name={icon} size={18} />{label}</span>
      <span className="big" style={over && bad ? { color: 'var(--r-rot)' } : undefined}>{value}</span>
      {pct != null && <div className="split" style={{ height: 6 }}><i style={{ width: `${Math.min(100, pct * 100)}%`, background: over ? 'var(--r-rot)' : 'var(--primary)' }} /></div>}
      {sub && <span className="t-bs">{sub}</span>}
    </div>
  )
}

function WeekCard({ days, today }: { days: DayData[]; today: string }) {
  const nav = useNavigate()
  const last7 = days.slice(-7)
  const max = Math.max(3600, ...last7.map((d) => d.stats.totalS))
  return (
    <div className="card pad">
      <div className="card-head"><span className="t-tm">Last 7 days</span><Btn kind="text" onClick={() => nav('/reports?view=weekly')}>Weekly</Btn></div>
      <div className="days7">
        {last7.map((d) => (
          <button key={d.key} className={cx('day7 click', d.key === today && 'sel')} onClick={() => nav(`/reports/day/${d.key}`)}>
            <span className="t-bs c-muted">{d.key === today ? 'Today' : d.key === addKey(today, -1) ? 'Yest.' : parseIso(d.key).toLocaleDateString([], { weekday: 'short' })}</span>
            <span className="barbox"><i className={d.stats.totalS ? '' : 'none'} style={{ height: `${(d.stats.totalS / max) * 100}%` }} /></span>
            <span className="t-ls t-num">{d.stats.totalS ? fmtDuration(d.stats.totalS) : '–'}</span>
            <span className="stars-full"><Stars n={d.score ? d.score.stars : null} size={11} label={false} /></span>
            <span className="stars-short t-bs">{d.score ? <>{d.score.stars}<Icon name="star" size={12} /></> : ''}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
