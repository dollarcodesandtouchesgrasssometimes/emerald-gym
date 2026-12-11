import { formatDateTime, formatMoney } from '@/lib/format'
import type { Payment } from '@/types/gym'

/**
 * Stand-in for an uploaded payment screenshot. Real uploads need file storage (a later
 * phase), so the demo draws what a UPI confirmation screen typically shows, clearly
 * marked as a mock. It deliberately looks "convincing", to remind the owner that a
 * screenshot proves nothing on its own.
 */
export function MockProof({ payment, payeeName }: { payment: Payment; payeeName: string }) {
  if (!payment.proof) return null
  if (payment.proof.imageDataUrl) {
    return (
      <figure className="mx-auto w-full max-w-60">
        <img src={payment.proof.imageDataUrl} alt={`Payment screenshot uploaded by the member, reference ${payment.proof.claimedReference}`} className="max-h-96 w-full rounded-xl border object-contain" />
        <figcaption className="mt-2 text-center text-xs text-muted-foreground">{payment.proof.fileName} · uploaded by member (kept only in this demo session)</figcaption>
      </figure>
    )
  }
  return (
    <figure className="mx-auto w-full max-w-60">
      <div className="relative overflow-hidden rounded-2xl border-4 border-foreground/80 bg-background p-4 text-center shadow-sm" role="img" aria-label={`Mock payment screenshot showing ${formatMoney(payment.amount)} paid, reference ${payment.proof.claimedReference}`}>
        <span className="absolute top-3 -right-8 rotate-45 bg-warning px-8 py-0.5 text-[0.6rem] font-bold tracking-wider text-foreground uppercase">Mock</span>
        <p className="text-xs text-muted-foreground">Payment successful</p>
        <p className="mt-1 text-2xl font-bold tabular-nums">{formatMoney(payment.amount)}</p>
        <p className="mt-2 text-xs">To {payeeName}</p>
        <div className="mt-3 space-y-1 border-t pt-3 text-left text-[0.7rem] text-muted-foreground">
          <p>Ref: <span className="font-mono text-foreground">{payment.proof.claimedReference}</span></p>
          <p>{formatDateTime(payment.proof.uploadedAt)}</p>
        </div>
      </div>
      <figcaption className="mt-2 text-center text-xs text-muted-foreground">{payment.proof.fileName} · sample image</figcaption>
    </figure>
  )
}
