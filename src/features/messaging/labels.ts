import type { NotificationDelivery } from '@/types/gym'

export const deliveryStatusLabels: Record<NotificationDelivery['status'], string> = {
  simulated: 'Simulated',
  not_connected: 'Not connected',
  disabled: 'Channel off',
}
