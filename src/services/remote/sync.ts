import type { SupabaseClient } from '@supabase/supabase-js'
import { getSupabase } from '@/lib/supabase'
import { db, dryRun, replaceData } from '../mock-db'
import { ServiceError } from '../mock-latency'
import { fromRows, LOAD_TABLES, TABLES, toRows, type Row, type TableSpec } from './tables'

/**
 * The real-backend half of the services (VITE_DATA_SOURCE=supabase).
 *
 * Reads: after sign-in, every table the user may read (row-level security decides) is
 * loaded into the same in-memory shape the demo uses, so the services' read logic is
 * unchanged. Writes: a service still applies its change to that copy (with the same
 * validation), then `saveRemote` sends the difference to the database. If the database
 * refuses, the local change is undone and the error is shown. Nothing ever falls back to
 * demo data. Money, payments, renewals and check-ins go through database functions
 * (`callRemote`), which enforce the business rules in one transaction.
 */

// Untyped client for the generic table code; typed calls use getSupabase() directly.
const client = () => getSupabase() as unknown as SupabaseClient

/** The signed-in user's gym, needed for gym-owned inserts and storage paths. */
let currentGymId: string | null = null
export function setRemoteGym(gymId: string | null): void {
  currentGymId = gymId
}

// Saves run one at a time, in order, so a later change never races an earlier one.
let queue: Promise<unknown> = Promise.resolve()
function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const next = queue.then(task, task)
  queue = next.catch(() => undefined)
  return next
}

// --- Errors ------------------------------------------------------------------------------

interface DbError {
  code?: string
  message?: string
  details?: string
}

/** Readable messages for constraint names (see the migrations). */
const constraintMessages: [RegExp, string][] = [
  [/members_gym_email_key/, 'This email is already used by another member.'],
  [/members_gym_id_member_code_key/, 'This member code is already used.'],
  [/membership_plans_gym_name_key/, 'A plan with this name already exists.'],
  [/payments_reference_key/, 'This transaction reference was already used for another payment.'],
  [/payments_one_review_per_membership/, 'A payment for this membership is already being verified.'],
  [/attendance_one_open_visit/, 'This member is already checked in.'],
  [/workout_sessions_one_active/, 'You already have a workout in progress. Finish or discard it first.'],
  [/planned_item_id/, 'This planned meal was already logged.'],
  [/body_measurements_member_id_measured_on_key/, 'There is already an entry for this date.'],
  [/template_assignments_member_id_kind_key/, 'This member already has a plan of this kind. Remove it first.'],
]

export function toServiceError(error: unknown): ServiceError {
  if (error instanceof ServiceError) return error
  if (error instanceof TypeError) return new ServiceError('Could not reach the server. Check your connection and try again.')
  const e = (error ?? {}) as DbError
  const text = `${e.message ?? ''} ${e.details ?? ''}`
  if (import.meta.env.DEV) console.warn('Database request failed:', e.code, e.message)
  switch (e.code) {
    // Raised by our own database functions with a message written for people.
    case 'P0001':
    case 'P0002':
      return new ServiceError(e.message ?? 'The request was refused.')
    case '23505':
      return new ServiceError(constraintMessages.find(([pattern]) => pattern.test(text))?.[1] ?? 'This already exists.')
    case '23P01':
      return new ServiceError('This membership term overlaps another term for the same member.')
    case '23503':
      return new ServiceError('Something this refers to no longer exists. Refresh the page and try again.')
    case '23514':
    case '22P02':
    case '22003':
      return new ServiceError('Some values are outside the allowed range. Check the form and try again.')
    case '42501':
      return new ServiceError('You do not have permission to do that.')
    case 'PGRST301':
    case 'PGRST303':
      return new ServiceError('Your session has expired. Please sign in again.')
  }
  if (/row-level security|permission denied/i.test(text)) return new ServiceError('You do not have permission to do that.')
  if (/JWT/i.test(text)) return new ServiceError('Your session has expired. Please sign in again.')
  return new ServiceError('The server could not complete this request. Please try again.')
}

/** Throws the request's error, if any, as a ServiceError. */
function check<T>(result: { data: T; error: unknown }): T {
  if (result.error) throw toServiceError(result.error)
  return result.data
}

