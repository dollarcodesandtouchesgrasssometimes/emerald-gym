import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

/** Label/value pairs, e.g. a member's contact details. */
export function DescriptionList({ items, className }: { items: { label: string; value: ReactNode }[]; className?: string }) {
  return (
    <dl className={cn('grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2', className)}>
      {items.map((item) => (
        <div key={item.label} className="min-w-0">
          <dt className="text-muted-foreground">{item.label}</dt>
          <dd className="mt-0.5 font-medium break-words">{item.value || '—'}</dd>
        </div>
      ))}
    </dl>
  )
}
