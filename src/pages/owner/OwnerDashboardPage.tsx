import { ArrowUpRight, CircleAlert, CreditCard, LogIn, TriangleAlert, UserPlus, Info } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { AsyncView, Button, ButtonLink, Card, EmptyState, ProgressRing, Skeleton, TrendChart } from '@/components/ui'
import { CheckInDialog } from '@/features/attendance'
import { MemberFormDrawer } from '@/features/members'
import { PaymentStatusBadge } from '@/features/memberships'
import { RecordPaymentDialog } from '@/features/payments'
import { EXPIRING_WITHIN_DAYS } from '@/domain/membership'
import { useAsync } from '@/hooks/useAsync'
import { currentHour, today } from '@/lib/clock'
import { cn } from '@/lib/cn'
import { formatDate, formatDatePart, formatDateTime, formatMoney, formatNumber, formatPercent } from '@/lib/format'
import { getOwnerDashboard, type ActivityItem, type DashboardAlert, type OwnerDashboard } from '@/services/dashboard'
import { useSettings } from '@/store/settings'
import type { Money } from '@/types/common'

/**
 * Owner home. Every figure is computed from real records (demo data or the gym's database):
 * nothing is estimated or invented. Revenue means confirmed payments received; it is never
 * presented as profit.
 */
