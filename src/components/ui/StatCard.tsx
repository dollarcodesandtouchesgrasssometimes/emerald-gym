import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

interface StatCardProps {
  label: string
  value: ReactNode
  /** Context under the value, e.g. "3 currently in the gym". */
  hint?: ReactNode
  icon?: LucideIcon
  className?: string
}

/** One key number with a label. Used in rows on dashboards. */
export function StatCard({ label, value, hint, icon: Icon, className }: StatCardProps) {
  return (
    <div className={cn('rounded-[1.25rem] border border-border/70 bg-card p-4 text-card-foreground shadow-soft sm:p-5', className)}>
      <div className="flex items-center justify-between gap-2 text-[0.8rem] font-medium text-muted-foreground">
        <span>{label}</span>
        {Icon && <Icon className="size-4" aria-hidden="true" />}
      </div>
      <p className="stat-number mt-3 text-[1.75rem] leading-none">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}
