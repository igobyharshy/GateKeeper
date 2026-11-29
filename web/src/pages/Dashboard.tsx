import { useNavigate } from 'react-router-dom'
import { useStore } from '../store'
import { addKey, dayLabel, todayKey, useDays, useEvents, parseIso, type DayData } from '../data'
import { average, fmtDuration, levelFor, LEVELS, streak } from '../../../shared/stats'
import { Icon } from '../ui/Icon'
import { Btn, Empty, Stars, cx } from '../ui/kit'
import { HourChart } from '../report/charts'
import { CategoryBreakdown, RatingSplit, Trend, UsageList, deviceIcon, shortDevice } from '../report/parts'

function greeting() {
  const h = new Date().getHours()
  return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

export default function Dashboard() {
  const { settings, session, catIndex, deviceMap, devices, goals, blockSets } = useStore()
  const nav = useNavigate()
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
          <div className="grid dash">
            <TodayCard t={t} level={level} avg={avg} streak={strk} yesterday={yesterday} loading={loading} />
            <div className="grid stats">
              <Stat icon="hourglass" label="Screen time" value={fmtDuration(t?.score ? t.score.screenMin * 60 : 0)} sub={`Goal ${fmtDuration(goals.screenMinutes * 60)} · rated 6+ doesn't count`} pct={(t?.score?.screenMin ?? 0) / goals.screenMinutes} />
              <Stat icon="warn" label="Low-rated time" value={fmtDuration(t?.stats.lowS ?? 0)} sub={`Budget ${fmtDuration(goals.distractingMinutes * 60)} (weighted ${fmtDuration((t?.score?.lowMin ?? 0) * 60)})`} pct={(t?.score?.lowMin ?? 0) / goals.distractingMinutes} bad />
              <Stat icon="trophy" label="Well spent" value={fmtDuration(t?.stats.goodS ?? 0)} sub="Categories you rated 6 or more" />
              {devices.filter((d) => (t?.stats.byDevice.get(d.id) ?? 0) > 0).slice(0, 3).map((d) => (
                <Stat key={d.id} icon={deviceIcon(d.kind)} label={shortDevice(d)} value={fmtDuration(t?.stats.byDevice.get(d.id) ?? 0)} sub={d.kind === 'android' ? 'Phone' : d.kind === 'windows' ? 'Apps and windows' : 'Websites'} />
              ))}
            </div>
          </div>

          <div className="grid report">
            <div className="card pad">
              <div className="card-head"><span className="t-tm">Today, hour by hour</span><span className="t-bs c-muted">Coloured by your ratings</span></div>
              <HourChart events={events} idx={catIndex} dayStart={dsm} nowHour={new Date(Date.now() - dsm * 60_000).getHours()} />
            </div>
            <div className="card pad">
              <div className="card-head"><span className="t-tm">Top apps and sites today</span><Btn kind="text" onClick={() => nav(`/reports/day/${today}`)}>See all</Btn></div>
              <UsageList items={t?.stats.items ?? []} total={t?.stats.totalS ?? 0} devices={deviceMap} idx={catIndex} limit={6} />
            </div>
          </div>

          <div className="grid three">
            <WeekCard days={days} today={today} />
            <div className="card pad">
              <div className="card-head"><span className="t-tm">Categories today</span><Btn kind="text" onClick={() => nav('/categories')}>Edit</Btn></div>
              {t && t.stats.totalS > 0 ? <CategoryBreakdown stats={t.stats} idx={catIndex} /> : <div className="t-bm c-muted">Nothing yet today.</div>}
            </div>
            <div className="card pad">
              <div className="card-head"><span className="t-tm">Blocking</span><Btn kind="text" onClick={() => nav('/blocking')}>Manage</Btn></div>
              {blockSets.length === 0 ? (
                <div className="t-bm c-muted">No block sets yet. Block sites, YouTube channels or a keyword on one site.</div>
              ) : (
                <div className="rows flat">
                  {blockSets.slice(0, 5).map((b) => (
                    <button key={b.id} className="r click" onClick={() => nav(`/blocking/${b.id}`)}>
                      <span className={cx('lead-icon sm')} style={b.enabled ? { background: 'var(--error-container)', color: 'var(--on-error-container)' } : undefined}><Icon name="block" /></span>
                      <span className="text"><span className="t-bl ellipsis">{b.name}</span><span className="t-bs c-muted">{b.enabled ? (b.config.allowanceMinutes ? `${b.config.allowanceMinutes} min a day` : 'Always blocked') : 'Off'}</span></span>
                    </button>
                  ))}
                </div>
              )}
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
            <span className="t-bs c-muted">{dayLabel(d.key, today).split(' ')[0].replace('Yesterday', 'Yest.')}</span>
            <span className="barbox"><i className={d.stats.totalS ? '' : 'none'} style={{ height: `${(d.stats.totalS / max) * 100}%` }} /></span>
            <span className="t-ls t-num">{d.stats.totalS ? fmtDuration(d.stats.totalS) : '–'}</span>
            <Stars n={d.score ? d.score.stars : null} size={11} label={false} />
          </button>
        ))}
      </div>
    </div>
  )
}
