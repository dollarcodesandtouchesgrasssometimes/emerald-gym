import { Navigate, Outlet, useLocation } from 'react-router'
import { Button, ErrorState, LoadingState } from '@/components/ui'
import { usesSupabase } from '@/config/data-source'
import { retryAuth, signOut, useAuth } from '@/services/auth'
import type { Portal } from '@/types/navigation'
import { AuthFrame } from './AuthFrame'
import { portalForRole } from './portal-access'

/**
 * Real backend: only signed-in users whose role opens this portal get in; everyone else is
 * sent to sign-in or to their own portal. Demo mode: no sign-in, anyone may look around.
 * This is about screens only; the database refuses anything a role may not read or change.
 */
export function RequirePortal({ portal }: { portal: Portal }) {
  const auth = useAuth()
  const location = useLocation()
  if (!usesSupabase) return <Outlet />
  if (auth.status === 'ready') {
    const own = portalForRole(auth.profile.role)
    if (own === portal) return <Outlet />
    return own ? <Navigate to={`/${own}`} replace /> : <NoPortal message="Your role does not have a portal in this app yet. Ask the gym owner." />
  }
  if (auth.status === 'signed_out' || auth.status === 'recovery') {
    return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />
  }
  return <AuthStatus />
}

/** Loading, error and "no access" screens shared by the guards. */
export function AuthStatus() {
  const auth = useAuth()
  if (auth.status === 'no_access') return <NoPortal message={auth.message} email={auth.email} />
  if (auth.status === 'error') {
    return (
      <AuthFrame title="Could not load your account">
        <ErrorState description={auth.message} onRetry={() => void retryAuth()} />
      </AuthFrame>
    )
  }
  return <LoadingState label="Loading your account…" className="min-h-dvh" />
}

function NoPortal({ message, email }: { message: string; email?: string }) {
  return (
    <AuthFrame title="No access yet" description={email ? `Signed in as ${email}.` : undefined}>
      <p className="text-sm">{message}</p>
      <Button className="mt-6" variant="secondary" onClick={() => void signOut()}>
        Sign out
      </Button>
    </AuthFrame>
  )
}

/** `/`: the portal picker in demo mode; with the real backend, straight to your portal. */
export function HomeRedirect({ demo }: { demo: React.ReactNode }) {
  const auth = useAuth()
  if (!usesSupabase) return demo
  if (auth.status === 'ready') {
    const own = portalForRole(auth.profile.role)
    return own ? <Navigate to={`/${own}`} replace /> : <NoPortal message="Your role does not have a portal in this app yet. Ask the gym owner." />
  }
  if (auth.status === 'signed_out' || auth.status === 'recovery') return <Navigate to="/login" replace />
  return <AuthStatus />
}
