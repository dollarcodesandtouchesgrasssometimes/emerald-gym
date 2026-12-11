import { CircleAlert, Info, TriangleAlert } from 'lucide-react'
import { ButtonLink } from '@/components/ui'
import { cn } from '@/lib/cn'
import type { MemberAlert } from '@/services/member-portal'

const tones = {
  info: { icon: Info, classes: 'border-info/30 bg-info/8', iconClass: 'text-info' },
  warning: { icon: TriangleAlert, classes: 'border-warning/40 bg-warning/10', iconClass: 'text-warning' },
  danger: { icon: CircleAlert, classes: 'border-danger/30 bg-danger/8', iconClass: 'text-danger' },
}

/** Membership and payment alerts with the action that fixes them. */
export function MemberAlerts({ alerts, className }: { alerts: MemberAlert[]; className?: string }) {
  if (!alerts.length) return null
  return (
    <ul className={cn('space-y-3', className)} aria-label="Alerts">
      {alerts.map((alert) => {
        const tone = tones[alert.tone]
        return (
          <li key={alert.id} className={cn('flex flex-wrap items-center gap-3 rounded-2xl border p-4 motion-safe:animate-rise', tone.classes)}>
            <tone.icon className={cn('size-5 shrink-0', tone.iconClass)} aria-hidden="true" />
            <div className="min-w-0 flex-1 basis-52">
              <p className="font-semibold">{alert.title}</p>
              <p className="text-sm text-muted-foreground">{alert.body}</p>
            </div>
            {alert.action && (
              <ButtonLink to={alert.action.to} size="sm" variant={alert.tone === 'info' ? 'secondary' : 'primary'} className="h-10">
                {alert.action.label}
              </ButtonLink>
            )}
          </li>
        )
      })}
    </ul>
  )
}
