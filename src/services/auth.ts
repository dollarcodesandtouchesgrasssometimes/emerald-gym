import type { Session } from '@supabase/supabase-js'
import { usesSupabase } from '@/config/data-source'
import { getSupabase, loadSupabase, SupabaseConfigError } from '@/lib/supabase'
import { createStore } from '@/store/create-store'
import type { Id } from '@/types/common'
import { db } from './mock-db'
import { ServiceError } from './mock-latency'
import { loadRemoteData, setRemoteGym, toServiceError } from './remote/sync'
import { loadSettings } from './settings'

/**
 * Sign-in with Supabase Auth (real backend only).
 *
 * Who someone is comes from Supabase Auth; what they may do comes from their row in
 * `profiles` (role, gym, member), which only trusted database code can write. The screens
 * use the role to pick a portal, but the database enforces every permission itself.
 */

export type AppRole = 'owner' | 'staff' | 'trainer' | 'member'

export interface AuthProfile {
  userId: Id
  email: string
  role: AppRole
  gymId: Id
  memberId: Id | null
  trainerId: Id | null
  displayName: string
}

export type AuthState =
  | { status: 'loading' }
  | { status: 'signed_out' }
  /** Opened a password reset link: show the "choose a new password" form. */
  | { status: 'recovery' }
  /** Signed in, but not (or no longer) allowed into the app. */
  | { status: 'no_access'; email: string; message: string }
  | { status: 'error'; message: string }
  | { status: 'ready'; profile: AuthProfile }

export const authStore = createStore<AuthState>(() => ({ status: 'loading' }))
export const useAuth = authStore.useStore

/** The signed-in profile, or null (demo mode, or not signed in). */
export function currentProfile(): AuthProfile | null {
  const state = authStore.get()
  return state.status === 'ready' ? state.profile : null
}

let started = false
let currentUserId: string | null = null
let lastLoadedAt = 0

/** Starts listening to the Supabase session. Called once when the app boots. */
export function startAuth(): void {
  if (!usesSupabase || started) return
  started = true
  loadSupabase().then(listen, (error: unknown) => {
    authStore.set({ status: 'error', message: error instanceof SupabaseConfigError ? error.message : 'Could not reach the server. Check your connection and reload.' })
  })
}

function listen(sb: Awaited<ReturnType<typeof loadSupabase>>): void {
  sb.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') {
      authStore.set({ status: 'recovery' })
      return
    }
    // Supabase warns against awaiting its own calls inside this callback, so defer.
    setTimeout(() => void resolveSession(session, event === 'USER_UPDATED'), 0)
  })
  // Data changed on another device (the owner approved a payment): refresh when the user comes back.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && currentProfile() && Date.now() - lastLoadedAt > 60_000) {
      lastLoadedAt = Date.now()
      void loadRemoteData().catch(() => undefined)
    }
  })
}

async function resolveSession(session: Session | null, force = false): Promise<void> {
  if (authStore.get().status === 'recovery' && !force) return
  if (!session) {
    currentUserId = null
    setRemoteGym(null)
    authStore.set({ status: 'signed_out' })
    return
  }
  // Token refreshes fire SIGNED_IN again; only load once per user.
  if (session.user.id === currentUserId && !force) return
  currentUserId = session.user.id
  authStore.set({ status: 'loading' })
  const email = session.user.email ?? ''
  try {
    // Returns the existing profile, or links an invited member by their confirmed email.
    const { data, error } = await getSupabase().rpc('claim_member_account' as never)
    if (error) {
      const known = (error as { code?: string }).code
      if (known === 'P0001' || known === 'P0002') {
        // The database only knows members; an owner whose setup is unfinished lands here too.
        const message = known === 'P0002' ? 'This account is not linked to a gym yet. Members: ask your gym to invite you to the app. Gym owners: your owner account has not been set up yet.' : (error as { message: string }).message
        authStore.set({ status: 'no_access', email, message })
        return
      }
      throw error
    }
    const row = data as unknown as { id: string; gym_id: string; role: AppRole; member_id: string | null; trainer_id: string | null; display_name: string }
    setRemoteGym(row.gym_id)
    await loadSettings()
    await loadRemoteData()
    lastLoadedAt = Date.now()
    if (row.role === 'member' && !db().members.some((member) => member.id === row.member_id)) {
      // Archived members keep their sign-in but row-level security hides their records.
      authStore.set({ status: 'no_access', email, message: 'Your membership account is not active. Please contact the front desk.' })
      return
    }
    authStore.set({
      status: 'ready',
      profile: { userId: row.id, email, role: row.role, gymId: row.gym_id, memberId: row.member_id, trainerId: row.trainer_id, displayName: row.display_name },
    })
  } catch (error) {
    currentUserId = null
    authStore.set({ status: 'error', message: toServiceError(error).message })
  }
}

