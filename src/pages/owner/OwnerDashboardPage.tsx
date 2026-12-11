import {
  Banknote,
  CalendarCheck,
  CircleAlert,
  Clock,
  CreditCard,
  Hourglass,
  Info,
  LogIn,
  PiggyBank,
  TriangleAlert,
  UserPlus,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import {
  AsyncView,
  BarChart,
  Button,
  ButtonLink,
  Card,
  CardContent,
  CardHeader,
  EmptyState,
  LineChart,
  PageHeader,
  Skeleton,
  StatCard,
  StatusBadge,
} from '@/components/ui'
import { CheckInDialog } from '@/features/attendance'
import { MemberFormDrawer } from '@/features/members'
import { PaymentStatusBadge } from '@/features/memberships'
import { RecordPaymentDialog } from '@/features/payments'
import { useAsync } from '@/hooks/useAsync'
import { today } from '@/lib/clock'
import { cn } from '@/lib/cn'
import { formatDate, formatDatePart, formatDateTime, formatMoney, formatNumber, formatPercent } from '@/lib/format'
import { getOwnerDashboard, type ActivityItem, type DashboardAlert, type OwnerDashboard } from '@/services/dashboard'

/**
 * Owner home: today's numbers, what needs attention, trends and quick actions. Every
 * figure is computed from the shared demo data, so actions taken anywhere (a payment
 * approved, a member checked in) show up here immediately.
 */
export function OwnerDashboardPage() {
  const dashboard = useAsync(getOwnerDashboard)
  const [dialog, setDialog] = useState<'member' | 'payment' | 'check-in' | null>(null)
  const close = () => setDialog(null)

  return (
    <>
      <PageHeader
        title="Dashboard"
        description={formatDate(today(), 'long')}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setDialog('check-in')}>
              <LogIn aria-hidden="true" /> Check in
            </Button>
            <Button variant="secondary" onClick={() => setDialog('payment')}>
              <CreditCard aria-hidden="true" /> Record payment
            </Button>
            <Button onClick={() => setDialog('member')}>
              <UserPlus aria-hidden="true" /> Add member
            </Button>
          </div>
        }
      />
      <AsyncView state={dashboard} loading={<DashboardSkeleton />}>
        {(data) => <DashboardContent data={data} />}
      </AsyncView>

      <MemberFormDrawer open={dialog === 'member'} onClose={close} />
      <RecordPaymentDialog open={dialog === 'payment'} onClose={close} />
      <CheckInDialog open={dialog === 'check-in'} onClose={close} />
    </>
  )
}

