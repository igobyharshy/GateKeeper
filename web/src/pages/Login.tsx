import { useState } from 'react'
import { EMAIL_LINK_URL, emailLanding, supabase } from '../supabase'
import { setRecovering } from '../recovery'
import { Icon } from '../ui/Icon'
import { Btn, Field, Seg } from '../ui/kit'

type Mode = 'in' | 'up' | 'reset'
type Msg = { text: string; bad?: boolean }

/** A link that expired or was used already comes back with an error in the address: say so once, then tidy the address. */
function landingMsg(): Msg | null {
  if (!emailLanding.failed) return null
  history.replaceState(null, '', location.pathname)
  return { text: 'That email link has expired or was already used. Send a new one.', bad: true }
}

export default function Login() {
  const [mode, setMode] = useState<Mode>(() => (emailLanding.failed ? 'reset' : 'in'))
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<Msg | null>(landingMsg)

  const go = (m: Mode) => { setMode(m); setMsg(null); setSent(false); setCode('') }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setMsg(null)
    if (mode === 'reset') await reset()
    else {
      const res = mode === 'in'
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({ email, password, options: { emailRedirectTo: EMAIL_LINK_URL } })
      if (res.error) setMsg({ text: res.error.message === 'Invalid login credentials' ? 'Wrong email or password.' : res.error.message, bad: true })
      else if (mode === 'up' && !res.data.session) setMsg({ text: 'Check your email to confirm, then sign in.' })
    }
    setBusy(false)
  }

  const reset = async () => {
    if (!sent) {
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: EMAIL_LINK_URL })
      if (error) return setMsg({ text: error.message, bad: true })
      setSent(true)
      return setMsg({ text: 'Check your email. Open the link, or type the code from it here.' })
    }
    // The code signs in for this one purpose; the new password is picked on the next screen.
    setRecovering(true)
    const { error } = await supabase.auth.verifyOtp({ email, token: code.trim(), type: 'recovery' })
    if (error) {
      setRecovering(false)
      setMsg({ text: /expired|invalid/i.test(error.message) ? 'That code is wrong or has expired.' : error.message, bad: true })
    }
  }

  const ready = mode === 'reset' ? !!email && (!sent || code.trim().length >= 6) : !!email && password.length >= 6
  const label = busy ? 'Please wait…'
    : mode === 'in' ? 'Sign in' : mode === 'up' ? 'Create account' : sent ? 'Continue' : 'Send reset email'

  return (
    <div className="signin">
      <form onSubmit={submit} className="signin-card">
        <div className="row gap-12"><span className="brand-logo big" style={{ width: 40, height: 40, borderRadius: 12 }}><Icon name="shield" /></span><h1 className="t-hs" style={{ margin: 0 }}>Gatekeeper</h1></div>
        {mode === 'reset' ? (
          <>
            <span className="t-bl c-muted">Reset your password. We'll email you a link and a code.</span>
            <Field label="Email" type="email" value={email} onChange={(v) => { setEmail(v); setSent(false) }} autoComplete="username" autoFocus={!sent} />
            {sent && <Field label="Code from the email" value={code} onChange={(v) => setCode(v.replace(/\s/g, ''))} inputMode="numeric" autoComplete="one-time-code" autoFocus />}
          </>
        ) : (
          <>
            <span className="t-bl c-muted">Your time on every device, in one place.</span>
            <Seg value={mode} onChange={go} items={[{ value: 'in', label: 'Sign in' }, { value: 'up', label: 'Create account' }]} />
            <Field label="Email" type="email" value={email} onChange={setEmail} autoComplete="username" autoFocus />
            <Field label="Password" type="password" value={password} onChange={setPassword} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} />
          </>
        )}
        {msg && <span className={`t-bm ${msg.bad ? 'c-error' : 'c-primary'}`} role={msg.bad ? 'alert' : 'status'}>{msg.text}</span>}
        <Btn big disabled={busy || !ready} type="submit" style={{ width: '100%' }}>{label}</Btn>
        {mode === 'in' && <Btn kind="text" onClick={() => go('reset')}>Forgot password?</Btn>}
        {mode === 'reset' && (
          <div className="row gap-8" style={{ justifyContent: 'center' }}>
            {sent && <Btn kind="text" disabled={busy} onClick={() => { setSent(false); setCode(''); setMsg(null) }}>Send again</Btn>}
            <Btn kind="text" onClick={() => go('in')}>Back to sign in</Btn>
          </div>
        )}
      </form>
    </div>
  )
}
