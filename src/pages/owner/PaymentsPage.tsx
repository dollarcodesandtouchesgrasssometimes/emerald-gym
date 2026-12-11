import { CreditCard, Eye, FlaskConical, Receipt, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import {
  AsyncView,
  Button,
  ButtonLink,
  Card,
  DataTable,
  EmptyState,
  Input,
  Notice,
  PageHeader,
  paginate,
  Pagination,
  Select,
  Skeleton,
  StatCard,
  StatusBadge,
  Tabs,
  type Column,
} from '@/components/ui'
import { paymentMethodLabels } from '@/config/business'
import { PaymentStatusBadge, SimulationBadge } from '@/features/memberships'
import { GatewaySimulationDialog, RecordPaymentDialog, ReviewPaymentDialog } from '@/features/payments'
import { useAsync } from '@/hooks/useAsync'
import { formatDate, formatDateTime, formatMoney, formatNumber } from '@/lib/format'
import { WhatsAppButton } from '@/features/messaging'
import { getPaymentCounts, listOutstanding, listPayments, type OutstandingRow, type PaymentRow } from '@/services/payments'
import type { PaymentChannel, PaymentStatus } from '@/types/gym'

const PAGE_SIZE = 20
type View = 'transactions' | 'outstanding'
type StatusFilter = PaymentStatus | 'all'

const channelOptions = [
  { value: 'all', label: 'All channels' },
  { value: 'cash', label: 'Cash' },
  { value: 'manual_transfer', label: 'UPI / bank transfer' },
  { value: 'gateway', label: 'Gateway (simulated)' },
]

/** Transactions, the proof review queue and outstanding balances. */
export function PaymentsPage() {
  const [params, setParams] = useSearchParams()
  const view = (params.get('view') as View) ?? 'transactions'
  const [dialog, setDialog] = useState<'record' | 'gateway' | null>(null)
  const [recordFor, setRecordFor] = useState<{ memberId: string; membershipId: string } | null>(null)
  const counts = useAsync(getPaymentCounts)

  const setView = (next: View) => setParams(next === 'transactions' ? {} : { view: next }, { replace: true })

  return (
    <>
      <PageHeader
        title="Payments"
        description="Every transaction, what needs review and who still owes money."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setDialog('gateway')}>
              <FlaskConical aria-hidden="true" /> Simulate online payment
            </Button>
            <Button onClick={() => setDialog('record')}>
              <CreditCard aria-hidden="true" /> Record payment
            </Button>
          </div>
        }
      />

      <Tabs
        id="payments-view"
        label="Payments view"
        value={view}
        onChange={setView}
        items={[
          { value: 'transactions', label: 'Transactions', count: counts.status === 'success' ? counts.data.all : undefined },
          { value: 'outstanding', label: 'Outstanding balances' },
        ]}
        className="mb-4"
      />
      <div role="tabpanel" id="payments-view-panel" aria-labelledby={`payments-view-${view}`}>
        {view === 'transactions' ? <Transactions /> : <Outstanding onCollect={(row) => setRecordFor({ memberId: row.member.id, membershipId: row.membership.id })} />}
      </div>

      <RecordPaymentDialog open={dialog === 'record' || recordFor !== null} onClose={() => { setDialog(null); setRecordFor(null) }} memberId={recordFor?.memberId} membershipId={recordFor?.membershipId} />
      <GatewaySimulationDialog open={dialog === 'gateway'} onClose={() => setDialog(null)} />
    </>
  )
}