function DashboardContent({ data }: { data: OwnerDashboard }) {
  const currency = data.revenueThisMonth.currency
  const compact = (amountMinor: number) => formatMoney({ amountMinor, currency }, { compact: true })
  const lastMonth = data.revenueLastMonthToDate.amountMinor
  const change = lastMonth ? (data.revenueThisMonth.amountMinor - lastMonth) / lastMonth : null

  return (
    <div className="space-y-6">
      {data.alerts.length > 0 && (
        <section aria-labelledby="alerts-heading" className="space-y-2">
          <h2 id="alerts-heading" className="sr-only">
            Needs attention
          </h2>
          <ul className="grid gap-2 lg:grid-cols-2">
            {data.alerts.map((alert) => (
              <AlertRow key={alert.id} alert={alert} />
            ))}
          </ul>
        </section>
      )}

      <section aria-label="Key numbers" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Total members" icon={Users} value={formatNumber(data.totalMembers)} hint="Not archived" />
        <StatCard label="Active memberships" icon={CalendarCheck} value={formatNumber(data.activeMemberships)} hint={`${formatPercent(data.totalMembers ? data.activeMemberships / data.totalMembers : 0)} of members`} />
        <StatCard
          label="Revenue this month"
          icon={Banknote}
          value={formatMoney(data.revenueThisMonth)}
          hint={change === null ? 'Confirmed payments' : `${change >= 0 ? '+' : ''}${formatPercent(change)} vs same days last month`}
        />
        <StatCard
          label="Estimated profit"
          icon={PiggyBank}
          value={formatMoney(data.estimatedProfit)}
          hint={`After ${formatMoney(data.expensesThisMonth)} expenses this month`}
          className={data.estimatedProfit.amountMinor < 0 ? 'border-danger/40' : undefined}
        />
        <StatCard label="Pending payments" icon={Clock} value={formatMoney(data.outstanding.total)} hint={`${data.outstanding.count} unpaid · ${data.pendingReview.count} to review`} />
        <StatCard label="Today's attendance" icon={LogIn} value={formatNumber(data.checkInsToday)} hint={`${data.insideNow} in the gym now`} />
        <StatCard label="Expiring soon" icon={Hourglass} value={formatNumber(data.expiring.length)} hint="Within 7 days" />
        <StatCard label="Overdue balances" icon={CircleAlert} value={formatNumber(data.outstanding.overdueCount)} hint="Term started, not fully paid" />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Revenue and expenses" description="Last 6 months, this month to date" />
          <CardContent>
            <BarChart
              summary="Monthly revenue and expenses for the last 6 months"
              data={data.revenueTrend.map((month) => ({ label: formatDatePart(`${month.month}-01`, 'month'), values: { revenue: month.revenue, expenses: month.expenses } }))}
              series={[
                { key: 'revenue', label: 'Revenue', colorClass: 'bg-chart-1' },
                { key: 'expenses', label: 'Expenses', colorClass: 'bg-chart-4' },
              ]}
              formatValue={compact}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader title="Membership growth" description="Active members at each month end" />
          <CardContent>
            <LineChart
              summary="Active members at the end of each of the last 6 months"
              points={data.membershipGrowth.map((month) => ({ label: formatDatePart(`${month.month}-01`, 'month'), value: month.active }))}
              formatValue={(value) => formatNumber(value)}
            />
            <ul className="mt-4 grid grid-cols-3 gap-2 text-center text-xs text-muted-foreground sm:grid-cols-6">
              {data.membershipGrowth.map((month) => (
                <li key={month.month}>
                  <span className="block font-semibold text-foreground tabular-nums">+{month.joined}</span>
                  joined {formatDatePart(`${month.month}-01`, 'month')}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
        <Card>
          <CardHeader title="Attendance" description="Check-ins, last 14 days" />
          <CardContent>
            <BarChart
              dense
              summary="Daily check-ins over the last 14 days"
              data={data.attendanceTrend.map((day) => ({ label: formatDate(day.date, 'short'), values: { visits: day.visits } }))}
              series={[{ key: 'visits', label: 'Check-ins', colorClass: 'bg-chart-2' }]}
              formatValue={(value) => formatNumber(value)}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader title="Busy hours" description="Average check-ins by hour, last 4 weeks" />
          <CardContent>
            <BarChart
              dense
              summary="Average check-ins per hour of day over the last four weeks"
              data={data.busyHours.map((slot) => ({ label: `${slot.hour}:00`, values: { average: slot.average } }))}
              series={[{ key: 'average', label: 'Average check-ins', colorClass: 'bg-chart-3' }]}
              formatValue={(value) => formatNumber(value, { maximumFractionDigits: 1 })}
            />
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Expiring memberships"
            description="Ending within 7 days"
            action={
              <ButtonLink to="/owner/members?status=expiring" variant="ghost" size="sm">
                View all
              </ButtonLink>
            }
          />
          <CardContent className="pt-3">
            {data.expiring.length === 0 ? (
              <EmptyState title="All caught up" description="No memberships end in the next 7 days." className="py-6" />
            ) : (
              <ul className="divide-y">
                {data.expiring.slice(0, 6).map((member) => (
                  <li key={member.memberId} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <Link to={`/owner/members/${member.memberId}`} className="truncate font-medium hover:underline">
                        {member.name}
                      </Link>
                      <p className="text-sm text-muted-foreground">
                        {member.planName} · ends {formatDate(member.endDate)}
                      </p>
                    </div>
                    {member.hasRenewal ? (
                      <StatusBadge tone="success">Renewal booked</StatusBadge>
                    ) : (
                      <StatusBadge tone="warning">{member.daysLeft === 1 ? 'Last day' : `${member.daysLeft} days left`}</StatusBadge>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader title="Recent activity" />
          <CardContent className="pt-3">
            <ul className="divide-y">
              {data.recentActivity.map((item, index) => (
                <ActivityRow key={`${item.kind}-${item.memberId}-${item.at}-${index}`} item={item} />
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

const alertStyle: Record<DashboardAlert['tone'], { icon: LucideIcon; classes: string }> = {
  danger: { icon: CircleAlert, classes: 'border-danger/30 bg-danger/6 [&_svg]:text-danger' },
  warning: { icon: TriangleAlert, classes: 'border-warning/40 bg-warning/8 [&_svg]:text-warning' },
  info: { icon: Info, classes: 'border-info/30 bg-info/6 [&_svg]:text-info' },
}

function AlertRow({ alert }: { alert: DashboardAlert }) {
  const { icon: Icon, classes } = alertStyle[alert.tone]
  return (
    <li className={cn('flex items-start gap-3 rounded-lg border p-3', classes)}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{alert.title}</p>
        <p className="text-sm text-muted-foreground">{alert.detail}</p>
      </div>
      <ButtonLink to={alert.href} variant="secondary" size="sm">
        {alert.actionLabel}
      </ButtonLink>
    </li>
  )
}

function ActivityRow({ item }: { item: ActivityItem }) {
  const description =
    item.kind === 'payment' ? (
      <span className="flex flex-wrap items-center gap-2">
        {formatMoney(item.amount)} <PaymentStatusBadge status={item.status} />
      </span>
    ) : item.kind === 'check_in' ? (
      'Checked in'
    ) : (
      `${item.isRenewal ? 'Renewed' : 'Joined'} · ${item.planName}`
    )
  return (
    <li className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
      <div className="min-w-0 text-sm">
        <Link to={`/owner/members/${item.memberId}`} className="font-medium hover:underline">
          {item.name}
        </Link>
        <div className="text-muted-foreground">{description}</div>
      </div>
      <time dateTime={item.at} className="shrink-0 text-xs text-muted-foreground">
        {formatDateTime(item.at)}
      </time>
    </li>
  )
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {Array.from({ length: 8 }, (_, index) => (
          <Skeleton key={index} className="h-28 rounded-xl" />
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Skeleton className="h-72 rounded-xl" />
        <Skeleton className="h-72 rounded-xl" />
      </div>
    </div>
  )
}
