import { RefreshCw } from 'lucide-react'
import { useLocation } from 'react-router'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { Button } from '@/components/ui'

const CHECK_EVERY_MS = 60 * 60 * 1000
/** Screens where a reload would lose work in progress: a live workout, a payment, a receipt being shared. */
const BUSY_SCREENS = /\/workouts\/session\/|\/workouts\/routines\/|\/payments\/pay\//

/**
 * Registers the service worker and tells the user when a new version is ready.
 * It never reloads by itself, so an open form or a workout in progress is not interrupted:
 * the user reloads when they are ready, or the new version loads next time the app opens.
 */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (registration) setInterval(() => void registration.update(), CHECK_EVERY_MS)
    },
  })

  const { pathname } = useLocation()

  // Wait until the user leaves a screen with work in progress; the prompt then appears.
  if (!needRefresh || BUSY_SCREENS.test(pathname)) return null
  return (
    <div role="status" className="fixed inset-x-3 bottom-[calc(6.75rem+env(safe-area-inset-bottom))] z-50 rounded-xl border bg-card p-4 shadow-lg sm:left-auto sm:w-80 md:bottom-4 print:hidden">
      <p className="flex items-center gap-2 font-medium">
        <RefreshCw className="size-4 text-primary" aria-hidden="true" />
        Update available
      </p>
      <p className="mt-1 text-sm text-muted-foreground">Reload when you've finished what you're doing. Anything not yet saved on this screen would be lost.</p>
      <div className="mt-3 flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={() => setNeedRefresh(false)}>
          Later
        </Button>
        <Button size="sm" onClick={() => void updateServiceWorker(true)}>
          Reload
        </Button>
      </div>
    </div>
  )
}
