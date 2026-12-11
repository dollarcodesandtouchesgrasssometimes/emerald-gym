import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'

/**
 * The one Supabase client for the app. Services import `getSupabase()`; pages never do.
 *
 * Configuration comes from VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY (see
 * .env.example). Both end up in the browser bundle, which is fine: the publishable key only
 * identifies the project, and row-level security decides what each signed-in user can do.
 * A secret / service-role key must never be used here, so it is refused.
 *
 * Used only when VITE_DATA_SOURCE=supabase (see config/data-source.ts).
 */

export type AppSupabaseClient = SupabaseClient<Database>

export type SupabaseConfigProblem = 'missing' | 'invalid_url' | 'invalid_key' | 'secret_key'

export type SupabaseConfig =
  | { ok: true; url: string; publishableKey: string }
  | { ok: false; problem: SupabaseConfigProblem; message: string }

/** Messages never include the configured values, so they are safe to show or log. */
const messages: Record<SupabaseConfigProblem, string> = {
  missing: 'Supabase is not configured. Copy .env.example to .env.local and fill in VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.',
  invalid_url: 'VITE_SUPABASE_URL is not a valid project URL. Use https://<project-ref>.supabase.co (or http://localhost for a local Supabase).',
  invalid_key: 'VITE_SUPABASE_PUBLISHABLE_KEY does not look like a Supabase publishable (or legacy anon) key.',
  secret_key: 'VITE_SUPABASE_PUBLISHABLE_KEY holds a secret / service-role key. Never put that key in the frontend: replace it with the publishable key and rotate the secret key in the Supabase dashboard.',
}

const fail = (problem: SupabaseConfigProblem): SupabaseConfig => ({ ok: false, problem, message: messages[problem] })

/** Role claim of a legacy JWT key, without verifying it (only used to refuse service keys). */
function jwtRole(key: string): string | null {
  const payload = key.split('.')[1]
  if (!payload) return null
  try {
    return (JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as { role?: string }).role ?? null
  } catch {
    return null
  }
}

export function readSupabaseConfig(env: Record<string, unknown> = import.meta.env): SupabaseConfig {
  const url = typeof env.VITE_SUPABASE_URL === 'string' ? env.VITE_SUPABASE_URL.trim() : ''
  const key = typeof env.VITE_SUPABASE_PUBLISHABLE_KEY === 'string' ? env.VITE_SUPABASE_PUBLISHABLE_KEY.trim() : ''
  if (!url || !key) return fail('missing')

  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return fail('invalid_url')
  }
  const isLocal = ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname)
  if (parsed.protocol !== 'https:' && !(isLocal && parsed.protocol === 'http:')) return fail('invalid_url')

  if (key.startsWith('sb_secret_')) return fail('secret_key')
  const role = jwtRole(key)
  if (role && role !== 'anon') return fail('secret_key')
  if (!key.startsWith('sb_publishable_') && role !== 'anon') return fail('invalid_key')

  return { ok: true, url: parsed.origin, publishableKey: key }
}

export class SupabaseConfigError extends Error {
  readonly problem: SupabaseConfigProblem
  constructor(config: Extract<SupabaseConfig, { ok: false }>) {
    super(config.message)
    this.name = 'SupabaseConfigError'
    this.problem = config.problem
  }
}

export function isSupabaseConfigured(): boolean {
  return readSupabaseConfig().ok
}

let client: AppSupabaseClient | null = null

/**
 * Creates the shared client. The Supabase library is downloaded only here, so the demo
 * (which never calls this) does not ship it. Throws a SupabaseConfigError with a safe message.
 */
export async function loadSupabase(): Promise<AppSupabaseClient> {
  if (client) return client
  const config = readSupabaseConfig()
  if (!config.ok) throw new SupabaseConfigError(config)
  const { createClient } = await import('@supabase/supabase-js')
  client ??= createClient<Database>(config.url, config.publishableKey, {
    auth: {
      // The session lives in sessionStorage, not localStorage: it survives a reload of the
      // tab but is gone when the tab or browser closes, and is never shared between tabs.
      // shortcut: still readable by scripts on the page (like any SPA token); move to
      // httpOnly cookies via a server (e.g. a Cloudflare Pages function) for production.
      persistSession: true,
      storage: typeof window === 'undefined' ? undefined : window.sessionStorage,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  })
  return client
}

/** The client created by loadSupabase() (called once at start-up by services/auth). */
export function getSupabase(): AppSupabaseClient {
  if (!client) throw new Error('Supabase is not loaded yet: call loadSupabase() first.')
  return client
}
