import { useSyncExternalStore } from 'react'
import { readStorage, writeStorage } from '@/services/storage'

/**
 * A tiny shared-state container: one value, any number of subscribers.
 *
 * React components read it with `useStore()` (built on React's useSyncExternalStore,
 * so every subscribed component re-renders when the value changes). Plain functions
 * read it with `get()`. With `storageKey`, the value is saved in localStorage so it
 * survives reloads — used for demo data and settings until a backend exists.
 */
export interface Store<T> {
  get: () => T
  set: (next: T) => void
  update: (change: (current: T) => T) => void
  subscribe: (listener: () => void) => () => void
  useStore: () => T
}

export function createStore<T>(initial: () => T, options: { storageKey?: string; revive?: (stored: unknown) => T | null } = {}): Store<T> {
  const listeners = new Set<() => void>()

  let value: T = (() => {
    if (!options.storageKey) return initial()
    const raw = readStorage(options.storageKey)
    if (raw) {
      try {
        const parsed: unknown = JSON.parse(raw)
        const revived = options.revive ? options.revive(parsed) : (parsed as T)
        if (revived) return revived
      } catch {
        // Corrupt or outdated data: fall back to the initial value.
      }
    }
    return initial()
  })()

  const set = (next: T) => {
    value = next
    if (options.storageKey) writeStorage(options.storageKey, JSON.stringify(next))
    listeners.forEach((listener) => listener())
  }

  const subscribe = (listener: () => void) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }

  return {
    get: () => value,
    set,
    update: (change) => set(change(value)),
    subscribe,
    // eslint-disable-next-line react-hooks/rules-of-hooks -- this is a custom hook factory
    useStore: () => useSyncExternalStore(subscribe, () => value),
  }
}
