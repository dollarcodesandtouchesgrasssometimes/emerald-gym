import { WifiOff } from 'lucide-react'
import { usesSupabase } from '@/config/data-source'
import { useOnlineStatus } from './online-status'

/** A small pill at the top of every screen while the device is offline. */
export function ConnectivityBanner() {
  const online = useOnlineStatus()
  // The live region stays mounted so screen readers announce the change.
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center px-3 pt-[max(0.5rem,env(safe-area-inset-top))] print:hidden">
      {!online && (
        <p className="pointer-events-auto flex items-center gap-2 rounded-full border border-warning/40 bg-card px-3 py-1.5 text-xs font-medium shadow-md">
          <WifiOff className="size-3.5 shrink-0 text-warning" aria-hidden="true" />
          {usesSupabase ? "You're offline. Changes can't be saved until you reconnect." : "You're offline. The demo keeps working."}
        </p>
      )}
    </div>
  )
}
