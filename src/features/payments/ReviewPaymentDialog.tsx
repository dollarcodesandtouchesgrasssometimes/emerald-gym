import { useState } from 'react'
import { Button, Checkbox, DescriptionList, Dialog, Notice, Textarea } from '@/components/ui'
import { paymentMethodLabels } from '@/config/business'
import { PaymentStatusBadge } from '@/features/memberships'
import { useAction } from '@/hooks/useAction'
import { formatDateTime, formatMoney } from '@/lib/format'
import { approvePayment, rejectPayment, type PaymentRow } from '@/services/payments'
import { useSettings } from '@/store/settings'
import { MockProof } from './MockProof'

/**
 * Inspect a submitted proof and approve or reject it. Approval requires the owner to
 * confirm they checked the money actually arrived: a screenshot is not settlement.
 */
export function ReviewPaymentDialog({ payment, onClose }: { payment: PaymentRow | null; onClose: () => void }) {
  return (
    <Dialog size="xl" open={payment !== null} onClose={onClose} title="Review payment" description={payment ? `${payment.memberName} · ${payment.planName}` : undefined}>
      {payment && <ReviewContent payment={payment} onDone={onClose} />}
    </Dialog>
  )
}

function ReviewContent({ payment, onDone }: { payment: PaymentRow; onDone: () => void }) {
  const { payments } = useSettings()
  const [verified, setVerified] = useState(false)
  const [note, setNote] = useState('')
  const [mode, setMode] = useState<'decide' | 'reject'>('decide')
  const [reason, setReason] = useState('')
  const approve = useAction(approvePayment, { success: (paid) => `Approved. Receipt ${paid.receiptNumber} issued.` })
  const reject = useAction(rejectPayment, { success: 'Payment rejected. The balance stays outstanding.' })
  const canReview = payment.status === 'under_review'

  return (
    <div className="grid gap-6 md:grid-cols-[15rem_1fr]">
      <div>{payment.proof ? <MockProof payment={payment} payeeName={payments.payeeName} /> : <Notice>No proof attached. This payment was recorded by the owner.</Notice>}</div>
      <div className="space-y-4">
        <DescriptionList
          items={[
            { label: 'Status', value: <PaymentStatusBadge status={payment.status} /> },
            { label: 'Amount', value: formatMoney(payment.amount) },
            { label: 'Method', value: paymentMethodLabels[payment.method] },
            { label: 'Reference given', value: <span className="font-mono">{payment.transactionReference || '—'}</span> },
            { label: 'Submitted', value: formatDateTime(payment.createdAt) },
            { label: 'Submitted by', value: payment.recordedBy === 'member' ? 'Member' : 'Owner' },
          ]}
        />
        {payment.review && (
          <Notice tone={payment.review.decision === 'approved' ? 'info' : 'danger'} title={payment.review.decision === 'approved' ? 'Approved' : 'Rejected'}>
            {formatDateTime(payment.review.reviewedAt)}
            {payment.review.reason && ` · ${payment.review.reason}`}
          </Notice>
        )}

        {canReview && mode === 'decide' && (
          <>
            <Notice tone="warning" title="A screenshot is not proof of payment">
              Screenshots can be edited or reused. Before approving, open your bank statement or UPI app and find a credit of {formatMoney(payment.amount)} with reference {payment.transactionReference || 'given above'}.
            </Notice>
            <Checkbox
              checked={verified}
              onChange={(event) => setVerified(event.target.checked)}
              label="I verified this amount was credited to our account"
              description="Required to approve. This is recorded with the payment."
            />
            <Textarea label="Note (optional)" rows={2} value={note} onChange={(event) => setNote(event.target.value)} />
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={() => setMode('reject')}>
                Reject…
              </Button>
              <Button
                disabled={!verified || approve.isBusy}
                onClick={async () => {
                  if ((await approve.run(payment.id, { settlementVerified: verified, note })).ok) onDone()
                }}
              >
                {approve.isBusy ? 'Approving…' : 'Approve payment'}
              </Button>
            </div>
          </>
        )}

        {canReview && mode === 'reject' && (
          <>
            <Textarea
              label="Reason for rejecting"
              required
              rows={3}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              hint="Shown to the member, e.g. “No matching credit found for this reference.”"
              error={reject.fieldErrors.reason}
            />
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={() => setMode('decide')}>
                Back
              </Button>
              <Button
                variant="danger"
                disabled={reject.isBusy}
                onClick={async () => {
                  if ((await reject.run(payment.id, reason)).ok) onDone()
                }}
              >
                {reject.isBusy ? 'Rejecting…' : 'Reject payment'}
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
