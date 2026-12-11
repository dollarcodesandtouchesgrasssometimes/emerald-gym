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
      className={cn('m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] rounded-xl border bg-card p-0 text-card-foreground shadow-xl', widths[size])}
    >
      {open && (
        <div className="p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 id={titleId} className="text-lg font-semibold">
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
          {footer && <div className="mt-6 flex flex-wrap justify-end gap-2">{footer}</div>}
        </div>
      )}
    </dialog>
  )
}
