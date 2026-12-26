import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { AuthError } from '@supabase/supabase-js'
import { EMAIL_LINK_URL, emailLanding, supabase } from '../supabase'
import { setRecovering } from '../recovery'
import { Icon, type IconName } from '../ui/Icon'
import { Btn, Field, IBtn, useNarrow } from '../ui/kit'

/**
 * Signing in, creating an account and getting back in after a forgotten password: one page whose
 * headline always says which of these you're doing. Phones: full-screen, the way out pinned to the
 * bottom edge. Computers: a small sheet in the middle of the window.
 */
type View = 'in' | 'up' | 'forgot' | 'code' | 'confirm'
type Note = { text: ReactNode; tone: 'error' | 'info'; action?: { label: string; run: () => void } }
type Errors = { email?: string; password?: string; code?: string }

/** Supabase's own minimum (Authentication › Providers › Email). */
const MIN_PASSWORD = 6
/** Supabase sends one email a minute to an address; the Send again button waits that long. */
const RESEND_WAIT = 60

const looksLikeEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim())

/** A link that expired or was used already comes back with an error in the address: say so once, then tidy the address. */
function landingNote(): Note | null {
  if (!emailLanding.failed) return null
  history.replaceState(null, '', location.pathname)
  return { tone: 'error', text: 'That email link has expired or was already used. Send yourself a new one.' }
}

/** Seconds left before another email can go to this address, ticking down. */
function useCountdown() {
  const [until, setUntil] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (until <= now) return
    const t = setTimeout(() => setNow(Date.now()), 1000)
    return () => clearTimeout(t)
  }, [until, now])
  const left = Math.max(0, Math.ceil((until - now) / 1000))
  return { left, start: () => { const t = Date.now(); setNow(t); setUntil(t + RESEND_WAIT * 1000) } }
}

