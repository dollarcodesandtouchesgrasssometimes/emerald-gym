import { CircleAlert, CircleCheck, Info, X } from 'lucide-react'
import { cn } from '@/lib/cn'
import { dismissToast, toastStore } from './toast-store'

const icons = { success: CircleCheck, error: CircleAlert, info: Info }
const iconColour = { success: 'text-success', error: 'text-danger', info: 'text-info' }

/**
 * Renders toasts. Mounted once in RootLayout. Uses a polite live region (errors are
 * assertive) so screen readers announce messages without moving focus.
 */
export function Toaster() {
  const toasts = toastStore.useStore()
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(6.75rem+env(safe-area-inset-bottom))] z-50 flex flex-col items-center gap-2 px-4 md:right-4 md:bottom-4 md:left-auto md:items-end print:hidden">
      <div role="status" aria-live="polite" className="contents">
        {toasts.filter((item) => item.tone !== 'error').map((item) => <ToastCard key={item.id} {...item} />)}
      </div>
      <div role="alert" aria-live="assertive" className="contents">
        {toasts.filter((item) => item.tone === 'error').map((item) => <ToastCard key={item.id} {...item} />)}
      </div>
    </div>
  )
}

function ToastCard({ id, tone, message }: { id: number; tone: 'success' | 'error' | 'info'; message: string }) {
  const Icon = icons[tone]
  return (
    <div className="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-2xl border bg-card/95 p-3.5 text-sm text-card-foreground shadow-lift backdrop-blur">
      <Icon className={cn('mt-0.5 size-4 shrink-0', iconColour[tone])} aria-hidden="true" />
      <p className="min-w-0 flex-1">{message}</p>
      <button type="button" onClick={() => dismissToast(id)} aria-label="Dismiss" className="-m-1 rounded p-1 text-muted-foreground hover:text-foreground">
        <X className="size-4" aria-hidden="true" />
      </button>
    </div>
  )
}
