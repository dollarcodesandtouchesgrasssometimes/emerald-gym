import { Bell, MessageCircle, Smartphone } from 'lucide-react'
import { notificationChannelConnection, notificationChannelLabels } from '@/config/business'
import { cn } from '@/lib/cn'
import { useSettings } from '@/store/settings'
import type { NotificationChannel } from '@/types/gym'
import { deliveryStatusLabels } from './labels'

const icons = { in_app: Bell, push: Smartphone, whatsapp: MessageCircle }

/** A channel with its live connection state, so nobody assumes WhatsApp actually sends. */
export function ChannelStatusBadge({ channel }: { channel: NotificationChannel }) {
  const { notifications } = useSettings()
  const Icon = icons[channel]
  const state = !notifications.enabledChannels[channel] ? 'disabled' : notificationChannelConnection[channel]
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap',
        state === 'simulated' ? 'border-info/40 text-info' : 'border-dashed text-muted-foreground',
      )}
    >
      <Icon className="size-3" aria-hidden="true" />
      {notificationChannelLabels[channel]}
      <span className="font-normal">· {deliveryStatusLabels[state]}</span>
    </span>
  )
}
