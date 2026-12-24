import { useState } from 'react'
import { supabase } from '../supabase'
import { Icon } from '../ui/Icon'
import { Btn, Field, Seg } from '../ui/kit'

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
    if (res.error) setMsg({ text: res.error.message === 'Invalid login credentials' ? 'Wrong email or password.' : res.error.message, bad: true })
    else if (mode === 'up' && !res.data.session) setMsg({ text: 'Check your email to confirm, then sign in.' })
  }

  return (
    <div className="signin">
      <form onSubmit={submit} className="signin-card">
        <div className="row gap-12"><span className="brand-logo big" style={{ width: 40, height: 40, borderRadius: 12 }}><Icon name="shield" /></span><h1 className="t-hs" style={{ margin: 0 }}>Gatekeeper</h1></div>
        <span className="t-bl c-muted">Your time on every device, in one place.</span>
        <Seg value={mode} onChange={setMode} items={[{ value: 'in', label: 'Sign in' }, { value: 'up', label: 'Create account' }]} />
        <Field label="Email" type="email" value={email} onChange={setEmail} autoComplete="username" autoFocus />
        <Field label="Password" type="password" value={password} onChange={setPassword} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} />
        {msg && <span className={`t-bm ${msg.bad ? 'c-error' : 'c-primary'}`} role={msg.bad ? 'alert' : 'status'}>{msg.text}</span>}
        <Btn big disabled={busy || !email || password.length < 6} type="submit" style={{ width: '100%' }}>{busy ? 'Please wait…' : mode === 'in' ? 'Sign in' : 'Create account'}</Btn>
      </form>
    </div>
  )
}
