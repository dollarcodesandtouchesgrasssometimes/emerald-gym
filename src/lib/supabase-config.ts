/**
 * Checks the Supabase settings without touching the network. Plain code with no imports, so
 * vite.config.ts can run the same check at build time (like config/brand.ts).
 */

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

export function readSupabaseConfig(env: Record<string, unknown>): SupabaseConfig {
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
