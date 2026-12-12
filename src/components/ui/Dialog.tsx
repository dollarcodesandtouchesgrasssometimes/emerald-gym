import { X } from 'lucide-react'
import { useId, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { Button } from './Button'
import { useModalDialog } from './use-modal-dialog'

export interface DialogProps {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  children?: ReactNode
  /** Action buttons, right-aligned. */
  footer?: ReactNode
  /** Width: md for confirmations, lg for forms, xl for previews and tables. */
  size?: 'md' | 'lg' | 'xl'
}

const widths = { md: 'max-w-md', lg: 'max-w-xl', xl: 'max-w-3xl' }

/** Centred modal for confirmations and short forms. */
export function Dialog({ open, onClose, title, description, children, footer, size = 'md' }: DialogProps) {
  const { ref, onBackdropClick } = useModalDialog(open, onClose)
  const titleId = useId()
  const descriptionId = useId()

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onClick={onBackdropClick}
      className={cn(
        'm-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] rounded-[1.5rem] border bg-card p-0 text-card-foreground shadow-lift',
        // Phones: a sheet from the bottom edge, easier to reach with a thumb.
        'max-sm:mb-0 max-sm:max-h-[92dvh] max-sm:w-full max-sm:max-w-full max-sm:rounded-b-none max-sm:border-x-0 max-sm:border-b-0 max-sm:motion-safe:animate-rise',
        widths[size],
      )}
    >
      {open && (
        <div className="p-6 max-sm:px-5 max-sm:pb-0">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 id={titleId} className="font-display text-xl font-semibold tracking-tight">
                {title}
              </h2>
              {description && (
                <p id={descriptionId} className="mt-1 text-sm text-muted-foreground">
                  {description}
                </p>
              )}
            </div>
            <Button variant="ghost" size="icon" aria-label="Close" onClick={onClose} className="-mt-2 -mr-2">
              <X aria-hidden="true" />
            </Button>
          </div>
          {children && <div className="mt-4">{children}</div>}
          {footer && (
            <div className="mt-6 flex flex-wrap justify-end gap-2 max-sm:sticky max-sm:bottom-0 max-sm:-mx-5 max-sm:mt-4 max-sm:border-t max-sm:bg-card max-sm:px-5 max-sm:pt-3 max-sm:pb-[max(1rem,env(safe-area-inset-bottom))] max-sm:[&>*]:flex-1">
              {footer}
            </div>
          )}
          {!footer && <div className="hidden max-sm:block max-sm:h-[max(1.25rem,env(safe-area-inset-bottom))]" />}
        </div>
      )}
    </dialog>
  )
}
