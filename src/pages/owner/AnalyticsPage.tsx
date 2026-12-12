import { Download, TrendingDown, TrendingUp } from 'lucide-react'
import { useState } from 'react'
import { DateRangeFilter } from '@/components/DateRangeFilter'
import { dateRangePresets, type DateRange } from '@/lib/date-ranges'
import { AsyncView, BarChart, Button, Card, CardContent, CardHeader, DataTable, LineChart, Notice, PageHeader, ProgressBar, Skeleton, StatCard, toast } from '@/components/ui'
import { paymentMethodLabels } from '@/config/business'
import { useAsync } from '@/hooks/useAsync'
import { downloadText, toCsv } from '@/lib/csv'
import { formatDate, formatDatePart, formatMoney, formatNumber, formatPercent, minorUnitFactor } from '@/lib/format'
import { getAnalytics, type AnalyticsReport, type MonthPoint } from '@/services/analytics'
import type { Money } from '@/types/common'

/** Revenue (confirmed payments), growth, renewals, retention and attendance. Expenses and profit are not part of FORMA. */
export function AnalyticsPage() {
  const [range, setRange] = useState<DateRange>(() => dateRangePresets()[3].range)
  const invalid = range.from > range.to
  const report = useAsync(() => getAnalytics(range.from, invalid ? range.from : range.to), [range.from, range.to])

  return (
    <>
      <PageHeader
        title="Analytics"
        description="Calculated from your payments, memberships and check-ins."
        actions={
          report.status === 'success' && (
            <Button variant="secondary" onClick={() => exportReport(report.data)}>
              <Download aria-hidden="true" /> Export CSV
            </Button>
          )
        }
      />
      <Card className="mb-6">
        <CardContent>
          <DateRangeFilter value={range} onChange={setRange} />
        </CardContent>
      </Card>
      <AsyncView state={report} loading={<Skeleton className="h-[40rem] rounded-xl" />}>
        {(data) => <Report data={data} />}
      </AsyncView>
    </>
  )
}

function exportReport(data: AnalyticsReport) {
  const major = (amountMinor: number) => amountMinor / minorUnitFactor(data.currency)
  const csv = toCsv(
    ['month', `revenue_${data.currency}`, 'new_members', 'renewals', 'active_at_month_end', 'check_ins'],
    data.months.map((month) => [month.month, major(month.revenue), month.newMembers, month.renewals, month.activeAtEnd, month.visits]),
  )
  downloadText(`analytics-${data.from}-to-${data.to}.csv`, csv)
  toast.success('Report exported to CSV.')
}

function Delta({ current, previous, invert = false }: { current: number; previous: number; invert?: boolean }) {
  if (!previous) return <>No earlier data</>
  const change = (current - previous) / Math.abs(previous)
  const isGood = invert ? change <= 0 : change >= 0
  const Icon = change >= 0 ? TrendingUp : TrendingDown
  return (
    <span className={isGood ? 'text-success' : 'text-danger'}>
      <Icon className="mr-1 inline size-3.5" aria-hidden="true" />
      {change >= 0 ? '+' : ''}
      {formatPercent(change)} vs previous period
    </span>
  )
}

