import { useState, type ReactNode } from 'react'
import { Button } from './Button'
import { Dialog } from './Dialog'

interface ConfirmDialogProps {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  children?: ReactNode
  confirmLabel: string
  /** 'danger' for destructive actions such as delete or archive. */
  tone?: 'primary' | 'danger'
  /** May return a promise; the dialog shows a busy state and closes on success. */
  onConfirm: () => unknown
  /** Disable the confirm button, e.g. until a required checkbox is ticked. */
  confirmDisabled?: boolean
}

/** "Are you sure?" dialog. The safe choice (Cancel) comes first and gets focus. */
export function ConfirmDialog({ open, onClose, title, description, children, confirmLabel, tone = 'primary', onConfirm, confirmDisabled }: ConfirmDialogProps) {
  const [isBusy, setBusy] = useState(false)

  const confirm = async () => {
    setBusy(true)
    try {
      await onConfirm()
      onClose()
    } catch {
      // The caller shows the error (usually a toast); keep the dialog open to retry.
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} autoFocus>
            Cancel
          </Button>
          <Button variant={tone} onClick={confirm} disabled={isBusy || confirmDisabled}>
            {isBusy ? 'Working…' : confirmLabel}
          </Button>
        </>
      }
    >
      {children}
    </Dialog>
  )
}
