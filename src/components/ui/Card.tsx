import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '@/lib/cn'

/** Bordered surface that groups related content. */
export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('rounded-[1.25rem] border border-border/70 bg-card text-card-foreground shadow-soft', className)} {...props} />
}

interface CardHeaderProps {
  title: ReactNode
  description?: ReactNode
  /** Optional control on the right, e.g. a "View all" link. */
  action?: ReactNode
  /** Heading level for the document outline. Default h2. */
  as?: 'h2' | 'h3'
}

export function CardHeader({ title, description, action, as: Heading = 'h2' }: CardHeaderProps) {
  return (
    <div className="flex items-start justify-between gap-4 px-5 pt-5">
      <div className="min-w-0">
        <Heading className="font-display text-[1.02rem] font-semibold tracking-tight">{title}</Heading>
        {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}

export function CardContent({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('p-5', className)} {...props} />
}