// --- Loading -------------------------------------------------------------------------------

const PAGE = 1000
const orderColumn: Record<string, string> = {
  trainer_compensation: 'trainer_id',
  payment_proofs: 'payment_id',
  payment_reviews: 'payment_id',
  nutrition_targets: 'member_id',
  fitness_profiles: 'member_id',
  notification_reads: 'notification_key',
  member_notes: 'member_id',
  member_preferences: 'member_id',
}

async function fetchAll(table: string): Promise<Row[]> {
  const rows: Row[] = []
  // The API returns at most 1000 rows per request, so read in pages.
  for (let from = 0; ; from += PAGE) {
    const page = check(await client().from(table).select('*').order(orderColumn[table] ?? 'id').range(from, from + PAGE - 1)) as Row[]
    rows.push(...page)
    if (page.length < PAGE) return rows
  }
}

// shortcut: loads everything the user may read at once; fine for one gym's data, switch to
// per-screen queries (date ranges, pagination) when a gym has tens of thousands of rows.
async function loadNow(): Promise<void> {
  const tables = await Promise.all(LOAD_TABLES.map(async (name) => [name, await fetchAll(name)] as const))
  replaceData(fromRows(Object.fromEntries(tables)))
}

/** Loads (or reloads) all data from the database. Waits for pending saves first. */
export function loadRemoteData(): Promise<void> {
  return enqueue(loadNow)
}

// --- Saving --------------------------------------------------------------------------------

const keyOf = (spec: TableSpec, row: Row) => spec.key.map((column) => String(row[column])).join('|')
const keyMatch = (spec: TableSpec, row: Row) => Object.fromEntries(spec.key.map((column) => [column, row[column]]))

export interface TableDiff {
  spec: TableSpec
  inserts: Row[]
  updates: { row: Row; changes: Row }[]
  deletes: Row[]
}

/** What changed between two versions of the data, table by table (pure: unit tested). */
export function diffRows(before: Record<string, Row[]>, after: Record<string, Row[]>): TableDiff[] {
  return TABLES.map((spec) => {
    const old = new Map((before[spec.name] ?? []).map((row) => [keyOf(spec, row), row]))
    const next = new Map((after[spec.name] ?? []).map((row) => [keyOf(spec, row), row]))
    const diff: TableDiff = { spec, inserts: [], updates: [], deletes: [] }
    for (const [key, row] of next) {
      const previous = old.get(key)
      if (!previous) diff.inserts.push(row)
      else if (JSON.stringify(previous) !== JSON.stringify(row)) {
        const changes = Object.fromEntries(Object.entries(row).filter(([column, value]) => JSON.stringify(previous[column]) !== JSON.stringify(value)))
        diff.updates.push({ row, changes })
      }
    }
    for (const [key, row] of old) if (!next.has(key)) diff.deletes.push(row)
    return diff
  }).filter((diff) => diff.inserts.length || diff.updates.length || diff.deletes.length)
}

async function push(diffs: TableDiff[]): Promise<void> {
  const sb = client()
  // Children first for deletes; database cascades remove session exercises with their session.
  for (const { spec, deletes } of [...diffs].reverse()) {
    if (!deletes.length || spec.name === 'session_exercises') continue
    for (const row of deletes) {
      const deleted = check(await sb.from(spec.name).delete().match(keyMatch(spec, row)).select(spec.key.join(','))) as Row[]
      if (!deleted.length) throw new ServiceError('You do not have permission to remove this, or it was already removed.')
    }
  }
  for (const { spec, inserts, updates } of diffs) {
    if (spec.name === 'session_exercises') {
      for (const { session_id, exercises } of [...inserts, ...updates.map((update) => update.row)]) {
        check(await sb.rpc('replace_session_exercises', { p_session_id: session_id, p_exercises: exercises }))
      }
      continue
    }
    if (inserts.length) {
      if (spec.gymOnInsert && !currentGymId) throw new ServiceError('Your account is not linked to a gym.')
      const rows = inserts.map((row) => ({ ...row, ...(spec.gymOnInsert ? { gym_id: currentGymId } : {}), ...spec.insertExtras?.(row) }))
      check(await sb.from(spec.name).insert(rows))
    }
    for (const { row, changes } of updates) {
      const updated = check(await sb.from(spec.name).update(changes).match(keyMatch(spec, row)).select(spec.key.join(','))) as Row[]
      // Row-level security hides rows instead of failing; treat "nothing updated" as refused.
      if (!updated.length) throw new ServiceError('You do not have permission to change this, or it no longer exists.')
    }
  }
}

