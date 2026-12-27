import { useState } from 'react'
import { supabase } from '../supabase'
import { setRecovering } from '../recovery'
import { useStore } from '../store'
import { Icon } from '../ui/Icon'
import { Btn, Field, IBtn, useNarrow } from '../ui/kit'
import { AuthNote } from './Login'

const MIN_PASSWORD = 6

/** After a password email's link or code: you're signed in, and pick the new password before anything else. */
export default function NewPassword() {
  const { session, toast } = useStore()
  const phone = useNarrow()
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | undefined>()
  const [problem, setProblem] = useState<string | null>(null)
  const email = session?.user.email

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (password.length < MIN_PASSWORD) return setError(password ? `Use at least ${MIN_PASSWORD} characters.` : 'Choose a new password.')
    setBusy(true)
    setError(undefined)
    setProblem(null)
    const { error } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (error) {
      if (/different from the old/i.test(error.message)) return setError('That’s your current password. Choose a different one.')
      if (/password should|weak/i.test(error.message)) return setError(`Use at least ${MIN_PASSWORD} characters, mixing letters and numbers.`)
      return setProblem(error.name === 'AuthRetryableFetchError' ? 'Can’t reach Gatekeeper. Check your internet connection and try again.' : 'Couldn’t change your password. Try again in a moment.')
    }
    setRecovering(false)
    toast('Password changed')
  }

  return (
    <div className="signin">
      <form onSubmit={submit} className="signin-card" noValidate aria-busy={busy}>
        <header className="auth-head">
          <span className="auth-brand"><span className="brand-logo" aria-hidden><Icon name="shield" /></span>Gatekeeper</span>
          <h1 className="auth-title">Choose a new password</h1>
          <p className="auth-sub">{email ? <>For <b>{email}</b>. You’ll use it to sign in on every device.</> : 'You’ll use it to sign in on every device.'}</p>
        </header>
        <div className="auth-body">
          {/* The hidden email lets password managers save the new password under the right account. */}
          <input type="email" autoComplete="username" value={email ?? ''} readOnly hidden />
          <Field label="New password" type={show ? 'text' : 'password'} value={password} error={error} support={`At least ${MIN_PASSWORD} characters`}
            onChange={(v) => { setPassword(v); setError(undefined) }} autoComplete="new-password" autoCapitalize="none" spellCheck={false} enterKeyHint="go" autoFocus={!phone}
            trailing={<IBtn icon={show ? 'visibilityOff' : 'visibility'} label={show ? 'Hide password' : 'Show password'} className="auth-eye" aria-pressed={show} onClick={() => setShow(!show)} />} />
          {problem && <AuthNote note={{ tone: 'error', text: problem }} />}
          <Btn big type="submit" className="auth-go" aria-disabled={busy || undefined}>{busy ? 'Changing password…' : 'Change password'}</Btn>
        </div>
        <footer className="auth-foot">
          <span>Not now?</span><Btn kind="text" className="auth-link" disabled={busy} onClick={() => supabase.auth.signOut()}>Sign out</Btn>
        </footer>
      </form>
    </div>
  )
}
