import { ChevronRight, CreditCard, FileText, Receipt } from 'lucide-react'
import { Link } from 'react-router'
import { AsyncView, ButtonLink, Card, CardContent, CardHeader, EmptyState, Skeleton } from '@/components/ui'
import { paymentMethodLabels } from '@/config/business'
import { useCurrentMemberId } from '@/features/demo-portal'
import { MemberPageHeader } from '@/features/member-app'
import { PaymentStatusBadge, SimulationBadge } from '@/features/memberships'
import { useAsync } from '@/hooks/useAsync'
import { localDateOf } from '@/lib/clock'
import { formatDate, formatDateTime, formatMoney } from '@/lib/format'
import { listMemberDues, listMemberPayments, type MemberDue, type MemberPaymentRow } from '@/services/member-portal'
import type { Id } from '@/types/common'

async function loadPayments(memberId: Id) {
  const [dues, payments] = await Promise.all([listMemberDues(memberId), listMemberPayments(memberId)])
  return { dues, payments }
}

/** What the member owes and every payment they made, with receipts. */
export function MemberPaymentsPage() {
  const memberId = useCurrentMemberId()
  const data = useAsync(() => loadPayments(memberId), [memberId])
  return (
    <>
      <MemberPageHeader title="Payments" back={{ to: '/member', label: 'Home' }} />
      <AsyncView state={data} loading={<Skeleton className="h-96 rounded-2xl" />}>
        {({ dues, payments }) => (
          <div className="space-y-7">
            <section aria-labelledby="due-heading" className="space-y-3">
              <h2 id="due-heading" className="text-lg font-bold tracking-tight">
                To pay
              </h2>
              {dues.length === 0 ? (
                <div className="flex items-center gap-3 rounded-2xl border bg-card p-5">
                  <span className="grid size-10 place-items-center rounded-full bg-success/15 text-success">
                    <Receipt className="size-5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="font-semibold">You’re all paid up</p>
                    <p className="text-sm text-muted-foreground">Renew any time from your membership page.</p>
                  </div>
                </div>
              ) : (
                <ul className="grid gap-3 @2xl:grid-cols-2">
                  {dues.map((due) => (
                    <li key={due.membership.id}>
                      <DueCard due={due} />
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <Card>
              <CardHeader title="Payment history" description="Receipts are available once the gym confirms a payment." />
              <CardContent className="pt-2">
                {payments.length === 0 ? (
                  <EmptyState icon={FileText} title="No payments yet" className="py-8" />
                ) : (
                  <ul className="divide-y">
                    {payments.map((row) => (
                      <li key={row.payment.id}>
                        <PaymentRow row={row} />
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </AsyncView>
    </>
  )
}

function DueCard({ due }: { due: MemberDue }) {
  const isUpcoming = due.status === 'upcoming'
  return (
    <div className="flex h-full flex-col justify-between gap-4 rounded-2xl border bg-card p-5">
      <div>
        <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{isUpcoming ? 'Renewal' : due.balance.isOverdue ? 'Overdue' : 'Due'}</p>
        <p className="text-3xl font-display font-bold tracking-tight tabular-nums">{formatMoney(due.balance.due)}</p>
        <p className="text-sm text-muted-foreground">
          {due.plan?.name ?? 'Membership'} · {formatDate(due.membership.startDate)} – {formatDate(due.membership.endDate)}
        </p>
      </div>
      {due.hasPendingReview ? (
        <p className="rounded-xl bg-warning/10 p-3 text-sm">Your transfer of {formatMoney(due.balance.underReview)} is being verified by the gym.</p>
      ) : (
        <ButtonLink to={`/member/payments/pay/${due.membership.id}`} size="lg">
          <CreditCard aria-hidden="true" /> Pay {formatMoney(due.balance.due)}
        </ButtonLink>
      )}
    </div>
  )
}

function PaymentRow({ row }: { row: MemberPaymentRow }) {
  const { payment } = row
  const content = (
    <>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold tabular-nums">{formatMoney(payment.amount)}</span>
          <PaymentStatusBadge status={payment.status} labels={{ under_review: 'Being verified', rejected: 'Not approved' }} />
          {payment.isSimulation && <SimulationBadge label="Demo" />}
        </div>
        <p className="text-sm text-muted-foreground">
          {row.planName} · {paymentMethodLabels[payment.method]} · {formatDate(localDateOf(payment.paidAt ?? payment.createdAt))}
        </p>
        {payment.status === 'rejected' && payment.review?.reason && <p className="mt-1 text-sm text-danger">Not approved: {payment.review.reason}</p>}
        {payment.status === 'under_review' && <p className="mt-1 text-sm text-muted-foreground">Submitted {formatDateTime(payment.createdAt)} · waiting for the gym to confirm the money arrived</p>}
      </div>
      {payment.receiptNumber && (
        <span className="flex shrink-0 items-center gap-1 text-sm font-semibold text-primary">
          Receipt <ChevronRight className="size-4" aria-hidden="true" />
        </span>
      )}
    </>
  )
  return payment.receiptNumber ? (
    <Link to={`/member/payments/${payment.id}/receipt`} className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-3 hover:bg-muted/60" aria-label={`Receipt ${payment.receiptNumber}, ${formatMoney(payment.amount)}`}>
      {content}
    </Link>
  ) : (
    <div className="flex items-center gap-3 py-3">{content}</div>
  )
}