function Transactions() {
  const [params, setParams] = useSearchParams()
  const status = (params.get('status') as StatusFilter) ?? 'all'
  const channel = (params.get('channel') as PaymentChannel | 'all') ?? 'all'
  const search = params.get('q') ?? ''
  const from = params.get('from') ?? ''
  const to = params.get('to') ?? ''
  const page = Number(params.get('page') ?? '1') || 1
  const [reviewing, setReviewing] = useState<PaymentRow | null>(null)
  const counts = useAsync(getPaymentCounts)
  const payments = useAsync(() => listPayments({ status, channel, search, from: from || undefined, to: to || undefined }), [status, channel, search, from, to])

  const setParam = (key: string, value: string) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        if (!value || value === 'all') next.delete(key)
        else next.set(key, value)
        if (key !== 'page') next.delete('page')
        return next
      },
      { replace: true },
    )

  const columns = useMemo<Column<PaymentRow>[]>(
    () => [
      {
        key: 'member',
        header: 'Member',
        cell: (payment) => (
          <div>
            <Link to={`/owner/members/${payment.memberId}`} className="font-medium hover:underline">
              {payment.memberName}
            </Link>
            <p className="text-xs text-muted-foreground">{payment.planName}</p>
          </div>
        ),
      },
      { key: 'date', header: 'Date', hideBelow: 'md', cell: (payment) => formatDateTime(payment.paidAt ?? payment.createdAt) },
      {
        key: 'method',
        header: 'Method',
        hideBelow: 'lg',
        cell: (payment) => (
          <span className="flex items-center gap-2">
            {paymentMethodLabels[payment.method]}
            {payment.isSimulation && <SimulationBadge />}
          </span>
        ),
      },
      { key: 'reference', header: 'Reference', hideBelow: 'xl', cell: (payment) => <span className="font-mono text-xs text-muted-foreground">{payment.receiptNumber ?? (payment.transactionReference || '—')}</span> },
      { key: 'status', header: 'Status', cell: (payment) => <PaymentStatusBadge status={payment.status} /> },
      { key: 'amount', header: 'Amount', align: 'right', cell: (payment) => formatMoney(payment.amount) },
      { key: 'actions', header: <span className="sr-only">Actions</span>, align: 'right', cell: (payment) => <RowActions payment={payment} onReview={() => setReviewing(payment)} /> },
    ],
    [],
  )

  const statusTabs: { value: StatusFilter; label: string }[] = [
    { value: 'all', label: 'All' },
    { value: 'under_review', label: 'Needs review' },
    { value: 'paid', label: 'Paid' },
    { value: 'rejected', label: 'Rejected' },
    { value: 'failed', label: 'Failed' },
  ]

  return (
    <Card>
      <div className="space-y-3 border-b p-4">
        <Tabs
          id="payment-status"
          label="Payment status"
          value={status}
          onChange={(value) => setParam('status', value)}
          items={statusTabs.map((tab) => ({ ...tab, count: counts.status === 'success' ? counts.data[tab.value] : undefined }))}
        />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_12rem_10rem_10rem]">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input label="Search payments" hideLabel type="search" placeholder="Member, code, receipt or reference" value={search} onChange={(event) => setParam('q', event.target.value)} className="pl-9" />
          </div>
          <Select label="Channel" hideLabel value={channel} onChange={(event) => setParam('channel', event.target.value)} options={channelOptions} />
          <Input label="From date" hideLabel type="date" value={from} onChange={(event) => setParam('from', event.target.value)} title="From date" />
          <Input label="To date" hideLabel type="date" value={to} onChange={(event) => setParam('to', event.target.value)} title="To date" />
        </div>
      </div>
      <div role="tabpanel" id="payment-status-panel" aria-labelledby={`payment-status-${status}`}>
        {status === 'under_review' && (
          <Notice tone="warning" className="m-4" title="Check the money arrived before approving">
            Members upload screenshots, which can be edited or reused. Approve only after you see the credit in your bank or UPI app.
          </Notice>
        )}
        <AsyncView state={payments} loading={<div className="space-y-2 p-4">{Array.from({ length: 6 }, (_, index) => <Skeleton key={index} className="h-12" />)}</div>}>
          {(rows) => {
            const currentPage = Math.min(page, Math.max(1, Math.ceil(rows.length / PAGE_SIZE)))
            return (
              <>
                <DataTable
                  caption="Payments"
                  columns={columns}
                  rows={paginate(rows, currentPage, PAGE_SIZE)}
                  getRowKey={(payment) => payment.id}
                  empty={<EmptyState icon={Receipt} title={status === 'under_review' ? 'Nothing to review' : 'No payments match'} description={status === 'under_review' ? 'New payment proofs will appear here.' : 'Try different filters.'} />}
                  mobileCard={(payment) => (
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 text-sm">
                        <p className="font-medium">{payment.memberName}</p>
                        <p className="text-muted-foreground">
                          {formatMoney(payment.amount)} · {paymentMethodLabels[payment.method]}
                        </p>
                        <p className="text-muted-foreground">{formatDateTime(payment.paidAt ?? payment.createdAt)}</p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          <PaymentStatusBadge status={payment.status} />
                          {payment.isSimulation && <SimulationBadge />}
                        </div>
                      </div>
                      <RowActions payment={payment} onReview={() => setReviewing(payment)} />
                    </div>
                  )}
                />
                {rows.length > 0 && (
                  <div className="border-t p-3">
                    <Pagination page={currentPage} pageSize={PAGE_SIZE} total={rows.length} onPageChange={(next) => setParam('page', String(next))} noun="payments" />
                  </div>
                )}
              </>
            )
          }}
        </AsyncView>
      </div>
      <ReviewPaymentDialog payment={reviewing} onClose={() => setReviewing(null)} />
    </Card>
  )
}

