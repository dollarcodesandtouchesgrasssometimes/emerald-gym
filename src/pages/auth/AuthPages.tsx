import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import { Button, Input, Notice } from '@/components/ui'
import { usesSupabase } from '@/config/data-source'
import { AuthFrame, AuthStatus, portalForRole } from '@/features/auth'
import { useAction } from '@/hooks/useAction'
import { requestPasswordReset, signIn, signUp, updatePassword, useAuth } from '@/services/auth'

const linkClass = 'font-medium text-primary underline-offset-4 hover:underline'

/** Only same-app paths are followed after sign-in (never another site). */
function safeNext(next: string | null): string | null {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : null
}

export function LoginPage() {
  const auth = useAuth()
  const [params] = useSearchParams()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const login = useAction(signIn)

  if (!usesSupabase) return <Navigate to="/" replace />
  if (auth.status === 'ready') {
    const own = portalForRole(auth.profile.role)
    const next = safeNext(params.get('next'))
    return <Navigate to={next && own && next.startsWith(`/${own}`) ? next : '/'} replace />
  }
  if (auth.status === 'loading' || auth.status === 'no_access' || auth.status === 'error') return <AuthStatus />

  const submit = (event: FormEvent) => {
    event.preventDefault()
    void login.run(email, password)
  }
  return (
    <AuthFrame title="Sign in" description="Owners and members use the same sign-in.">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Input label="Email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} error={login.fieldErrors.email} required />
        <Input label="Password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} error={login.fieldErrors.password} required />
        <Button type="submit" className="w-full" disabled={login.isBusy}>
          {login.isBusy ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
      <div className="mt-6 space-y-2 text-sm">
        <p>
          <Link to="/forgot-password" className={linkClass}>
            Forgot your password?
          </Link>
        </p>
        <p className="text-muted-foreground">
          Invited by your gym?{' '}
          <Link to="/signup" className={linkClass}>
            Create your account
          </Link>
        </p>
      </div>
    </AuthFrame>
  )
}

export function SignUpPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [sent, setSent] = useState(false)
  const register = useAction(signUp)
  if (!usesSupabase) return <Navigate to="/" replace />

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if ((await register.run(email, password)).ok) setSent(true)
  }
  if (sent) {
    return (
      <AuthFrame title="Check your email">
        <p className="text-sm">
          If this address can be registered, a confirmation link is on its way to <strong>{email}</strong>. Open it, then sign in.
        </p>
        <p className="mt-6 text-sm">
          <Link to="/login" className={linkClass}>
            Back to sign in
          </Link>
        </p>
      </AuthFrame>
    )
  }
  return (
    <AuthFrame title="Create your account" description="Use the email address your gym has on file. Your gym must have invited you to the app first.">
      <form onSubmit={(event) => void submit(event)} className="space-y-4" noValidate>
        <Input label="Email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} error={register.fieldErrors.email} required />
        <Input
          label="Password"
          type="password"
          autoComplete="new-password"
          hint="At least 8 characters."
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={register.fieldErrors.password}
          required
        />
        <Button type="submit" className="w-full" disabled={register.isBusy}>
          {register.isBusy ? 'Creating…' : 'Create account'}
        </Button>
      </form>
      <p className="mt-6 text-sm text-muted-foreground">
        Already have an account?{' '}
        <Link to="/login" className={linkClass}>
          Sign in
        </Link>
      </p>
    </AuthFrame>
  )
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const request = useAction(requestPasswordReset)
  if (!usesSupabase) return <Navigate to="/" replace />

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if ((await request.run(email)).ok) setSent(true)
  }
  return (
    <AuthFrame title="Reset your password" description="We will email you a link to choose a new password.">
      {sent ? (
        <Notice title="Check your email">If an account exists for {email}, a reset link is on its way. The link works once.</Notice>
      ) : (
        <form onSubmit={(event) => void submit(event)} className="space-y-4" noValidate>
          <Input label="Email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} error={request.fieldErrors.email} required />
          <Button type="submit" className="w-full" disabled={request.isBusy}>
            {request.isBusy ? 'Sending…' : 'Send reset link'}
          </Button>
        </form>
      )}
      <p className="mt-6 text-sm">
        <Link to="/login" className={linkClass}>
          Back to sign in
        </Link>
      </p>
    </AuthFrame>
  )
}

export function ResetPasswordPage() {
  const auth = useAuth()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const save = useAction(updatePassword, { success: 'Password changed.' })
  if (!usesSupabase) return <Navigate to="/" replace />
  if (auth.status === 'loading') return <AuthStatus />
  if (auth.status === 'signed_out') {
    return (
      <AuthFrame title="Link expired">
        <p className="text-sm">This reset link is invalid or was already used.</p>
        <p className="mt-6 text-sm">
          <Link to="/forgot-password" className={linkClass}>
            Request a new link
          </Link>
        </p>
      </AuthFrame>
    )
  }
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if ((await save.run(password)).ok) navigate('/', { replace: true })
  }
  return (
    <AuthFrame title="Choose a new password">
      <form onSubmit={(event) => void submit(event)} className="space-y-4" noValidate>
        <Input
          label="New password"
          type="password"
          autoComplete="new-password"
          hint="At least 8 characters."
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={save.fieldErrors.password}
          required
        />
        <Button type="submit" className="w-full" disabled={save.isBusy}>
          {save.isBusy ? 'Saving…' : 'Save password'}
        </Button>
      </form>
    </AuthFrame>
  )
}
