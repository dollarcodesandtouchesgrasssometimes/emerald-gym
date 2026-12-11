import { StatusBadge } from '@/components/ui'
import type { StatusTone } from '@/types/common'
import type { MembershipStatus } from '@/types/gym'

const display: Record<MembershipStatus, { label: string; tone: StatusTone }> = {
  active: { label: 'Active', tone: 'success' },
  expiring: { label: 'Expiring', tone: 'warning' },
  expired: { label: 'Expired', tone: 'danger' },
  upcoming: { label: 'Upcoming', tone: 'info' },
}

/** Membership status with the same label and colour everywhere in both portals. */
export function MembershipStatusBadge({ status }: { status: MembershipStatus | null }) {
  if (!status) return <StatusBadge tone="neutral">No plan</StatusBadge>
  const { label, tone } = display[status]
  return <StatusBadge tone={tone}>{label}</StatusBadge>
}
