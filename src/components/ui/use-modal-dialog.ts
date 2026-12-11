import { useEffect, useRef, type MouseEvent } from 'react'

/**
 * Connects a native <dialog> element to React state. The browser then provides, for free:
 * focus moved into the dialog and returned afterwards, Esc to close, the rest of the page
 * made inert, and rendering above everything else (the "top layer").
 */
export function useModalDialog(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    // Fires for Esc and for dialog.close(); keeps React state in sync.
    const handleClose = () => onClose()
    dialog.addEventListener('close', handleClose)
    return () => dialog.removeEventListener('close', handleClose)
  }, [onClose])

  /** Clicking the dimmed backdrop (the dialog element itself, outside its content) closes it. */
  const onBackdropClick = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === event.currentTarget) onClose()
  }

  return { ref, onBackdropClick }
}
