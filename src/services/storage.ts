/**
 * Safe wrappers around localStorage.
 *
 * localStorage can throw (private browsing, storage disabled, quota full) or be
 * missing entirely (server-side rendering, some embedded webviews). These
 * helpers never throw, so callers can treat storage as "best effort".
 *
 * Only store non-sensitive preferences here. Never store tokens or personal data.
 */

export function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

export function writeStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value)
  } catch {
    // Ignore: the preference simply will not survive a reload.
  }
}

export function removeStorage(key: string): void {
  try {
    window.localStorage.removeItem(key)
  } catch {
    // Ignore.
  }
}
