import { isRunningInstalled } from './install-prompt'

/** The viewport content for the installed app: same layout, but the scale is fixed at 1. */
export function lockedViewport(content: string): string {
  const kept = content
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part && !/^(minimum-scale|maximum-scale|user-scalable)\s*=/i.test(part))
  return [...kept, 'minimum-scale=1', 'maximum-scale=1', 'user-scalable=no'].join(', ')
}

/**
 * Installed app only (home screen / dock): stop pinch and double-tap zoom so it behaves like a
 * native app. In a normal browser tab nothing changes, so accessibility zoom keeps working there.
 *
 * - Android/Chrome honours `user-scalable=no` in the viewport.
 * - iOS ignores `user-scalable=no` (since iOS 10), so pinches are cancelled with WebKit's
 *   non-passive `gesture*` events and two-finger `touchmove`. One-finger scrolling, carousels
 *   and taps are untouched.
 * - `html.installed-app` sets `touch-action: pan-x pan-y` (see index.css), which removes pinch
 *   zoom where the browser supports it.
 */
export function lockZoomWhenInstalled(): void {
  if (!isRunningInstalled()) return
  document.documentElement.classList.add('installed-app')

  const viewport = document.querySelector<HTMLMetaElement>('meta[name="viewport"]')
  if (viewport) viewport.content = lockedViewport(viewport.content)

  const cancel = (event: Event) => event.preventDefault()
  for (const type of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(type, cancel, { passive: false })
  document.addEventListener('touchmove', (event) => { if (event.touches.length > 1) event.preventDefault() }, { passive: false })
}