/** Retries loading after an error (e.g. the network was down). */
export async function retryAuth(): Promise<void> {
  currentUserId = null
  const { data } = await getSupabase().auth.getSession()
  await resolveSession(data.session, true)
}

function authError(error: { message?: string; code?: string } | null): ServiceError | null {
  if (!error) return null
  const message = error.message ?? ''
  if (/invalid login credentials/i.test(message)) return new ServiceError('Email or password is incorrect.')
  if (/email not confirmed/i.test(message)) return new ServiceError('Confirm your email address first, using the link we sent you.')
  if (/password should be|weak password/i.test(message)) return new ServiceError('Choose a stronger password (at least 8 characters).', { password: 'Choose a stronger password.' })
  if (/rate limit|too many/i.test(message)) return new ServiceError('Too many attempts. Please wait a few minutes and try again.')
  if (/fetch/i.test(message)) return new ServiceError('Could not reach the server. Check your connection and try again.')
  return new ServiceError(message || 'Something went wrong. Please try again.')
}

const isEmail = (value: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)

function checkCredentials(email: string, password: string, { newPassword = false } = {}): void {
  const errors: Record<string, string> = {}
  if (!isEmail(email.trim())) errors.email = 'Enter a valid email address.'
  if (newPassword ? password.length < 8 : !password) errors.password = newPassword ? 'Use at least 8 characters.' : 'Enter your password.'
  if (Object.keys(errors).length) throw new ServiceError('Please fix the highlighted fields.', errors)
}

export async function signIn(email: string, password: string): Promise<void> {
  checkCredentials(email, password)
  const { error } = await getSupabase().auth.signInWithPassword({ email: email.trim(), password })
  const problem = authError(error)
  if (problem) throw problem
}

/**
 * Creates a sign-in for someone the gym invited (members) or the first owner. It gives no
 * access by itself: access comes from an invitation or the owner setup (see supabase/README).
 */
export async function signUp(email: string, password: string): Promise<void> {
  checkCredentials(email, password, { newPassword: true })
  const { error } = await getSupabase().auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: `${window.location.origin}/login` } })
  const problem = authError(error)
  if (problem) throw problem
}

export async function requestPasswordReset(email: string): Promise<void> {
  if (!isEmail(email.trim())) throw new ServiceError('Enter a valid email address.', { email: 'Enter a valid email address.' })
  const { error } = await getSupabase().auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/reset-password` })
  const problem = authError(error)
  if (problem) throw problem
}

export async function updatePassword(password: string): Promise<void> {
  if (password.length < 8) throw new ServiceError('Use at least 8 characters.', { password: 'Use at least 8 characters.' })
  const { error } = await getSupabase().auth.updateUser({ password })
  const problem = authError(error)
  if (problem) throw problem
}

/** Signs out and reloads, so no previous user's data stays in memory. */
export async function signOut(): Promise<void> {
  await getSupabase().auth.signOut()
  window.location.assign('/login')
}