function RowActions({ payment, onReview }: { payment: PaymentRow; onReview: () => void }) {
  if (payment.status === 'under_review') {
    return (
      <Button size="sm" onClick={onReview} aria-label={`Review payment from ${payment.memberName}`}>
        Review
      </Button>
    )
  }
  return (
    <div className="flex justify-end gap-1">
      {payment.proof && (
        <Button variant="ghost" size="sm" onClick={onReview} aria-label={`View proof from ${payment.memberName}`}>
          <Eye aria-hidden="true" />
          <span className="hidden xl:inline">Proof</span>
        </Button>
      )}
      {payment.receiptNumber && (
        <ButtonLink to={`/owner/payments/${payment.id}/receipt`} variant="ghost" size="sm" aria-label={`Receipt ${payment.receiptNumber}`}>
          <Receipt aria-hidden="true" />
          <span className="hidden xl:inline">Receipt</span>
        </ButtonLink>
      )}
    </div>
  )
}

function DuesWhatsApp({ row, compact }: { row: OutstandingRow; compact?: boolean }) {
  return (
    <WhatsAppButton
      phone={row.member.phone}
      template="dues"
      values={{ name: row.member.name.split(' ')[0] ?? row.member.name, plan: row.plan?.name ?? 'gym', endDate: formatDate(row.membership.endDate), amount: formatMoney(row.balance.due) }}
      label={`Send ${row.member.name} a WhatsApp reminder`}
      compact={compact}
    />
  )
}

function Outstanding({ onCollect }: { onCollect: (row: OutstandingRow) => void }) {
  const rows = useAsync(listOutstanding)
  return (
    <AsyncView state={rows} loading={<Skeleton className="h-96 rounded-xl" />}>
      {(data) => {
        const overdue = data.filter((row) => row.balance.isOverdue)
        const currency = data[0]?.balance.due.currency
        const total = (items: OutstandingRow[]) => (currency ? formatMoney({ amountMinor: items.reduce((sum, row) => sum + row.balance.due.amountMinor, 0), currency }) : '—')
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              <StatCard label="Outstanding" value={total(data)} hint={`${formatNumber(data.length)} memberships`} />
              <StatCard label="Overdue" value={total(overdue)} hint={`${formatNumber(overdue.length)} already started`} />
              <StatCard label="Upcoming" value={total(data.filter((row) => !row.balance.isOverdue))} hint="Renewals not yet started" />
              <StatCard label="Awaiting review" value={currency ? formatMoney({ amountMinor: data.reduce((sum, row) => sum + row.balance.underReview.amountMinor, 0), currency }) : '—'} hint="Still owed until approved" />
            </div>
            <Card>
              <DataTable
                caption="Outstanding balances"
                rows={data}
                getRowKey={(row) => row.membership.id}
                empty={<EmptyState title="Everyone is paid up" description="No outstanding balances." />}
                mobileCard={(row) => (
                  <div className="flex items-start justify-between gap-3 text-sm">
                    <div>
                      <Link to={`/owner/members/${row.member.id}`} className="font-medium hover:underline">{row.member.name}</Link>
                      <p className="text-muted-foreground">{row.plan?.name} · from {formatDate(row.membership.startDate)}</p>
                      <p className="font-medium text-danger">{formatMoney(row.balance.due)} due</p>
                    </div>
                    <div className="flex gap-2">
                      <DuesWhatsApp row={row} />
                      <Button size="sm" variant="secondary" onClick={() => onCollect(row)}>Collect</Button>
                    </div>
                  </div>
                )}
                columns={[
                  { key: 'member', header: 'Member', cell: (row) => <div><Link to={`/owner/members/${row.member.id}`} className="font-medium hover:underline">{row.member.name}</Link><p className="text-xs text-muted-foreground">{row.member.phone}</p></div> },
                  { key: 'plan', header: 'Plan', hideBelow: 'md', cell: (row) => row.plan?.name ?? '—' },
                  { key: 'start', header: 'Starts', cell: (row) => formatDate(row.membership.startDate) },
                  { key: 'state', header: 'State', cell: (row) => (row.balance.isOverdue ? <StatusBadge tone="danger">Overdue</StatusBadge> : <StatusBadge tone="info">Upcoming</StatusBadge>) },
                  { key: 'review', header: 'In review', align: 'right', hideBelow: 'lg', cell: (row) => (row.balance.underReview.amountMinor ? formatMoney(row.balance.underReview) : '—') },
                  { key: 'due', header: 'Due', align: 'right', cell: (row) => <span className="font-medium text-danger">{formatMoney(row.balance.due)}</span> },
                  { key: 'action', header: <span className="sr-only">Actions</span>, align: 'right', cell: (row) => (
                      <div className="flex justify-end gap-2">
                        <DuesWhatsApp row={row} compact />
                        <Button size="sm" variant="secondary" onClick={() => onCollect(row)} aria-label={`Collect payment from ${row.member.name}`}>Collect</Button>
                      </div>
                    ) },
                ]}
              />
            </Card>
          </div>
        )
      }}
    </AsyncView>
  )
}
