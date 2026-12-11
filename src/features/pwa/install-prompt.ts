import { useSyncExternalStore } from 'react'

/** Chrome/Edge/Android's install event (not in the TypeScript DOM types yet). */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let deferred: BeforeInstallPromptEvent | null = null
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((listener) => listener())

/** Call once at startup: the browser fires the event early, before any screen mounts. */
export function listenForInstallPrompt() {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault() // keep it for our own Install button instead of the browser's mini-bar
    deferred = event as BeforeInstallPromptEvent
    notify()
  })
  window.addEventListener('appinstalled', () => {
    deferred = null
    notify()
  })
}

/** True while the browser offers a native install prompt (Chrome, Edge, Android). */
export function useCanPromptInstall(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => deferred !== null,
  )
}

/** Shows the native install dialog. Resolves true if the user installed. */
export async function promptInstall(): Promise<boolean> {
  const event = deferred
  if (!event) return false
  deferred = null // the event can be used once
  notify()
  await event.prompt()
  return (await event.userChoice).outcome === 'accepted'
}

/** Already running as the installed app (home screen / dock). */
export function isRunningInstalled(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
}

export type InstallPlatform = 'ios' | 'android' | 'desktop'

/** Which install instructions to show first. iPadOS reports itself as a Mac with touch. */
export function installPlatform(userAgent: string, maxTouchPoints = 0): InstallPlatform {
  if (/iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)) return 'ios'
  if (/Android/.test(userAgent)) return 'android'
  return 'desktop'
}
