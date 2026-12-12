import { Check, CreditCard, RefreshCw, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { AsyncView, Button, ButtonLink, Card, CardContent, CardHeader, ConfirmDialog, ProgressBar, Skeleton, StatusBadge } from '@/components/ui'
import { useCurrentMemberId } from '@/features/demo-portal'
import { MemberAlerts, MemberPageHeader } from '@/features/member-app'
import { MembershipStatusBadge } from '@/features/memberships'
import { useAction } from '@/hooks/useAction'
import { useAsync } from '@/hooks/useAsync'
import { cn } from '@/lib/cn'
import { addDays, addMonths } from '@/lib/dates'
import { formatDate, formatMoney, formatNumber } from '@/lib/format'
import { cancelRenewal, effectivePrice, getMembershipOverview, requestRenewal, type MembershipOverview, type TermView } from '@/services/member-portal'
import type { MembershipPlan } from '@/types/gym'

/** Current plan, booked renewal, plans to renew with, and the membership history. */
export function MembershipPage() {
  const memberId = useCurrentMemberId()
  const overview = useAsync(() => getMembershipOverview(memberId), [memberId])
  const { hash } = useLocation()
  const isLoaded = overview.status === 'success'

  // Alerts link to /member/membership#renew: scroll there once the content exists.
  useEffect(() => {
    if (isLoaded && hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' })
  }, [isLoaded, hash])

  return (
    <>
      <MemberPageHeader title="Membership" back={{ to: '/member', label: 'Home' }} />
      <AsyncView state={overview} loading={<Skeleton className="h-96 rounded-2xl" />}>
        {(data) => <MembershipContent data={data} memberId={memberId} />}
      </AsyncView>
    </>
  )
}

function MembershipContent({ data, memberId }: { data: MembershipOverview; memberId: string }) {
  const { current, upcoming } = data
  const upcomingIsOpen = upcoming !== null && upcoming.balance.paid.amountMinor === 0 && upcoming.balance.underReview.amountMinor === 0
  return (
    <div className="space-y-7">
      <MemberAlerts alerts={data.alerts} />
      <div className="grid gap-4 @3xl:grid-cols-2">
        {current ? <TermCard title="Current plan" term={current} /> : <NoPlanCard />}
        {upcoming && <UpcomingCard term={upcoming} memberId={memberId} canChange={upcomingIsOpen} />}
      </div>
      <RenewSection data={data} memberId={memberId} locked={upcoming !== null && !upcomingIsOpen} />
      <HistorySection history={data.history} />
    </div>
  )
}

function NoPlanCard() {
  return (
    <Card className="p-6">
      <p className="text-lg font-bold">No active plan</p>
      <p className="mt-1 text-sm text-muted-foreground">Pick a plan below to start or restart your membership.</p>
    </Card>
  )
}

function TermCard({ title, term }: { title: string; term: TermView }) {
  const elapsed = term.totalDays - term.daysRemaining
  return (
    <Card className="overflow-hidden">
      <div className="bg-linear-135 from-primary/15 to-transparent p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{title}</p>
            <p className="text-2xl font-display font-bold tracking-tight">{term.plan?.name ?? 'Membership'}</p>
          </div>
          <MembershipStatusBadge status={term.status} />
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          {formatDate(term.membership.startDate)} – {formatDate(term.membership.endDate)}
        </p>
        <div className="mt-4">
          <div className="mb-1.5 flex justify-between text-sm">
            <span className="font-semibold">{term.daysRemaining} days left</span>
            <span className="text-muted-foreground">{term.totalDays} days</span>
          </div>
          <ProgressBar value={elapsed} max={term.totalDays} label="Membership time used" colorClass={term.status === 'expiring' ? 'bg-warning' : 'bg-primary'} />
        </div>
      </div>
      <CardContent className="space-y-3">
        {term.plan && term.plan.benefits.length > 0 && (
          <ul className="grid gap-1.5 text-sm sm:grid-cols-2">
            {term.plan.benefits.map((benefit) => (
              <li key={benefit} className="flex items-center gap-2">
                <Check className="size-4 shrink-0 text-success" aria-hidden="true" /> {benefit}
              </li>
            ))}
          </ul>
        )}
        <PaymentLine term={term} />
      </CardContent>
    </Card>
  )
}

function PaymentLine({ term }: { term: TermView }) {
  const { balance } = term
  if (balance.due.amountMinor === 0) return <p className="text-sm text-muted-foreground">Paid {formatMoney(balance.paid)}</p>
  if (balance.underReview.amountMinor > 0) return <p className="text-sm text-muted-foreground">{formatMoney(balance.underReview)} being verified by the gym</p>
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-danger/8 p-3 text-sm">
      <span>
        <span className="font-semibold">{formatMoney(balance.due)}</span> due
      </span>
      <ButtonLink to={`/member/payments/pay/${term.membership.id}`} size="sm" className="h-10">
        <CreditCard aria-hidden="true" /> Pay now
      </ButtonLink>
    </div>
  )
}

function UpcomingCard({ term, memberId, canChange }: { term: TermView; memberId: string; canChange: boolean }) {
  const [confirming, setConfirming] = useState(false)
  const cancel = useAction(cancelRenewal, { success: 'Renewal cancelled.' })
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Next membership</p>
          <p className="text-2xl font-display font-bold tracking-tight">{term.plan?.name ?? 'Membership'}</p>
          <p className="text-sm text-muted-foreground">
            Starts {formatDate(term.membership.startDate)} · ends {formatDate(term.membership.endDate)}
          </p>
        </div>
        <StatusBadge tone={term.balance.due.amountMinor === 0 ? 'success' : term.balance.underReview.amountMinor > 0 ? 'warning' : 'info'}>
          {term.balance.due.amountMinor === 0 ? 'Paid' : term.balance.underReview.amountMinor > 0 ? 'Being verified' : 'Awaiting payment'}
        </StatusBadge>
      </div>
      <div className="mt-4 space-y-3">
        <PaymentLine term={term} />
        {canChange && (
          <Button variant="ghost" size="sm" onClick={() => setConfirming(true)}>
            <X aria-hidden="true" /> Cancel this renewal
          </Button>
        )}
      </div>
      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        tone="danger"
        title="Cancel this renewal?"
        description={`Your ${term.plan?.name ?? ''} membership from ${formatDate(term.membership.startDate)} will be removed. Nothing has been paid for it.`}
        confirmLabel="Cancel renewal"
        onConfirm={async () => {
          if (!(await cancel.run(memberId, term.membership.id)).ok) throw new Error('Not cancelled')
        }}
      />
    </Card>
  )
}

