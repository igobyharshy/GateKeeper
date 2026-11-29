import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useStore } from '../store'
import { supabase } from '../supabase'
import { Icon, Item, TimeField, clock12 } from '../components/ui'
import { LockBanner, hashPin, useLock } from '../components/Protection'
import type { Goals, Protection, ProtectionMethod } from '../../../shared/model'
import { fmtDuration } from '../../../shared/stats'

const METHODS: { m: ProtectionMethod; title: string; line: string; icon: string }[] = [
  { m: 'none', title: 'No lock', line: 'Edit any time', icon: 'lock_open' },
  { m: 'cooldown', title: 'Cooldown', line: 'Wait on screen before editing', icon: 'hourglass_bottom' },
  { m: 'pin', title: 'PIN', line: 'Someone else keeps the PIN', icon: 'dialpad' },
  { m: 'typing', title: 'Typing test', line: 'Type random words to edit', icon: 'keyboard' },
  { m: 'timer', title: 'Timer', line: 'Locked until a date and time', icon: 'timer' },
  { m: 'window', title: 'Editing hours', line: 'Editable only at set hours, then locks again', icon: 'schedule' },
]

export default function Settings() {
  const { settings, saveSettings, goals, protection, session, toast } = useStore()
  const lock = useLock()
  const [draft, setDraft] = useState<Protection>(protection)
  const [pin, setPin] = useState('')
  const [editingProtection, setEditingProtection] = useState(false)

  const setGoal = (k: keyof Goals, v: number) => saveSettings({ goals: { ...goals, [k]: Math.max(0, v) } })

  const saveProtection = async () => {
    const p: Protection = { ...draft }
    if (p.method === 'pin') {
      if (pin.length < 4) { toast('PIN needs at least 4 digits'); return }
      p.pinHash = await hashPin(pin)
    }
    if (p.method === 'timer' && !p.lockedUntil) p.lockedUntil = Date.now() + 24 * 3600_000
    await saveSettings({ protection: p })
    lock.relock()
    setEditingProtection(false)
    setPin('')
    toast('Protection saved')
  }

  return (
    <div className="page narrow">
      <div className="tab-header">
        <div>
          <h1 className="display-s">Settings</h1>
          <p className="body-m muted">{session?.user.email}</p>
        </div>
      </div>

      <div className="section-label">You</div>
      <div className="group">
        <div className="item">
          <span className="circle c-primary"><Icon name="person" /></span>
          <div className="text">
            <span className="supporting">Name on the dashboard</span>
            <input className="input sm" defaultValue={settings?.display_name ?? ''} placeholder="Your name" onBlur={(e) => saveSettings({ display_name: e.target.value.trim() || null })} />
          </div>
        </div>
        <Item icon="devices" headline="Devices" supporting="Phone, PC and browsers" trail={<Link to="/devices"><Icon name="chevron_right" className="muted" /></Link>} />
      </div>

      <div className="section-label">Daily goals (they set your stars)</div>
      <div className="group">
        <GoalRow icon="hourglass_bottom" label="Screen time" value={goals.screenMinutes} onChange={(v) => setGoal('screenMinutes', v)} />
        <GoalRow icon="sentiment_dissatisfied" label="Brain rotting at most" value={goals.distractingMinutes} onChange={(v) => setGoal('distractingMinutes', v)} />
        <GoalRow icon="rocket_launch" label="Productive at least" value={goals.productiveMinutes} onChange={(v) => setGoal('productiveMinutes', v)} />
      </div>
      <div className="body-s muted" style={{ padding: '8px 4px' }}>
        3 stars at 85+ points: 50 for staying within the brain-rotting limit, 25 for screen time, 25 for productive time.
      </div>

      <div className="section-label">Day</div>
      <div className="card">
        <TimeField label="Your day starts at" minutes={settings?.day_start_minute ?? 0} onChange={(m) => saveSettings({ day_start_minute: m })} />
        <div className="body-s muted" style={{ marginTop: 8 }}>Late nights count toward the day before until {clock12(settings?.day_start_minute ?? 0)}. Time zone: {settings?.timezone}.</div>
      </div>

      <div className="section-label">Protection</div>
      <LockBanner lock={lock} />
      {!editingProtection ? (
        <div className="group">
          <Item
            icon={METHODS.find((m) => m.m === protection.method)?.icon}
            iconClass="c-primary"
            headline={METHODS.find((m) => m.m === protection.method)?.title}
            supporting="Guards block sets and this setting"
            trail={<button className="btn tonal" disabled={lock.locked} onClick={() => { setDraft(protection); setEditingProtection(true) }}>Change</button>}
          />
        </div>
      ) : (
        <div className="stack">
          <div className="group">
            {METHODS.map((m) => (
              <Item key={m.m} icon={m.icon} headline={m.title} supporting={m.line} selected={draft.method === m.m} onClick={() => setDraft({ ...draft, method: m.m })}
                trail={draft.method === m.m ? <Icon name="check_circle" className="primary-text" /> : undefined} />
            ))}
          </div>
          <div className="card stack" style={{ gap: 12 }}>
            {draft.method === 'cooldown' && (
              <div className="chips">
                {[1, 2, 3, 5, 10, 15, 30].map((n) => (
                  <button key={n} className={`chip ${(draft.cooldownMinutes ?? 15) === n ? 'on' : ''}`} onClick={() => setDraft({ ...draft, cooldownMinutes: n })}>{n} min</button>
                ))}
              </div>
            )}
            {draft.method === 'pin' && (
              <div className="field"><label>New PIN (4–8 digits)</label><input className="input" type="password" inputMode="numeric" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))} /></div>
            )}
            {draft.method === 'typing' && (
              <div className="chips">
                {[15, 30, 50, 100].map((n) => (
                  <button key={n} className={`chip ${(draft.typingWords ?? 30) === n ? 'on' : ''}`} onClick={() => setDraft({ ...draft, typingWords: n })}>{n} words</button>
                ))}
              </div>
            )}
            {draft.method === 'timer' && (
              <div className="field">
                <label>Locked until</label>
                <input className="input" type="datetime-local" onChange={(e) => setDraft({ ...draft, lockedUntil: new Date(e.target.value).getTime() })} />
                <div className="body-s muted">You can't end a timer early.</div>
              </div>
            )}
            {draft.method === 'window' && (
              <div className="row wrap">
                <div className="grow"><TimeField label="Editable from" minutes={draft.windowFrom ?? 20 * 60} onChange={(m) => setDraft({ ...draft, windowFrom: m })} /></div>
                <div className="grow"><TimeField label="Until" minutes={draft.windowTo ?? 20 * 60 + 30} onChange={(m) => setDraft({ ...draft, windowTo: m })} /></div>
              </div>
            )}
            <div className="row">
              <span className="spacer" />
              <button className="btn text" onClick={() => setEditingProtection(false)}>Cancel</button>
              <button className="btn filled" onClick={saveProtection}>Save</button>
            </div>
          </div>
        </div>
      )}

      <div className="section-label">Account</div>
      <div className="group">
        <Item icon="logout" headline="Sign out" onClick={() => supabase.auth.signOut()} />
      </div>
      <div style={{ height: 24 }} />
    </div>
  )
}

function GoalRow({ icon, label, value, onChange }: { icon: string; label: string; value: number; onChange: (v: number) => void }) {
  const step = 15
  return (
    <div className="item">
      <span className="circle c-high"><Icon name={icon} /></span>
      <div className="text"><span className="headline">{label}</span><span className="supporting">{fmtDuration(value * 60)} a day</span></div>
      <button className="icon-btn" aria-label="Less" onClick={() => onChange(Math.max(step, value - step))}><Icon name="remove" /></button>
      <button className="icon-btn" aria-label="More" onClick={() => onChange(value + step)}><Icon name="add" /></button>
    </div>
  )
}
