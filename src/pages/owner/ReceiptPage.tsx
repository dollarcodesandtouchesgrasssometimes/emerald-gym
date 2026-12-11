import { ArrowLeft, Printer } from 'lucide-react'
import { Link, useParams } from 'react-router'
import { AsyncView, Button, ButtonLink, Card, EmptyState, Skeleton } from '@/components/ui'
import { ReceiptDocument } from '@/features/payments'
import { useAsync } from '@/hooks/useAsync'
import { getReceipt } from '@/services/payments'
import { useSettings } from '@/store/settings'

/**
 * Printable receipt. "Print" uses the browser's print dialog (which can also save as
 * PDF). Layout chrome is hidden in print through `print:hidden` classes.
 * Marked as a demo receipt: it is not a tax invoice.
 */
export function ReceiptPage() {
  const { paymentId = '' } = useParams()
  const receipt = useAsync(() => getReceipt(paymentId), [paymentId])
  const { profile } = useSettings()
  const number = receipt.status === 'success' ? receipt.data?.payment.receiptNumber : null
  return (
    <>
      <title>{`Receipt${number ? ` ${number}` : ''} · ${profile.displayName}`}</title>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link to="/owner/payments" className="inline-flex items-center gap-1.5 rounded text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" aria-hidden="true" /> Payments
        </Link>
        <Button onClick={() => window.print()} disabled={receipt.status !== 'success' || !receipt.data?.payment.receiptNumber}>
          <Printer aria-hidden="true" /> Print or save PDF
        </Button>
      </div>
      <AsyncView state={receipt} loading={<Skeleton className="mx-auto h-[36rem] max-w-2xl rounded-xl" />}>
        {(data) =>
          data?.payment.receiptNumber ? (
            <ReceiptDocument data={data} />
          ) : (
            <Card>
              <EmptyState title="No receipt" description="Receipts exist only for confirmed payments." action={<ButtonLink to="/owner/payments">Back to payments</ButtonLink>} />
            </Card>
          )
        }
      </AsyncView>
    </>
  )
}
