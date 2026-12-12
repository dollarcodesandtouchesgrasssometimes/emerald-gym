import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { cn } from '@/lib/cn'

/**
 * Form fields that share one accessible pattern: a <label>, optional hint, optional
 * error (announced by screen readers via aria-describedby and aria-invalid).
 */

interface FieldShellProps {
  id: string
  label: string
  hint?: ReactNode
  error?: string
  hideLabel?: boolean
  required?: boolean
  children: (describedBy: string | undefined) => ReactNode
}

export function FieldShell({ id, label, hint, error, hideLabel, required, children }: FieldShellProps) {
  const hintId = hint ? `${id}-hint` : undefined
  const errorId = error ? `${id}-error` : undefined
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className={cn('block text-sm font-medium', hideLabel && 'sr-only')}>
        {label}
        {required && <span className="text-danger" aria-hidden="true"> *</span>}
      </label>
      {children([hintId, errorId].filter(Boolean).join(' ') || undefined)}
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

const controlClasses = 'w-full rounded-[0.75rem] border bg-background/60 px-3.5 text-sm transition-colors placeholder:text-muted-foreground hover:border-muted-foreground/40 focus-visible:border-primary disabled:cursor-not-allowed disabled:opacity-50'

interface CommonProps {
  label: string
  hint?: ReactNode
  error?: string
  hideLabel?: boolean
}

export interface SelectOption {
  value: string
  label: string
  disabled?: boolean
}

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'children'>, CommonProps {
  options: SelectOption[]
  /** Optional first option with an empty value, e.g. "Choose a plan". */
  placeholder?: string
}

/** Native <select>: best keyboard, screen reader and mobile support for free. */
export function Select({ label, hint, error, hideLabel, options, placeholder, id, className, required, ...props }: SelectProps) {
  const generatedId = useId()
  const selectId = id ?? generatedId
  return (
    <FieldShell id={selectId} label={label} hint={hint} error={error} hideLabel={hideLabel} required={required}>
      {(describedBy) => (
        <select
          id={selectId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          required={required}
          className={cn(controlClasses, 'h-11 pr-8', error && 'border-danger', className)}
          {...props}
        >
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {options.map((option) => (
            <option key={option.value} value={option.value} disabled={option.disabled}>
              {option.label}
            </option>
          ))}
        </select>
      )}
    </FieldShell>
  )
}

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement>, CommonProps {}

export function Textarea({ label, hint, error, hideLabel, id, className, required, rows = 4, ...props }: TextareaProps) {
  const generatedId = useId()
  const textareaId = id ?? generatedId
  return (
    <FieldShell id={textareaId} label={label} hint={hint} error={error} hideLabel={hideLabel} required={required}>
      {(describedBy) => (
        <textarea
          id={textareaId}
          rows={rows}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          required={required}
          className={cn(controlClasses, 'py-2', error && 'border-danger', className)}
          {...props}
        />
      )}
    </FieldShell>
  )
}

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: ReactNode
  description?: ReactNode
  error?: string
}

/** Checkbox with a clickable label and optional description. */
export function Checkbox({ label, description, error, id, className, ...props }: CheckboxProps) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const descriptionId = description ? `${inputId}-description` : undefined
  const errorId = error ? `${inputId}-error` : undefined
  return (
    <div className={cn('flex items-start gap-3', className)}>
      <input
        id={inputId}
        type="checkbox"
        aria-describedby={[descriptionId, errorId].filter(Boolean).join(' ') || undefined}
        aria-invalid={error ? true : undefined}
        className="mt-0.5 size-4 shrink-0 accent-primary"
        {...props}
      />
      <div className="min-w-0 text-sm">
        <label htmlFor={inputId} className="font-medium">
          {label}
        </label>
        {description && (
          <p id={descriptionId} className="text-muted-foreground">
            {description}
          </p>
        )}
        {error && (
          <p id={errorId} className="text-danger">
            {error}
          </p>
        )}
      </div>
    </div>
  )
}

export interface SwitchProps {
  checked: boolean
  onChange: (checked: boolean) => void
  label: string
  description?: ReactNode
  disabled?: boolean
  /** Visually hide the label (e.g. inside a table row that already names it). */
  hideLabel?: boolean
}

/** On/off toggle (role="switch"), for settings that apply immediately. */
export function Switch({ checked, onChange, label, description, disabled, hideLabel }: SwitchProps) {
  const id = useId()
  return (
    <div className="flex items-start justify-between gap-4">
      <div className={cn('min-w-0 text-sm', hideLabel && 'sr-only')}>
        <label htmlFor={id} className="font-medium">
          {label}
        </label>
        {description && <p className="text-muted-foreground">{description}</p>}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 border-transparent transition-colors disabled:cursor-not-allowed disabled:opacity-50',
          checked ? 'bg-primary' : 'bg-muted-foreground/30',
        )}
      >
        <span className={cn('inline-block size-5 rounded-full bg-background shadow transition-transform', checked ? 'translate-x-5' : 'translate-x-0')} />
      </button>
    </div>
  )
}

/** Groups related fields under a heading (<fieldset>/<legend>). */
export function FieldGroup({ legend, description, children, className }: { legend: string; description?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <fieldset className={cn('space-y-4', className)}>
      <legend className="text-sm font-semibold">{legend}</legend>
      {description && <p className="-mt-2 text-sm text-muted-foreground">{description}</p>}
      {children}
    </fieldset>
  )
}
