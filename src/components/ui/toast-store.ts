import { createStore } from '@/store/create-store'

export interface ToastMessage {
  id: number
  tone: 'success' | 'error' | 'info'
  message: string
}

let nextId = 1
export const toastStore = createStore<ToastMessage[]>(() => [])

function show(tone: ToastMessage['tone'], message: string, durationMs = tone === 'error' ? 7000 : 4500) {
  const id = nextId++
  toastStore.update((toasts) => [...toasts.slice(-3), { id, tone, message }])
  setTimeout(() => dismissToast(id), durationMs)
}

export function dismissToast(id: number) {
  toastStore.update((toasts) => toasts.filter((toast) => toast.id !== id))
}

/**
 * Short confirmation messages. Only call `toast.success` after the change actually
 * happened (after the awaited service call resolved), never optimistically.
 */
export const toast = {
  success: (message: string) => show('success', message),
  error: (message: string) => show('error', message),
  info: (message: string) => show('info', message),
}