function Report({ data }: { data: AnalyticsReport }) {
  const money = (amountMinor: number): Money => ({ amountMinor, currency: data.currency })
  const compact = (amountMinor: number) => formatMoney(money(amountMinor), { compact: true })
  const monthLabel = (month: MonthPoint) => formatDatePart(`${month.month}-01`, 'month')
  const totalByPlan = data.revenueByPlan.reduce((sum, item) => sum + item.amount, 0)

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">
        {formatDate(data.from, 'long')} – {formatDate(data.to, 'long')}
      </p>
      <section aria-label="Summary" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Revenue" value={formatMoney(data.revenue)} hint={<Delta current={data.revenue.amountMinor} previous={data.previous.revenue.amountMinor} />} />
        <StatCard label="Outstanding dues" value={formatMoney(data.outstanding, { compact: true })} hint="Unpaid balances today" />
        <StatCard label="New members" value={formatNumber(data.newMembers)} hint={<Delta current={data.newMembers} previous={data.previous.newMembers} />} />
        <StatCard label="Renewal rate" value={data.renewalRate === null ? '—' : formatPercent(data.renewalRate)} hint={`${data.renewedTerms} of ${data.endedTerms} ended terms renewed`} />
        <StatCard label="Retention" value={data.retention.rate === null ? '—' : formatPercent(data.retention.rate)} hint={`${data.retention.retained} of ${data.retention.startActive} active at start still active`} />
        <StatCard label="Check-ins" value={formatNumber(data.visits)} hint={`${formatNumber(data.averageVisitsPerDay, { maximumFractionDigits: 1 })} per day`} className="col-span-2 lg:col-span-1" />
      </section>

      <Notice>
        Revenue counts confirmed payments on the day they were confirmed. It is money received, not profit.
      </Notice>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Revenue by month" />
          <CardContent>
            <BarChart
              dense={data.months.length > 8}
              summary="Revenue by month"
              data={data.months.map((month) => ({ label: monthLabel(month), values: { revenue: month.revenue } }))}
              series={[{ key: 'revenue', label: 'Revenue', colorClass: 'bg-chart-1' }]}
              formatValue={compact}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader title="Active members" description="At each month end" />
          <CardContent>
            <LineChart summary="Active members at each month end" points={data.months.map((month) => ({ label: monthLabel(month), value: month.activeAtEnd }))} formatValue={(value) => formatNumber(value)} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader title="Joins and renewals" />
          <CardContent>
            <BarChart
              dense={data.months.length > 8}
              summary="New members and renewals by month"
              data={data.months.map((month) => ({ label: monthLabel(month), values: { newMembers: month.newMembers, renewals: month.renewals } }))}
              series={[{ key: 'newMembers', label: 'New members', colorClass: 'bg-chart-2' }, { key: 'renewals', label: 'Renewals', colorClass: 'bg-chart-1' }]}
              formatValue={(value) => formatNumber(value)}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader title="Attendance" description={data.attendanceSince && data.attendanceSince > data.from ? `Check-ins per month · records start ${formatDate(data.attendanceSince)}` : 'Check-ins per month'} />
          <CardContent>
            <BarChart
              dense={data.months.length > 8}
              summary="Check-ins by month"
              data={data.months.map((month) => ({ label: monthLabel(month), values: { visits: month.visits } }))}
              series={[{ key: 'visits', label: 'Check-ins', colorClass: 'bg-chart-3' }]}
              formatValue={(value) => formatNumber(value)}
            />
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Breakdown title="Revenue by plan" total={totalByPlan} items={data.revenueByPlan.map((item) => ({ label: item.label, amount: item.amount }))} format={(value) => formatMoney(money(value))} />
        <Breakdown title="Revenue by method" total={totalByPlan} items={data.revenueByMethod.map((item) => ({ label: paymentMethodLabels[item.method], amount: item.amount }))} format={(value) => formatMoney(money(value))} />
      </div>

      <Card>
        <CardHeader title="Monthly summary" />
        <div className="mt-3">
          <DataTable
            caption="Monthly summary"
            rows={data.months}
            getRowKey={(month) => month.month}
            columns={[
              { key: 'month', header: 'Month', cell: (month) => <span className="font-medium">{formatDatePart(`${month.month}-01`, 'month')} {month.month.slice(0, 4)}</span> },
              { key: 'revenue', header: 'Revenue', align: 'right', cell: (month) => formatMoney(money(month.revenue)) },
              { key: 'new', header: 'New', align: 'right', hideBelow: 'md', cell: (month) => formatNumber(month.newMembers) },
              { key: 'renewals', header: 'Renewals', align: 'right', hideBelow: 'md', cell: (month) => formatNumber(month.renewals) },
              { key: 'active', header: 'Active', align: 'right', hideBelow: 'lg', cell: (month) => formatNumber(month.activeAtEnd) },
              { key: 'visits', header: 'Check-ins', align: 'right', hideBelow: 'lg', cell: (month) => formatNumber(month.visits) },
            ]}
          />
        </div>
      </Card>
    </div>
  )
}

function Breakdown({ title, items, total, format }: { title: string; items: { label: string; amount: number }[]; total: number; format: (value: number) => string }) {
  return (
    <Card>
      <CardHeader title={title} />
      <CardContent>
        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing in this period.</p>
        ) : (
          <ul className="space-y-3">
            {items.map((item) => (
              <li key={item.label} className="space-y-1">
                <div className="flex justify-between gap-3 text-sm">
                  <span>{item.label}</span>
                  <span className="font-medium tabular-nums">{format(item.amount)}</span>
                </div>
                <ProgressBar value={item.amount} max={total || 1} label={`${item.label} share`} />
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
