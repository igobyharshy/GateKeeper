import { useState } from 'react'
import { supabase } from '../supabase'
import { setRecovering } from '../recovery'
import { useStore } from '../store'
import { Icon } from '../ui/Icon'
import { Btn, Field } from '../ui/kit'

/** After a password email's link or code: you're signed in, and pick the new password before anything else. */
export default function NewPassword() {
  const { session, toast } = useStore()
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (error) return setError(/different from the old/i.test(error.message) ? 'Pick a password you haven’t used here before.' : error.message)
    setRecovering(false)
    toast('Password changed')
  }

  return (
    <div className="signin">
      <form onSubmit={submit} className="signin-card">
        <div className="row gap-12"><span className="brand-logo big" style={{ width: 40, height: 40, borderRadius: 12 }}><Icon name="shield" /></span><h1 className="t-hs" style={{ margin: 0 }}>New password</h1></div>
        <span className="t-bl c-muted">Pick a new password for {session?.user.email ?? 'your account'}. At least 6 characters.</span>
        {/* The hidden email lets password managers save the new password under the right account. */}
        <input type="email" autoComplete="username" value={session?.user.email ?? ''} readOnly hidden />
        <Field label="New password" type="password" value={password} onChange={setPassword} autoComplete="new-password" autoFocus />
        {error && <span className="t-bm c-error" role="alert">{error}</span>}
        <Btn big disabled={busy || password.length < 6} type="submit" style={{ width: '100%' }}>{busy ? 'Please wait…' : 'Set password'}</Btn>
        <Btn kind="text" disabled={busy} onClick={() => supabase.auth.signOut()}>Cancel</Btn>
      </form>
    </div>
  )
}
