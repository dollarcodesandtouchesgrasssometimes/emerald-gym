import { describe, expect, it } from 'vitest'
import { readSupabaseConfig } from './supabase'

// Fake keys shaped like real ones. Not credentials.
const jwt = (role: string) => `eyJhbGciOiJIUzI1NiJ9.${btoa(JSON.stringify({ role })).replace(/=+$/, '')}.signature`
const publishable = 'sb_publishable_exampleexample'
const url = 'https://abcdefghijklmnop.supabase.co'

describe('readSupabaseConfig', () => {
  it('accepts a project URL with a publishable or legacy anon key', () => {
    expect(readSupabaseConfig({ VITE_SUPABASE_URL: `${url}/`, VITE_SUPABASE_PUBLISHABLE_KEY: publishable })).toEqual({ ok: true, url, publishableKey: publishable })
    expect(readSupabaseConfig({ VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: jwt('anon') }).ok).toBe(true)
    expect(readSupabaseConfig({ VITE_SUPABASE_URL: 'http://127.0.0.1:54321', VITE_SUPABASE_PUBLISHABLE_KEY: publishable }).ok).toBe(true)
  })

  it('reports missing configuration', () => {
    expect(readSupabaseConfig({})).toMatchObject({ ok: false, problem: 'missing' })
    expect(readSupabaseConfig({ VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: '  ' })).toMatchObject({ ok: false, problem: 'missing' })
  })

  it('rejects non-https remote URLs and malformed URLs', () => {
    expect(readSupabaseConfig({ VITE_SUPABASE_URL: 'http://abc.supabase.co', VITE_SUPABASE_PUBLISHABLE_KEY: publishable })).toMatchObject({ problem: 'invalid_url' })
    expect(readSupabaseConfig({ VITE_SUPABASE_URL: 'not a url', VITE_SUPABASE_PUBLISHABLE_KEY: publishable })).toMatchObject({ problem: 'invalid_url' })
  })

  it('refuses secret and service-role keys without echoing them', () => {
    const secret = 'sb_secret_doNotShipThis'
    const result = readSupabaseConfig({ VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: secret })
    expect(result).toMatchObject({ ok: false, problem: 'secret_key' })
    expect(JSON.stringify(result)).not.toContain(secret)
    expect(readSupabaseConfig({ VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: jwt('service_role') })).toMatchObject({ problem: 'secret_key' })
  })

  it('rejects values that are not Supabase keys', () => {
    expect(readSupabaseConfig({ VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: 'hello' })).toMatchObject({ problem: 'invalid_key' })
  })
})
