import { Card, CardContent, CardHeader, EmptyState, StatusBadge } from '@/components/ui'
import { notificationChannelLabels } from '@/config/business'
import { useAsync } from '@/hooks/useAsync'
import { formatDateTime, formatNumber } from '@/lib/format'
import { listDeliveries } from '@/services/messaging'
import { deliveryStatusLabels } from './labels'

const tones = { simulated: 'info', not_connected: 'neutral', disabled: 'neutral' } as const

/** Recent (simulated) sends from announcements and automations. */
export function DeliveryLog({ limit = 12 }: { limit?: number }) {
  const deliveries = useAsync(() => listDeliveries(limit), [limit])
  return (
    <Card className="h-fit">
      <CardHeader title="Delivery log" description="Simulated: no messages leave this app." />
      <CardContent className="pt-3">
        {deliveries.status === 'success' && deliveries.data.length === 0 && <EmptyState title="Nothing sent yet" className="py-6" />}
        <ul className="divide-y">
          {deliveries.status === 'success' &&
            deliveries.data.map((delivery) => (
              <li key={delivery.id} className="space-y-1 py-2.5 text-sm first:pt-0 last:pb-0">
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 font-medium">{delivery.source.label}</p>
                  <StatusBadge tone={tones[delivery.status]}>{deliveryStatusLabels[delivery.status]}</StatusBadge>
                </div>
                <p className="text-muted-foreground">
                  {notificationChannelLabels[delivery.channel]} · {delivery.status === 'simulated' ? `${formatNumber(delivery.recipientCount)} ${delivery.recipientCount === 1 ? 'recipient' : 'recipients'}` : `nothing sent (${formatNumber(delivery.recipientCount)} would match)`} · {formatDateTime(delivery.createdAt)}
                </p>
              </li>
            ))}
        </ul>
      </CardContent>
    </Card>
  )
}
