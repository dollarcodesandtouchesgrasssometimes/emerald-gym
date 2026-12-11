import { useCallback, useEffect, useState } from 'react'
import { useDataVersion } from '@/services/mock-db'

export type AsyncState<T> =
  | { status: 'loading'; reload: () => void }
  | { status: 'error'; error: unknown; reload: () => void }
  | { status: 'success'; data: T; reload: () => void; isRefreshing: boolean }

type Settled<T> = { key: string; version: string } & ({ status: 'error'; error: unknown } | { status: 'success'; data: T })

/**
 * Runs an async function (usually a service call) and tracks loading, error and data.
 *
 *   const dashboard = useAsync(getOwnerDashboard)
 *   const member = useAsync(() => getMember(memberId), [memberId])
 *
 * - `dependencies` must be simple values (ids, strings, numbers). When they change, the
 *   screen shows a loading state and fetches again.
 * - When any data changes elsewhere in the app (a payment approved, a member edited),
 *   it refetches in the background and keeps showing the current data meanwhile, so
 *   related screens stay in sync without flashing.
 * - Responses that arrive out of order are ignored.
 */
export function useAsync<T>(
  load: () => Promise<T>,
  dependencies: readonly (string | number | boolean | null | undefined)[] = [],
): AsyncState<T> {
  const [attempt, setAttempt] = useState(0)
  const [settled, setSettled] = useState<Settled<T> | null>(null)
  const dataVersion = useDataVersion()
  const reload = useCallback(() => setAttempt((value) => value + 1), [])
  const key = JSON.stringify(dependencies)
  const version = `${attempt}:${dataVersion}`

  useEffect(() => {
    let isCurrent = true
    load().then(
      (data) => isCurrent && setSettled({ key, version, status: 'success', data }),
      (error: unknown) => isCurrent && setSettled({ key, version, status: 'error', error }),
    )
    return () => {
      isCurrent = false
    }
    // `load` is usually a new inline function on every render; `key` and `version` capture what it depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, version])

  if (!settled || settled.key !== key) return { status: 'loading', reload }
  if (settled.status === 'error') {
    return settled.version === version ? { status: 'error', error: settled.error, reload } : { status: 'loading', reload }
  }
  return { status: 'success', data: settled.data, reload, isRefreshing: settled.version !== version }
}
