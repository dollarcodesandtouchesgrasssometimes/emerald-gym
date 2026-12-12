import { useId, type InputHTMLAttributes, type ReactNode } from 'react'
import { cn } from '@/lib/cn'

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  /** Helper text under the field. */
  hint?: ReactNode
  /** Error message. Marks the field invalid and is announced by screen readers. */
  error?: string
  /** Hide the label visually but keep it for screen readers (e.g. search boxes). */
  hideLabel?: boolean
}

/** Text input with a label, optional hint and error, all wired together for accessibility. */
export function Input({ label, hint, error, hideLabel = false, id, className, ...props }: InputProps) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const hintId = hint ? `${inputId}-hint` : undefined
  const errorId = error ? `${inputId}-error` : undefined

  return (
    <div className="space-y-1.5">
      <label htmlFor={inputId} className={cn('block text-sm font-medium', hideLabel && 'sr-only')}>
        {label}
      </label>
      <input
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={[hintId, errorId].filter(Boolean).join(' ') || undefined}
        className={cn(
          'h-11 w-full rounded-[0.75rem] border bg-background/60 px-3.5 text-sm transition-colors placeholder:text-muted-foreground hover:border-muted-foreground/40 focus-visible:border-primary disabled:opacity-50',
          error && 'border-danger',
          className,
        )}
        {...props}
      />
      {hint && !error && (
        <p id={hintId} className="text-sm text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  )
}
