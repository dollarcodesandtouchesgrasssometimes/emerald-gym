import { CircleAlert, FlaskConical, Info, TriangleAlert, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

type NoticeTone = 'info' | 'warning' | 'danger' | 'simulation'

const tones: Record<NoticeTone, { classes: string; icon: LucideIcon }> = {
  info: { classes: 'border-info/30 bg-info/8', icon: Info },
  warning: { classes: 'border-warning/40 bg-warning/10', icon: TriangleAlert },
  danger: { classes: 'border-danger/30 bg-danger/8', icon: CircleAlert },
  simulation: { classes: 'border-dashed border-info/50 bg-info/6', icon: FlaskConical },
}

interface NoticeProps {
  tone?: NoticeTone
  title?: string
  children: ReactNode
  className?: string
}

/**
 * Inline message box. Use tone="simulation" for anything that only pretends to work
 * until a backend exists (payment gateway, WhatsApp, QR), so nobody mistakes it for real.
 */
export function Notice({ tone = 'info', title, children, className }: NoticeProps) {
  const { classes, icon: Icon } = tones[tone]
  return (
    <div className={cn('flex gap-3 rounded-lg border p-3 text-sm', classes, className)}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 space-y-0.5">
        {title && <p className="font-medium">{title}</p>}
        <div className="text-muted-foreground">{children}</div>
      </div>
    </div>
  )
}
