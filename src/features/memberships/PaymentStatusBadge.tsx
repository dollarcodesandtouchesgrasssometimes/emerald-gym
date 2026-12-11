import { FlaskConical } from 'lucide-react'
import { StatusBadge } from '@/components/ui'
import { paymentStatusLabels } from '@/domain/payments'
import type { StatusTone } from '@/types/common'
import type { PaymentStatus } from '@/types/gym'

const tones: Record<PaymentStatus, StatusTone> = {
  paid: 'success',
  pending: 'info',
  under_review: 'warning',
  rejected: 'danger',
  failed: 'danger',
}

/** `labels` lets a screen reword a status, e.g. members see "Being verified" for "Needs review". */
export function PaymentStatusBadge({ status, labels }: { status: PaymentStatus; labels?: Partial<Record<PaymentStatus, string>> }) {
  return <StatusBadge tone={tones[status]}>{labels?.[status] ?? paymentStatusLabels[status]}</StatusBadge>
}

/** Marks a record created by a simulated integration (gateway, messaging). */
export function SimulationBadge({ label = 'Simulation' }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-dashed border-info/60 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-info">
      <FlaskConical className="size-3" aria-hidden="true" />
      {label}
    </span>
  )
}
