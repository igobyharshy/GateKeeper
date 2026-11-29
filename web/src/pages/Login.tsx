import { useState } from 'react'
import { supabase } from '../supabase'
import { Cookie, Icon } from '../components/ui'

export default function Login() {
  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setMsg(null)
    const res = mode === 'in'
      ? await supabase.auth.signInWithPassword({ email, password })
      : await supabase.auth.signUp({ email, password, options: { emailRedirectTo: location.origin } })
    setBusy(false)
    if (res.error) setMsg({ text: res.error.message, bad: true })
    else if (mode === 'up' && !res.data.session) setMsg({ text: 'Check your email to confirm, then sign in.' })
  }

  return (
    <div style={{ minHeight: '100%', display: 'grid', placeItems: 'center', padding: 24, background: 'var(--surface)' }}>
      <form onSubmit={submit} className="stack" style={{ width: 'min(400px, 100%)', gap: 16 }}>
        <div style={{ alignSelf: 'center', marginBottom: 16 }}>
          <Cookie size={160} icon="shield" bg="var(--primary-container)" fg="var(--primary)" lobes={12} iconSize={56} />
        </div>
        <h1 className="display-s" style={{ margin: 0 }}>Gatekeeper</h1>
        <p className="body-l muted" style={{ margin: 0 }}>Your time on every device, in one place.</p>
        <div className="segmented" style={{ marginTop: 8 }}>
          <button type="button" className={mode === 'in' ? 'on' : ''} onClick={() => setMode('in')}>{mode === 'in' && <Icon name="check" />}Sign in</button>
          <button type="button" className={mode === 'up' ? 'on' : ''} onClick={() => setMode('up')}>{mode === 'up' && <Icon name="check" />}Create account</button>
        </div>
        <div className="field"><label>Email</label><input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div className="field"><label>Password</label><input className="input" type="password" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} minLength={6} required value={password} onChange={(e) => setPassword(e.target.value)} /></div>
        {msg && <div className={`body-m ${msg.bad ? 'error-text' : 'primary-text'}`}>{msg.text}</div>}
        <button className="btn filled big block" disabled={busy}>{busy ? 'Please wait…' : mode === 'in' ? 'Sign in' : 'Create account'}</button>
      </form>
    </div>
  )
}
