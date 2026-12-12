import { useRef, type KeyboardEvent } from 'react'
import { cn } from '@/lib/cn'

export interface TabItem<Value extends string> {
  value: Value
  label: string
  /** Small count shown next to the label. */
  count?: number
}

interface TabsProps<Value extends string> {
  items: TabItem<Value>[]
  value: Value
  onChange: (value: Value) => void
  /** Accessible name, e.g. "Payment status". */
  label: string
  /** Id prefix linking tabs to their panel (`${id}-panel`). */
  id: string
  className?: string
}

/**
 * Tab strip following the ARIA tabs pattern: arrow keys move between tabs, only the
 * selected tab is in the tab order. Render the panel with `<div role="tabpanel"
 * id={`${id}-panel`} aria-labelledby={`${id}-${value}`}>`.
 */
export function Tabs<Value extends string>({ items, value, onChange, label, id, className }: TabsProps<Value>) {
  const listRef = useRef<HTMLDivElement>(null)

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = items.findIndex((item) => item.value === value)
    const nextIndex =
      event.key === 'ArrowRight' ? (index + 1) % items.length
      : event.key === 'ArrowLeft' ? (index - 1 + items.length) % items.length
      : event.key === 'Home' ? 0
      : event.key === 'End' ? items.length - 1
      : -1
    if (nextIndex === -1) return
    event.preventDefault()
    onChange(items[nextIndex].value)
    listRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[nextIndex]?.focus()
  }

  return (
    <div ref={listRef} role="tablist" aria-label={label} onKeyDown={onKeyDown} className={cn('no-scrollbar -mx-1 flex snap-x gap-1 overflow-x-auto overscroll-x-contain px-1 pb-1', className)}>
      {items.map((item) => {
        const isSelected = item.value === value
        return (
          <button
            key={item.value}
            id={`${id}-${item.value}`}
            type="button"
            role="tab"
            aria-selected={isSelected}
            aria-controls={`${id}-panel`}
            tabIndex={isSelected ? 0 : -1}
            onClick={() => onChange(item.value)}
            className={cn(
              'inline-flex h-9 shrink-0 items-center gap-2 rounded-full px-3.5 text-sm pointer-coarse:h-11 font-medium whitespace-nowrap transition-colors duration-200',
              isSelected ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            {item.label}
            {item.count !== undefined && (
              <span className={cn('rounded-full px-1.5 text-xs tabular-nums', isSelected ? 'bg-background/20' : 'bg-muted')}>{item.count}</span>
            )}
          </button>
        )
      })}
    </div>
  )
}
