/**
 * Where the app's data comes from.
 *
 * - 'demo' (default): fictional sample data in memory, the dev-only portal switcher, no
 *   sign-in. Nothing is sent anywhere.
 * - 'supabase': the real backend. Sign-in is required, every read and write goes to the
 *   database, and a failed request is shown as an error (never replaced by demo data).
 *
 * Set VITE_DATA_SOURCE=supabase in .env.local (with the Supabase URL and publishable key).
 */
export const usesSupabase = import.meta.env.VITE_DATA_SOURCE === 'supabase'