/**
 * Runs a service change locally, then saves the difference to the database. On failure
 * the local change is undone, the data is reloaded (a save can fail half way) and the
 * error is thrown as a ServiceError for the screen to show.
 */
export function saveRemote<T>(action: () => T): Promise<T> {
  return enqueue(async () => {
    const before = db()
    const result = action()
    const after = db()
    if (after !== before) {
      try {
        await push(diffRows(toRows(before), toRows(after)))
      } catch (error) {
        replaceData(before)
        await loadNow().catch(() => undefined)
        throw toServiceError(error)
      }
    }
    return structuredClone(result)
  })
}

/**
 * Calls a database function for a change that must be checked and applied by the server
 * (payments, renewals, check-ins). `validate` runs the service's own checks first, on a
 * throwaway copy, so forms still get field-level errors. Reloads the data afterwards.
 */
/** A database function whose result changes nothing the app has loaded (no reload). */
export async function callRpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  return check(await client().rpc(name, args)) as T
}

export function callRemote<T>(call: (sb: SupabaseClient) => PromiseLike<{ data: T; error: unknown }>, validate?: () => unknown): Promise<T> {
  return enqueue(async () => {
    if (validate) dryRun(validate)
    const data = check(await call(client()))
    await loadNow()
    return data
  })
}

// --- Private files ----------------------------------------------------------------------------

/** Signed URLs last 10 minutes: long enough to look at, short enough not to be shared around. */
const SIGNED_URL_SECONDS = 600

export async function uploadPrivateFile(bucket: 'payment-proofs' | 'progress-photos', path: string, dataUrl: string): Promise<void> {
  const blob = await (await fetch(dataUrl)).blob()
  check(await client().storage.from(bucket).upload(path, blob, { contentType: blob.type, upsert: false }))
}

export async function removePrivateFile(bucket: 'payment-proofs' | 'progress-photos', path: string): Promise<void> {
  check(await client().storage.from(bucket).remove([path]))
}

export async function signedUrls(bucket: 'payment-proofs' | 'progress-photos', paths: string[]): Promise<Map<string, string>> {
  if (!paths.length) return new Map()
  const signed = check(await client().storage.from(bucket).createSignedUrls(paths, SIGNED_URL_SECONDS)) as { path: string | null; signedUrl: string }[]
  return new Map(signed.filter((item) => item.path && item.signedUrl).map((item) => [item.path!, item.signedUrl]))
}

export function remoteGymId(): string {
  if (!currentGymId) throw new ServiceError('Your account is not linked to a gym.')
  return currentGymId
}

// --- Gym settings -------------------------------------------------------------------------------

/** The gym row and its settings, merged into the app's BusinessSettings shape by the caller. */
export async function fetchGymSettings(): Promise<{ gym: Row; settings: Row | null }> {
  const gymId = remoteGymId()
  const gym = check(await client().from('gyms').select('*').eq('id', gymId).single()) as Row
  const settings = check(await client().from('gym_settings').select('*').eq('gym_id', gymId).maybeSingle()) as Row | null
  return { gym, settings }
}

/** Saves settings (owner only; row-level security refuses anyone else). */
export async function saveGymSettings(gym: Row, settings: Row, featureFlags: Row): Promise<void> {
  const gymId = remoteGymId()
  await enqueue(async () => {
    const saved = check(await client().from('gym_settings').update({ settings, feature_flags: featureFlags }).eq('gym_id', gymId).select('gym_id')) as Row[]
    if (!saved.length) throw new ServiceError('Only the gym owner can change settings.')
    check(await client().from('gyms').update(gym).eq('id', gymId).select('id'))
  })
}