function RenewSection({ data, memberId, locked }: { data: MembershipOverview; memberId: string; locked: boolean }) {
  const navigate = useNavigate()
  const defaultPlan = data.upcoming?.plan?.id ?? data.current?.plan?.id ?? data.plans[0]?.id ?? ''
  const [planId, setPlanId] = useState(data.plans.some((plan) => plan.id === defaultPlan) ? defaultPlan : (data.plans[0]?.id ?? ''))
  const renew = useAction(requestRenewal, { success: (membership) => `${data.upcoming ? 'Renewal updated' : 'Renewal booked'}: starts ${formatDate(membership.startDate)}. Complete payment to confirm.` })
  const selected = data.plans.find((plan) => plan.id === planId)
  const monthly = data.plans.find((plan) => plan.durationMonths === 1)

  return (
    <section id="renew" aria-labelledby="renew-heading" className="scroll-mt-20 space-y-3">
      <div>
        <h2 id="renew-heading" className="text-lg font-bold tracking-tight">
          {data.current || data.upcoming ? 'Renew or change plan' : 'Choose a plan'}
        </h2>
        <p className="text-sm text-muted-foreground">
          {locked
            ? 'Your next membership is already paid or being verified. You can renew again after it starts.'
            : `Your new plan starts ${formatDate(data.renewalStartDate)}${data.current ? ', the day after your current plan ends' : ''}.`}
        </p>
      </div>
      {!locked && (
        <>
          <fieldset>
            <legend className="sr-only">Plans</legend>
            <div className="grid gap-3 @lg:grid-cols-2 @4xl:grid-cols-4">
              {data.plans.map((plan) => (
                <PlanOption key={plan.id} plan={plan} monthly={monthly} checked={plan.id === planId} onSelect={() => setPlanId(plan.id)} isCurrent={plan.id === data.current?.plan?.id} />
              ))}
            </div>
          </fieldset>
          {selected && (
            <Card className="sticky bottom-20 z-10 flex flex-wrap items-center justify-between gap-3 p-4 shadow-lg md:static md:shadow-none">
              <div className="text-sm">
                <p className="font-semibold">
                  {selected.name} · {formatMoney(effectivePrice(selected))}
                </p>
                <p className="text-muted-foreground">
                  {formatDate(data.renewalStartDate)} – {formatDate(addDays(addMonths(data.renewalStartDate, selected.durationMonths), -1))}
                </p>
              </div>
              <Button
                size="lg"
                disabled={renew.isBusy}
                onClick={async () => {
                  const result = await renew.run(memberId, selected.id)
                  if (result.ok) navigate(`/member/payments/pay/${result.value.id}`)
                }}
              >
                <RefreshCw aria-hidden="true" /> {renew.isBusy ? 'Booking…' : 'Continue to payment'}
              </Button>
            </Card>
          )}
        </>
      )}
    </section>
  )
}

