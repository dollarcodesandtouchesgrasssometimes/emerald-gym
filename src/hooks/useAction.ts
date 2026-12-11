import { useCallback, useState } from 'react'
import { toast } from '@/components/ui'
import { usesSupabase } from '@/config/data-source'
import { errorMessage, ServiceError } from '@/services/mock-latency'

export type ActionResult<T> = { ok: true; value: T } | { ok: false }

/**
 * Runs a change (a service call that saves something) and handles the boring parts:
 * a busy flag to disable buttons, field errors for forms, and toasts.
 *
 *   const save = useAction(createMember, { success: (member) => `${member.firstName} added` })
 *   const result = await save.run(input)
 *   if (result.ok) navigate(`/owner/members/${result.value.id}`)
 *
 * The success toast is shown only after the service confirmed the change.
 */
/** After React shows the errors, move keyboard focus to the first invalid field. */
function focusFirstInvalidField() {
  requestAnimationFrame(() => {
    const scope = document.querySelector('dialog[open]') ?? document.querySelector('main')
    scope?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  })
}

export function useAction<Args extends unknown[], Result>(
  action: (...args: Args) => Promise<Result>,
  options: { success?: string | ((result: Result) => string) } = {},
) {
  const [isBusy, setBusy] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const { success } = options

  const run = useCallback(
    async (...args: Args): Promise<ActionResult<Result>> => {
      // Real mode: don't start a save that cannot reach the server (the demo works offline).
      if (usesSupabase && !navigator.onLine) {
        toast.error("You're offline. Nothing was saved: try again when you're connected.")
        return { ok: false }
      }
      setBusy(true)
      setFieldErrors({})
      try {
        const result = await action(...args)
        if (success) toast.success(typeof success === 'function' ? success(result) : success)
        return { ok: true, value: result }
      } catch (error) {
        if (error instanceof ServiceError) {
          setFieldErrors(error.fieldErrors)
          if (Object.keys(error.fieldErrors).length) focusFirstInvalidField()
        }
        toast.error(errorMessage(error))
        return { ok: false }
      } finally {
        setBusy(false)
      }
    },
    [action, success],
  )

  return { run, isBusy, fieldErrors, setFieldErrors, clearErrors: () => setFieldErrors({}) }
}
