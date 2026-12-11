/**
 * Makes mock data behave like a network call: async, slightly delayed, and returning a
 * copy so screens can never accidentally modify the shared mock data.
 *
 * With VITE_DATA_SOURCE=supabase, respond/perform hand over to services/remote instead.
 */
import { usesSupabase } from '@/config/data-source'
import { saveRemote } from './remote/sync'

const MOCK_LATENCY_MS = import.meta.env.DEV ? 200 : 120

export function respond<T>(value: T, latency = MOCK_LATENCY_MS): Promise<T> {
  // Real backend: the data was already loaded from the database; no artificial delay.
  if (usesSupabase) return Promise.resolve(structuredClone(value))
  return new Promise((resolve) => {
    setTimeout(() => resolve(structuredClone(value)), latency)
  })
}

/**
 * Runs a change after a short delay, like a request to a server. A thrown error
 * (usually a ServiceError) rejects the promise, just as a failed request would.
 */
export function perform<T>(action: () => T, latency = MOCK_LATENCY_MS): Promise<T> {
  // Real backend: apply locally, save the difference to the database, undo on failure.
  if (usesSupabase) return saveRemote(action)
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      try {
        resolve(structuredClone(action()))
      } catch (error) {
        reject(error)
      }
    }, latency)
  })
}

/**
 * An error a user can act on, such as "This phone number is already used by another
 * member". Screens show `message` as-is; `fieldErrors` map to form fields.
 */
export class ServiceError extends Error {
  readonly fieldErrors: Record<string, string>

  constructor(message: string, fieldErrors: Record<string, string> = {}) {
    super(message)
    this.name = 'ServiceError'
    this.fieldErrors = fieldErrors
  }
}

/** A readable message for any error, for toasts and error states. */
export function errorMessage(error: unknown): string {
  if (error instanceof ServiceError) return error.message
  return 'Something went wrong. Please try again.'
}
