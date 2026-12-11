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

import { readSupabaseConfig as checkConfig, type SupabaseConfig, type SupabaseConfigProblem } from './supabase-config'

export type { SupabaseConfig, SupabaseConfigProblem } from './supabase-config'

/** The settings this build was made with (or any env object, for tests). */
export function readSupabaseConfig(env: Record<string, unknown> = import.meta.env): SupabaseConfig {
  return checkConfig(env)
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