export function OwnerDashboardPage() {
  const dashboard = useAsync(getOwnerDashboard)
  const { profile } = useSettings()
  const [dialog, setDialog] = useState<'member' | 'payment' | 'check-in' | null>(null)
  const close = () => setDialog(null)
  const hour = currentHour()
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'

  return (
    <>
      <title>{`Dashboard · ${profile.displayName}`}</title>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="eyebrow">{formatDate(today(), 'long')}</p>
          <h1 className="mt-2 font-display text-[clamp(1.7rem,8.5vw,2rem)] leading-none font-semibold tracking-tight sm:text-[2.5rem]">{greeting}.</h1>
        </div>
        <div className="grid w-full grid-cols-3 gap-2 sm:flex sm:w-auto sm:flex-wrap">
          <Button variant="secondary" className="px-3 sm:px-5" onClick={() => setDialog('check-in')}>
            <LogIn aria-hidden="true" /> Check in
          </Button>
          <Button variant="secondary" className="px-3 sm:px-5" onClick={() => setDialog('payment')}>
            <CreditCard aria-hidden="true" /> <span className="sm:hidden">Payment</span><span className="hidden sm:inline">Record payment</span>
          </Button>
          <Button className="px-3 sm:px-5" onClick={() => setDialog('member')}>
            <UserPlus aria-hidden="true" /> <span className="sm:hidden">Member</span><span className="hidden sm:inline">Add member</span>
          </Button>
        </div>
      </div>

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
  const money = (amountMinor: number): Money => ({ amountMinor, currency })
  const change = data.revenueLastMonthToDate.amountMinor ? (data.revenueThisMonth.amountMinor - data.revenueLastMonthToDate.amountMinor) / data.revenueLastMonthToDate.amountMinor : null
  const yearTotal = data.revenueTrend.reduce((sum, month) => sum + month.revenue, 0)

  return (
    <div className="space-y-5 lg:space-y-6">
      {data.alerts.length > 0 && <Alerts alerts={data.alerts} />}

      <div className="grid gap-5 xl:grid-cols-12 lg:gap-6">
        {/* Connected 2x2 KPI panel: one surface, one highlighted cell. */}
        <section aria-label="Key figures" className="grid grid-cols-2 overflow-hidden rounded-[1.75rem] border border-border/70 bg-card shadow-soft motion-safe:animate-rise xl:col-span-5">
          <Kpi highlight label="Revenue this month" value={formatMoney(data.revenueThisMonth)} hint={change === null ? 'Confirmed payments received' : `${change >= 0 ? '+' : ''}${formatPercent(change)} vs same point last month`} />
          <Kpi label="Active members" value={formatNumber(data.activeMemberships)} hint={`${data.newMembersThisMonth} new this month`} className="border-l" />
          <Kpi label="Today's check-ins" value={formatNumber(data.checkInsToday)} hint={`${data.insideNow} in the gym now`} className="border-t" to="/owner/attendance" />
          <Kpi label="Outstanding" value={formatMoney(data.outstanding.total, { compact: true })} hint={data.outstanding.count ? `${data.outstanding.count} balances · ${data.outstanding.overdueCount} overdue` : 'Nothing owed'} className="border-t border-l" to="/owner/payments?view=outstanding" tone={data.outstanding.overdueCount ? 'warning' : undefined} />
        </section>

        <Card className="p-5 sm:p-6 xl:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-[1.02rem] font-semibold tracking-tight">Revenue trend</h2>
              <p className="mt-0.5 text-sm text-muted-foreground">Confirmed payments by month. Revenue, not profit.</p>
            </div>
            <div className="text-right">
              <p className="eyebrow">Last 12 months</p>
              <p className="stat-number mt-1 text-xl">{formatMoney(money(yearTotal), { compact: true })}</p>
            </div>
          </div>
          <TrendChart
            className="mt-6"
            points={data.revenueTrend.map((month) => ({ label: formatDatePart(`${month.month}-01`, 'month'), value: month.revenue }))}
            formatValue={(value) => formatMoney(money(Math.round(value)), { compact: true })}
            summary={`Revenue for the last 12 months, ending ${formatMoney(data.revenueThisMonth)} so far this month.`}
          />
        </Card>
      </div>

      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-12 lg:gap-6">
        <ListCard title="Renewals due" description={`Memberships ending within ${EXPIRING_WITHIN_DAYS} days`} action={<SeeAll to="/owner/members?status=expiring" />} className="xl:col-span-4">
          {data.expiring.length === 0 ? (
            <EmptyState title="No renewals due" description="Nothing ends soon." className="py-8" />
          ) : (
            <ul className="divide-y divide-border/60">
              {data.expiring.slice(0, 5).map((item) => (
                <li key={item.memberId} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                  <Initials name={item.name} />
                  <div className="min-w-0 flex-1">
                    <Link to={`/owner/members/${item.memberId}`} className="block truncate text-sm font-semibold hover:underline">{item.name}</Link>
                    <p className="truncate text-xs text-muted-foreground">{item.planName} · ends {formatDate(item.endDate, 'short')}</p>
                  </div>
                  <span className={cn('shrink-0 rounded-full px-2.5 py-1 text-[0.7rem] font-semibold tabular-nums', item.hasRenewal ? 'bg-success/12 text-success' : item.daysLeft <= 2 ? 'bg-danger/12 text-danger' : 'bg-warning/15 text-warning')}>
                    {item.hasRenewal ? 'Renewed' : item.daysLeft === 1 ? 'Last day' : `${item.daysLeft} days`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </ListCard>

        <ListCard title="Outstanding payments" description="Largest and overdue balances first" action={<SeeAll to="/owner/payments?view=outstanding" />} className="xl:col-span-4">
          {data.outstandingList.length === 0 ? (
            <EmptyState title="All paid up" description="No member owes anything right now." className="py-8" />
          ) : (
            <ul className="divide-y divide-border/60">
              {data.outstandingList.map((item) => (
                <li key={`${item.memberId}-${item.planName}`} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                  <Initials name={item.name} />
                  <div className="min-w-0 flex-1">
                    <Link to={`/owner/members/${item.memberId}`} className="block truncate text-sm font-semibold hover:underline">{item.name}</Link>
                    <p className="truncate text-xs text-muted-foreground">{item.planName}{item.isOverdue ? ' · overdue' : ''}</p>
                  </div>
                  <span className={cn('stat-number shrink-0 text-sm', item.isOverdue && 'text-danger')}>{formatMoney(item.due)}</span>
                </li>
              ))}
            </ul>
          )}
        </ListCard>

        <Retention data={data} className="md:col-span-2 xl:col-span-4" />
      </div>

      <Card className="overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-5 pt-5 sm:px-6">
          <h2 className="font-display text-[1.02rem] font-semibold tracking-tight">Recent activity</h2>
          <SeeAll to="/owner/payments" label="Payments" />
        </div>
        {data.recentActivity.length === 0 ? (
          <EmptyState title="No activity yet" description="Payments, check-ins and new memberships will appear here." />
        ) : (
          <ActivityTable items={data.recentActivity} />
        )}
      </Card>
    </div>
  )
}

function Kpi({ label, value, hint, highlight, className, to, tone }: { label: string; value: string; hint: string; highlight?: boolean; className?: string; to?: string; tone?: 'warning' }) {
  const body = (
    <>
      <p className={cn('text-[0.8rem] font-medium', highlight ? 'text-deep-foreground/75' : 'text-muted-foreground')}>{label}</p>
      <p className="stat-number mt-auto pt-6 text-[1.6rem] leading-none sm:text-[2.1rem]">{value}</p>
      <p className={cn('mt-2 text-xs', highlight ? 'text-deep-foreground/75' : tone === 'warning' ? 'text-warning' : 'text-muted-foreground')}>{hint}</p>
    </>
  )
  const classes = cn('relative flex min-h-36 flex-col p-4 sm:min-h-44 sm:p-6', highlight && 'brand-gradient grain', className)
  return to ? (
    <Link to={to} className={cn(classes, 'group transition-colors duration-200 hover:bg-muted/40')}>
      <ArrowUpRight className="absolute top-4 right-4 size-4 text-muted-foreground opacity-0 transition-opacity duration-200 group-hover:opacity-100" aria-hidden="true" />
      {body}
    </Link>
  ) : (
    <div className={classes}>{body}</div>
  )
}

function ListCard({ title, description, action, className, children }: { title: string; description: string; action?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <Card className={cn('flex flex-col p-5 sm:p-6', className)}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-[1.02rem] font-semibold tracking-tight">{title}</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
        </div>
        {action}
      </div>
      {children}
    </Card>
  )
}

function Retention({ data, className }: { data: OwnerDashboard; className?: string }) {
  const { retention, renewals } = data
  return (
    <Card className={cn('flex flex-col p-5 sm:p-6', className)}>
      <h2 className="font-display text-[1.02rem] font-semibold tracking-tight">Retention</h2>
      <p className="mt-0.5 text-sm text-muted-foreground">Last 90 days</p>
      {retention.rate === null ? (
        <EmptyState title="Not enough history" description="Retention appears once members have been active for 90 days." className="py-8" />
      ) : (
        <div className="mt-5 flex flex-1 flex-col gap-6 sm:flex-row sm:items-center md:flex-col md:items-start lg:items-stretch">
          <div className="flex items-center gap-5">
            <ProgressRing value={retention.retained} max={Math.max(1, retention.startActive)} label="Members retained" size={124}>
              <span className="stat-number block text-[1.65rem] leading-none">{formatPercent(retention.rate)}</span>
              <span className="mt-1 block text-[0.65rem] tracking-wider text-muted-foreground uppercase">kept</span>
            </ProgressRing>
            <p className="text-sm text-muted-foreground">
              <span className="font-semibold text-foreground">{retention.retained}</span> of {retention.startActive} members active 90 days ago are still members.
            </p>
          </div>
          <div className="w-full">
            <div className="flex items-baseline justify-between text-sm">
              <span className="text-muted-foreground">Renewal rate</span>
              <span className="stat-number">{renewals.rate === null ? '—' : formatPercent(renewals.rate)}</span>
            </div>
            <div className="mt-2 flex h-2 gap-1" role="img" aria-label={`${renewals.renewed} of ${renewals.ended} memberships that ended were renewed`}>
              <span className="rounded-full bg-primary" style={{ flex: Math.max(renewals.renewed, 0.001) }} />
              <span className="rounded-full bg-muted" style={{ flex: Math.max(renewals.ended - renewals.renewed, 0.001) }} />
            </div>
            <p className="mt-2 text-xs text-muted-foreground">{renewals.renewed} of {renewals.ended} ended memberships renewed</p>
          </div>
        </div>
      )}
    </Card>
  )
}

function ActivityTable({ items }: { items: ActivityItem[] }) {
  const what = (item: ActivityItem) => (item.kind === 'payment' ? 'Payment' : item.kind === 'check_in' ? 'Check-in' : item.isRenewal ? 'Renewal' : 'New member')
  const detail = (item: ActivityItem) =>
    item.kind === 'payment' ? (
      <span className="inline-flex flex-wrap items-center gap-2">
        <span className="stat-number">{formatMoney(item.amount)}</span> <PaymentStatusBadge status={item.status} />
      </span>
    ) : item.kind === 'membership' ? (
      item.planName
    ) : (
      <span className="text-muted-foreground">Gym visit</span>
    )
  return (
    <>
      <ul className="mt-3 divide-y divide-border/60 px-5 pb-3 md:hidden">
        {items.map((item, index) => (
          <li key={index} className="flex items-center gap-3 py-3">
            <Initials name={item.name} />
            <div className="min-w-0 flex-1 text-sm">
              <Link to={`/owner/members/${item.memberId}`} className="block truncate font-semibold hover:underline">{item.name}</Link>
              <div className="truncate text-muted-foreground">{what(item)} · {detail(item)}</div>
            </div>
            <time dateTime={item.at} className="shrink-0 text-xs text-muted-foreground">{formatDateTime(item.at)}</time>
          </li>
        ))}
      </ul>
      <div className="mt-4 hidden overflow-x-auto md:block">
        <table className="w-full text-sm">
          <caption className="sr-only">Recent payments, check-ins and memberships</caption>
          <thead>
            <tr className="border-y border-border/60 text-left text-[0.68rem] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
              <th scope="col" className="px-6 py-3 font-semibold">Member</th>
              <th scope="col" className="px-3 py-3 font-semibold">Activity</th>
              <th scope="col" className="px-3 py-3 font-semibold">Details</th>
              <th scope="col" className="px-6 py-3 text-right font-semibold">When</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, index) => (
              <tr key={index} className="border-b border-border/60 transition-colors last:border-0 hover:bg-muted/40">
                <td className="px-6 py-3">
                  <span className="flex items-center gap-3">
                    <Initials name={item.name} />
                    <Link to={`/owner/members/${item.memberId}`} className="font-semibold hover:underline">{item.name}</Link>
                  </span>
                </td>
                <td className="px-3 py-3 text-muted-foreground">{what(item)}</td>
                <td className="px-3 py-3">{detail(item)}</td>
                <td className="px-6 py-3 text-right text-muted-foreground tabular-nums">
                  <time dateTime={item.at}>{formatDateTime(item.at)}</time>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

const alertIcon = { danger: CircleAlert, warning: TriangleAlert, info: Info }
const alertTone = { danger: 'text-danger', warning: 'text-warning', info: 'text-info' }

function Alerts({ alerts }: { alerts: DashboardAlert[] }) {
  return (
    <section aria-label="Needs attention" className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 md:mx-0 md:grid md:grid-cols-2 md:px-0 xl:grid-cols-4">
      {alerts.map((alert) => {
        const Icon = alertIcon[alert.tone]
        return (
          <Link key={alert.id} to={alert.href} className="group flex min-w-[17rem] snap-start items-start gap-3 rounded-2xl border border-border/70 bg-card p-4 transition-colors duration-200 hover:border-muted-foreground/40 md:min-w-0">
            <Icon className={cn('mt-0.5 size-[1.1rem] shrink-0', alertTone[alert.tone])} aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">{alert.title}</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">{alert.detail}</span>
            </span>
            <span className="shrink-0 text-xs font-semibold text-primary group-hover:underline">{alert.actionLabel}</span>
          </Link>
        )
      })}
    </section>
  )
}

function SeeAll({ to, label = 'See all' }: { to: string; label?: string }) {
  return (
    <ButtonLink to={to} variant="ghost" size="sm" className="-mr-2 shrink-0 text-muted-foreground">
      {label} <ArrowUpRight aria-hidden="true" />
    </ButtonLink>
  )
}

function Initials({ name }: { name: string }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]!.toUpperCase()).join('')
  return (
    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-muted font-display text-[0.7rem] font-bold text-muted-foreground" aria-hidden="true">
      {initials}
    </span>
  )
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true">
      <div className="grid gap-6 xl:grid-cols-12">
        <Skeleton className="h-80 rounded-[1.75rem] xl:col-span-5" />
        <Skeleton className="h-80 rounded-[1.25rem] xl:col-span-7" />
      </div>
      <div className="grid gap-6 xl:grid-cols-3">
        <Skeleton className="h-72" />
        <Skeleton className="h-72" />
        <Skeleton className="h-72" />
      </div>
    </div>
  )
}