export default function Login() {
  const phone = useNarrow()
  const [view, setView] = useState<View>(() => (emailLanding.failed ? 'forgot' : 'in'))
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [errors, setErrors] = useState<Errors>({})
  const [note, setNote] = useState<Note | null>(landingNote)
  const wait = useCountdown()
  const emailRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)
  const codeRef = useRef<HTMLInputElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const first = useRef(true)

  const go = (v: View, keep?: Note | null) => {
    setView(v); setErrors({}); setNote(keep ?? null); setCode(''); setShow(false)
    if (v === 'up' || v === 'in') setPassword('')
  }

  /** Each server answer in plain words, with the one thing to do next. */
  const explain = (e: AuthError): Note | Errors => {
    const code = e.code ?? ''
    const m = e.message ?? ''
    if (e.name === 'AuthRetryableFetchError' || e.status === 0 || /fetch|network/i.test(m))
      return { tone: 'error', text: 'Can’t reach Gatekeeper. Check your internet connection and try again.' }
    if (code === 'invalid_credentials' || m === 'Invalid login credentials')
      return { tone: 'error', text: 'That email and password don’t match.', action: { label: 'Reset password', run: () => go('forgot') } }
    if (code === 'email_not_confirmed' || /not confirmed/i.test(m))
      return { tone: 'error', text: 'Confirm your email first. Open the link we sent you, then sign in.', action: { label: 'Send the link again', run: () => { void resendConfirm() } } }
    if (code === 'user_already_exists' || /already registered/i.test(m))
      return { tone: 'error', text: 'There’s already an account with this email.', action: { label: 'Sign in instead', run: () => go('in') } }
    if (code === 'weak_password' || /password should/i.test(m))
      return { password: `Use at least ${MIN_PASSWORD} characters, mixing letters and numbers.` }
    if (code === 'email_address_invalid' || /invalid.*email|email.*invalid/i.test(m))
      return { email: 'This email address can’t be used. Check it for typos.' }
    if (code === 'otp_expired' || /expired|invalid.*(otp|token)/i.test(m))
      return { code: 'That code is wrong or has expired. Use the code in the newest email.' }
    if (/rate limit|security purposes|too many/i.test(m) || code.startsWith('over_'))
      return { tone: 'error', text: 'Too many tries in a row. Wait a minute, then try again.' }
    if (code === 'signup_disabled')
      return { tone: 'error', text: 'New accounts can’t be created right now.' }
    return { tone: 'error', text: `Something went wrong: ${m || 'no details'}. Try again.` }
  }
  const fail = (e: AuthError) => {
    const r = explain(e)
    if ('tone' in r) setNote(r as Note)
    else {
      setErrors(r as Errors)
      ;((r as Errors).code ? codeRef : (r as Errors).password ? passwordRef : emailRef).current?.focus()
    }
  }

  /** What's missing or wrong before anything is sent; focuses the first field that needs fixing. */
  const check = (): boolean => {
    const e: Errors = {}
    if (view !== 'confirm') {
      if (!email.trim()) e.email = 'Enter your email.'
      else if (!looksLikeEmail(email)) e.email = 'Enter an email like name@example.com.'
    }
    if (view === 'in' && !password) e.password = 'Enter your password.'
    if (view === 'up' && password.length < MIN_PASSWORD) e.password = password ? `Use at least ${MIN_PASSWORD} characters.` : 'Choose a password.'
    if (view === 'code' && !code) e.code = 'Enter the code from the email.'
    setErrors(e)
    const first = e.email ? emailRef : e.password ? passwordRef : e.code ? codeRef : null
    first?.current?.focus()
    return !first
  }

  const resendConfirm = async () => {
    setBusy(true)
    const { error } = await supabase.auth.resend({ type: 'signup', email: email.trim(), options: { emailRedirectTo: EMAIL_LINK_URL } })
    setBusy(false)
    if (error) return fail(error)
    wait.start()
    if (view !== 'confirm') go('confirm')
    setNote({ tone: 'info', text: 'Sent. It can take a minute to arrive; check spam too.' })
  }

  const sendReset = async () => {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: EMAIL_LINK_URL })
    if (error) return fail(error)
    wait.start()
    if (view === 'code') setNote({ tone: 'info', text: 'New email sent. Use the newest code.' })
    else go('code')
  }

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault()
    if (busy || !check()) return
    setBusy(true)
    setNote(null)
    const address = email.trim()
    if (view === 'in') {
      const { error } = await supabase.auth.signInWithPassword({ email: address, password })
      if (error) fail(error)
    } else if (view === 'up') {
      const { data, error } = await supabase.auth.signUp({ email: address, password, options: { emailRedirectTo: EMAIL_LINK_URL } })
      if (error) fail(error)
      // An address that already has an account comes back as a user with no identities, and no error.
      else if (data.user && data.user.identities?.length === 0) setNote(explain({ code: 'user_already_exists', message: '' } as AuthError) as Note)
      else if (!data.session) { wait.start(); go('confirm') }
    } else if (view === 'forgot') {
      await sendReset()
    } else if (view === 'code') {
      // The code signs in for this one purpose; the new password is picked on the next screen.
      setRecovering(true)
      const { error } = await supabase.auth.verifyOtp({ email: address, token: code, type: 'recovery' })
      if (error) { setRecovering(false); fail(error) }
    } else if (view === 'confirm') {
      go('in')
    }
    setBusy(false)
  }

  const head: Record<View, [string, ReactNode]> = {
    in: ['Sign in', 'Your screen time and blocking, on every device.'],
    up: ['Create your account', 'Your profiles and screen time sync to every phone, computer and browser you sign in on.'],
    forgot: ['Reset your password', 'Enter the email you signed up with. We’ll send you a link and a code.'],
    code: ['Check your email', <>If <b>{email.trim()}</b> has an account, we sent it a link and a code. Open the link, or enter the code here.</>],
    confirm: ['Confirm your email', <>We sent a link to <b>{email.trim()}</b>. Open it to finish creating your account, then sign in.</>],
  }
  const button: Record<View, [string, string]> = {
    in: ['Sign in', 'Signing in…'],
    up: ['Create account', 'Creating account…'],
    forgot: ['Send reset email', 'Sending…'],
    code: ['Reset password', 'Checking code…'],
    confirm: ['Go to sign in', 'Go to sign in'],
  }
  const [title, sub] = head[view]
  // A new view is announced like a new page: its name in the tab, and focus on its headline for screen readers.
  useEffect(() => {
    document.title = `${title} · Gatekeeper`
    if (first.current) { first.current = false; return }
    const input = view === 'code' ? codeRef.current : view === 'forgot' || view === 'up' ? emailRef.current : null
    if (input && !phone) input.focus()
    else titleRef.current?.focus()
  }, [view]) // eslint-disable-line react-hooks/exhaustive-deps
  const focusFirst = !phone // a phone's keyboard would cover the page before it's read
  const eye = (
    <IBtn icon={show ? 'visibilityOff' : 'visibility'} label={show ? 'Hide password' : 'Show password'} className="auth-eye"
      aria-pressed={show} onClick={() => setShow(!show)} />
  )
  const resend = (run: () => void, label: string) => (
    <Btn kind="text" className="auth-link" disabled={busy || wait.left > 0} onClick={run}>
      {wait.left > 0 ? `${label} in ${Math.floor(wait.left / 60)}:${String(wait.left % 60).padStart(2, '0')}` : label}
    </Btn>
  )

  return (
    <div className="signin">
      <form onSubmit={submit} className="signin-card" noValidate aria-busy={busy}>
        <header className="auth-head">
          <span className="auth-brand"><span className="brand-logo" aria-hidden><Icon name="shield" /></span>Gatekeeper</span>
          <h1 className="auth-title" ref={titleRef} tabIndex={-1}>{title}</h1>
          <p className="auth-sub">{sub}</p>
        </header>

        <div className="auth-body">
          {(view === 'in' || view === 'up' || view === 'forgot') && (
            <Field label="Email" type="email" name="email" value={email} inputRef={emailRef} error={errors.email} autoFocus={focusFirst}
              onChange={(v) => { setEmail(v); setErrors({ ...errors, email: undefined }) }}
              // Enter after the email goes on to the password instead of failing on an empty one.
              onKeyDown={(e) => { if (e.key === 'Enter' && view !== 'forgot' && !password) { e.preventDefault(); passwordRef.current?.focus() } }}
              autoComplete="username" inputMode="email" autoCapitalize="none" spellCheck={false} enterKeyHint={view === 'forgot' ? 'send' : 'next'} />
          )}
          {(view === 'in' || view === 'up') && (
            <Field label="Password" type={show ? 'text' : 'password'} name="password" value={password} inputRef={passwordRef} error={errors.password}
              onChange={(v) => { setPassword(v); setErrors({ ...errors, password: undefined }) }}
              support={view === 'up' ? `At least ${MIN_PASSWORD} characters` : undefined}
              autoComplete={view === 'in' ? 'current-password' : 'new-password'} autoCapitalize="none" spellCheck={false} enterKeyHint="go" trailing={eye} />
          )}
          {view === 'in' && <Btn kind="text" className="auth-link auth-forgot" onClick={() => go('forgot')}>Forgot password?</Btn>}
          {view === 'code' && (
            <>
              {/* Lets a password manager tie the new password to this account. */}
              <input type="email" autoComplete="username" value={email.trim()} readOnly hidden />
              <Field label="Code" value={code} inputRef={codeRef} error={errors.code} autoFocus={focusFirst}
                onChange={(v) => { setCode(v.replace(/\D/g, '')); setErrors({ ...errors, code: undefined }) }}
                inputMode="numeric" autoComplete="one-time-code" enterKeyHint="go" />
            </>
          )}

          {note && <AuthNote note={note} />}

          <Btn big type="submit" className="auth-go" aria-disabled={busy || undefined}>{button[view][busy ? 1 : 0]}</Btn>

          {view === 'code' && (
            <div className="auth-alt">
              {resend(() => { void (async () => { setBusy(true); await sendReset(); setBusy(false) })() }, 'Send a new code')}
              <Btn kind="text" className="auth-link" onClick={() => go('forgot')}>Use another email</Btn>
            </div>
          )}
          {view === 'confirm' && (
            <div className="auth-alt">
              {resend(() => { void resendConfirm() }, 'Send the link again')}
              <Btn kind="text" className="auth-link" onClick={() => go('up')}>Use another email</Btn>
            </div>
          )}
        </div>

        <footer className="auth-foot">
          {view === 'in' && <><span>New to Gatekeeper?</span><Btn kind="text" className="auth-link" onClick={() => go('up')}>Create account</Btn></>}
          {view === 'up' && <><span>Already have an account?</span><Btn kind="text" className="auth-link" onClick={() => go('in')}>Sign in</Btn></>}
          {(view === 'forgot' || view === 'code') && <Btn kind="text" icon="back" className="auth-link" onClick={() => go('in')}>Back to sign in</Btn>}
        </footer>
      </form>
    </div>
  )
}

export function AuthNote({ note }: { note: Note }) {
  const icon: IconName = note.tone === 'error' ? 'error' : 'checkCircle'
  return (
    <div className={`auth-note ${note.tone}`} role={note.tone === 'error' ? 'alert' : 'status'}>
      <Icon name={icon} />
      <span className="auth-note-text">{note.text}</span>
      {note.action && <Btn kind="text" className="auth-link" onClick={note.action.run}>{note.action.label}</Btn>}
    </div>
  )
}
