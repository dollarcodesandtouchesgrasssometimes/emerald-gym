import { X } from 'lucide-react'
import { useId, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { Button } from './Button'
import { useModalDialog } from './use-modal-dialog'

export interface DrawerProps {
  open: boolean
  onClose: () => void
  title: string
  /** 'left' for navigation, 'right' for detail panels, 'bottom' for mobile sheets. */
  side?: 'left' | 'right' | 'bottom'
  /** Visually hide the title (still read by screen readers). */
  hideTitle?: boolean
  children: ReactNode
  /** Right drawer width: md for details, lg for long forms. */
  width?: 'md' | 'lg'
}

const placement = {
  left: 'mr-auto ml-0 h-dvh max-h-dvh w-[min(20rem,85vw)] rounded-r-xl border-r',
  right:
    'mr-0 ml-auto h-dvh max-h-dvh rounded-l-xl border-l max-sm:mt-auto max-sm:mb-0 max-sm:ml-0 max-sm:h-auto max-sm:max-h-[92dvh] max-sm:w-full max-sm:max-w-full max-sm:rounded-l-none max-sm:rounded-t-[1.5rem] max-sm:border-l-0 max-sm:border-t max-sm:motion-safe:animate-rise',
  bottom: 'mt-auto mb-0 max-h-[85dvh] w-full max-w-full rounded-t-[1.5rem] border-t motion-safe:animate-rise',
}

/** Panel that slides over the page from an edge. Built on the same native <dialog> as Dialog. */
export function Drawer({ open, onClose, title, side = 'right', hideTitle = false, children, width = 'md' }: DrawerProps) {
  const { ref, onBackdropClick } = useModalDialog(open, onClose)
  const titleId = useId()

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClick={onBackdropClick}
      className={cn('bg-card p-0 text-card-foreground shadow-lift', placement[side], side === 'right' && (width === 'lg' ? 'w-[min(42rem,95vw)]' : 'w-[min(28rem,90vw)]'))}
    >
      {open && (
        <div className="flex h-full max-h-[inherit] flex-col">
          <div className={cn('flex items-center justify-between gap-4 px-4 py-3', !hideTitle && 'border-b')}>
            <h2 id={titleId} className={cn('font-semibold', hideTitle && 'sr-only')}>
              {title}
            </h2>
            <Button variant="ghost" size="icon" aria-label="Close" onClick={onClose} className="ml-auto">
              <X aria-hidden="true" />
            </Button>
          </div>
          <div className="flex-1 overflow-y-auto p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{children}</div>
        </div>
      )}
    </dialog>
  )
}