function PlanOption({ plan, monthly, checked, onSelect, isCurrent }: { plan: MembershipPlan; monthly: MembershipPlan | undefined; checked: boolean; onSelect: () => void; isCurrent: boolean }) {
  const price = effectivePrice(plan)
  const perMonth = { amountMinor: Math.round(price.amountMinor / plan.durationMonths), currency: price.currency }
  const saving = monthly && plan.durationMonths > 1 ? Math.round((1 - perMonth.amountMinor / effectivePrice(monthly).amountMinor) * 100) : 0
  return (
    <label
      className={cn(
        'relative flex cursor-pointer flex-col rounded-2xl border-2 bg-card p-4 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
        checked ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50',
      )}
    >
      <input type="radio" name="plan" className="sr-only" checked={checked} onChange={onSelect} />
      <span className="flex items-start justify-between gap-2">
        <span className="font-bold">{plan.name}</span>
        <span className={cn('grid size-6 shrink-0 place-items-center rounded-full border-2', checked ? 'border-primary bg-primary text-primary-foreground' : 'border-border')} aria-hidden="true">
          {checked && <Check className="size-3.5" />}
        </span>
      </span>
      <span className="mt-2 text-2xl font-display font-bold tracking-tight tabular-nums">{formatMoney(price)}</span>
      <span className="text-xs text-muted-foreground">
        {plan.durationMonths} {plan.durationMonths === 1 ? 'month' : 'months'}
        {plan.durationMonths > 1 && ` · ${formatMoney(perMonth)}/month`}
      </span>
      <span className="mt-2 flex flex-wrap gap-1.5">
        {isCurrent && <StatusBadge tone="neutral">Your plan</StatusBadge>}
        {saving > 0 && <StatusBadge tone="success">Save {formatNumber(saving)}%</StatusBadge>}
        {plan.discountPercent > 0 && <StatusBadge tone="info">{plan.discountPercent}% off</StatusBadge>}
      </span>
      {plan.benefits.length > 0 && (
        <ul className="mt-3 space-y-1 text-xs text-muted-foreground">
          {plan.benefits.map((benefit) => (
            <li key={benefit} className="flex items-center gap-1.5">
              <Check className="size-3 shrink-0 text-success" aria-hidden="true" /> {benefit}
            </li>
          ))}
        </ul>
      )}
    </label>
  )
}

function HistorySection({ history }: { history: TermView[] }) {
  return (
    <Card>
      <CardHeader title="Membership history" description={`${history.length} ${history.length === 1 ? 'term' : 'terms'}`} />
      <CardContent className="pt-2">
        {history.length === 0 ? (
          <p className="text-sm text-muted-foreground">No memberships yet.</p>
        ) : (
          <ol className="relative space-y-4 border-l-2 pl-5">
            {history.map((term) => (
              <li key={term.membership.id} className="relative">
                <span className={cn('absolute top-1.5 -left-[1.65rem] size-3 rounded-full ring-4 ring-card', term.status === 'expired' ? 'bg-muted-foreground' : 'bg-primary')} aria-hidden="true" />
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold">
                      {term.plan?.name ?? 'Membership'} <span className="font-normal text-muted-foreground">· {term.membership.kind === 'new' ? 'Joined' : 'Renewal'}</span>
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {formatDate(term.membership.startDate)} – {formatDate(term.membership.endDate)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold tabular-nums">{formatMoney(term.membership.price)}</span>
                    <MembershipStatusBadge status={term.status} />
                    {term.balance.due.amountMinor > 0 && <StatusBadge tone={term.balance.underReview.amountMinor > 0 ? 'warning' : 'danger'}>{term.balance.underReview.amountMinor > 0 ? 'Being verified' : 'Unpaid'}</StatusBadge>}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  )
}
