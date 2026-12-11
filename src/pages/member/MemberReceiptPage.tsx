import { Printer } from 'lucide-react'
import { useParams } from 'react-router'
import { AsyncView, Button, ButtonLink, Card, EmptyState, Skeleton } from '@/components/ui'
import { useCurrentMemberId } from '@/features/demo-portal'
import { MemberPageHeader } from '@/features/member-app'
import { ReceiptDocument } from '@/features/payments'
import { useAsync } from '@/hooks/useAsync'
import { getMemberReceipt } from '@/services/member-portal'

/** Printable demo receipt for one of the member's own payments. */
export function MemberReceiptPage() {
  const memberId = useCurrentMemberId()
  const { paymentId = '' } = useParams()
  const receipt = useAsync(() => getMemberReceipt(memberId, paymentId), [memberId, paymentId])
  const hasReceipt = receipt.status === 'success' && Boolean(receipt.data?.payment.receiptNumber)
  return (
    <>
      <MemberPageHeader
        title="Receipt"
        back={{ to: '/member/payments', label: 'Payments' }}
        actions={
          <Button onClick={() => window.print()} disabled={!hasReceipt}>
            <Printer aria-hidden="true" /> Print or save PDF
          </Button>
        }
      />
      <AsyncView state={receipt} loading={<Skeleton className="mx-auto h-[36rem] max-w-2xl rounded-xl" />}>
        {(data) =>
          data?.payment.receiptNumber ? (
            <ReceiptDocument data={data} />
          ) : (
            <Card>
              <EmptyState title="Receipt not available" description="Receipts exist only for your confirmed payments." action={<ButtonLink to="/member/payments">Back to payments</ButtonLink>} />
            </Card>
          )
        }
      </AsyncView>
    </>
  )
}
