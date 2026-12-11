import { Check, Pencil, Plus, Power, PowerOff, Users } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import {
  AsyncView,
  Button,
  Card,
  ConfirmDialog,
  Dialog,
  Drawer,
  EmptyState,
  Input,
  PageHeader,
  ProgressBar,
  Skeleton,
  StatusBadge,
  Textarea,
} from '@/components/ui'
import { applyDiscount } from '@/domain/payments'
import { useAction } from '@/hooks/useAction'
import { useAsync } from '@/hooks/useAsync'
import { formatDate, formatMoney, formatNumber, formatPercent, toMajorUnits, toMinorUnits } from '@/lib/format'
import { listPlansWithStats, savePlan, setPlanActive, type PlanInput, type PlanWithStats } from '@/services/memberships'
import { useSettings } from '@/store/settings'

/** Membership plans: create, edit, (de)activate, with popularity and assigned members. */
export function PlansPage() {
  const plans = useAsync(listPlansWithStats)
  const [editing, setEditing] = useState<PlanWithStats | 'new' | null>(null)
  const [viewing, setViewing] = useState<PlanWithStats | null>(null)
  const [toggling, setToggling] = useState<PlanWithStats | null>(null)
  const toggle = useAction(setPlanActive, { success: 'Plan updated.' })

  return (
    <>
      <PageHeader
        title="Membership Plans"
        description="What you sell, for how long and at what price."
        actions={
          <Button onClick={() => setEditing('new')}>
            <Plus aria-hidden="true" /> New plan
          </Button>
        }
      />
      <AsyncView state={plans} loading={<div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 3 }, (_, index) => <Skeleton key={index} className="h-80 rounded-xl" />)}</div>}>
        {(data) =>
          data.length === 0 ? (
            <Card>
              <EmptyState title="No plans yet" action={<Button onClick={() => setEditing('new')}>Create a plan</Button>} />
            </Card>
          ) : (
            <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {[...data].sort((a, b) => Number(b.isActive) - Number(a.isActive) || a.durationMonths - b.durationMonths).map((plan) => (
                <li key={plan.id}>
                  <PlanCard plan={plan} onEdit={() => setEditing(plan)} onView={() => setViewing(plan)} onToggle={() => setToggling(plan)} />
                </li>
              ))}
            </ul>
          )
        }
      </AsyncView>

      <Dialog size="lg" open={editing !== null} onClose={() => setEditing(null)} title={editing === 'new' ? 'New plan' : 'Edit plan'} description={editing !== 'new' && editing ? 'Price changes apply to new sales only. Existing memberships keep their agreed price.' : undefined}>
        {editing !== null && <PlanForm plan={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />}
      </Dialog>

      <Drawer open={viewing !== null} onClose={() => setViewing(null)} title={viewing ? `${viewing.name} · active members` : 'Members'}>
        {viewing && (viewing.activeMembers.length === 0 ? (
          <EmptyState icon={Users} title="No active members on this plan" />
        ) : (
          <ul className="divide-y">
            {viewing.activeMembers.map((member) => (
              <li key={member.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <Link to={`/owner/members/${member.id}`} className="font-medium hover:underline">
                  {member.name}
                </Link>
                <span className="text-muted-foreground">until {formatDate(member.endDate)}</span>
              </li>
            ))}
          </ul>
        ))}
      </Drawer>

      <ConfirmDialog
        open={toggling !== null}
        onClose={() => setToggling(null)}
        tone={toggling?.isActive ? 'danger' : 'primary'}
        title={toggling?.isActive ? `Deactivate ${toggling.name}?` : `Reactivate ${toggling?.name}?`}
        description={
          toggling?.isActive
            ? `It will no longer be offered to new or renewing members. The ${toggling.activeMembers.length} members on it keep their current membership until it ends.`
            : 'It will be available again when assigning memberships.'
        }
        confirmLabel={toggling?.isActive ? 'Deactivate plan' : 'Reactivate plan'}
        onConfirm={async () => {
          if (!toggling || !(await toggle.run(toggling.id, !toggling.isActive)).ok) throw new Error('Not saved')
        }}
      />
    </>
  )
}

function PlanCard({ plan, onEdit, onView, onToggle }: { plan: PlanWithStats; onEdit: () => void; onView: () => void; onToggle: () => void }) {
  const effective = applyDiscount(plan.price, plan.discountPercent)
  const perMonth = { amountMinor: Math.round(effective.amountMinor / plan.durationMonths), currency: effective.currency }
  return (
    <Card className={plan.isActive ? 'flex h-full flex-col' : 'flex h-full flex-col opacity-75'}>
      <div className="flex items-start justify-between gap-3 p-5 pb-0">
        <div>
          <h2 className="text-lg font-semibold">{plan.name}</h2>
          <p className="text-sm text-muted-foreground">
            {plan.durationMonths} {plan.durationMonths === 1 ? 'month' : 'months'}
          </p>
        </div>
        <StatusBadge tone={plan.isActive ? 'success' : 'neutral'}>{plan.isActive ? 'Active' : 'Inactive'}</StatusBadge>
      </div>
      <div className="flex-1 space-y-4 p-5">
        <div>
          <p className="text-3xl font-semibold tracking-tight tabular-nums">{formatMoney(effective)}</p>
          <p className="text-sm text-muted-foreground">
            {plan.discountPercent > 0 && (
              <>
                <s>{formatMoney(plan.price)}</s> · {plan.discountPercent}% off ·{' '}
              </>
            )}
            {formatMoney(perMonth)} / month
          </p>
        </div>
        {plan.description && <p className="text-sm">{plan.description}</p>}
        {plan.benefits.length > 0 && (
          <ul className="space-y-1.5 text-sm">
            {plan.benefits.map((benefit) => (
              <li key={benefit} className="flex gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                {benefit}
              </li>
            ))}
          </ul>
        )}
        <div className="space-y-1.5 border-t pt-4">
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Share of sales (12 months)</span>
            <span className="font-medium tabular-nums">{formatPercent(plan.shareLastYear)}</span>
          </div>
          <ProgressBar value={plan.shareLastYear} max={1} label={`${plan.name} share of sales`} />
          <dl className="grid grid-cols-2 gap-2 pt-2 text-sm">
            <div>
              <dt className="text-muted-foreground">Sold (all time)</dt>
              <dd className="font-medium tabular-nums">{formatNumber(plan.totalSold)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Revenue</dt>
              <dd className="font-medium tabular-nums">{formatMoney(plan.revenue, { compact: true })}</dd>
            </div>
          </dl>
        </div>
      </div>
      <div className="flex flex-wrap gap-2 border-t p-3">
        <Button variant="ghost" size="sm" onClick={onView}>
          <Users aria-hidden="true" /> {plan.activeMembers.length} active
        </Button>
        <span className="flex-1" />
        <Button variant="ghost" size="sm" onClick={onEdit} aria-label={`Edit ${plan.name}`}>
          <Pencil aria-hidden="true" /> Edit
        </Button>
        <Button variant="ghost" size="sm" onClick={onToggle}>
          {plan.isActive ? <PowerOff aria-hidden="true" /> : <Power aria-hidden="true" />}
          {plan.isActive ? 'Deactivate' : 'Activate'}
        </Button>
      </div>
    </Card>
  )
}

function PlanForm({ plan, onDone }: { plan: PlanWithStats | null; onDone: () => void }) {
  const { regional } = useSettings()
  const currency = plan?.price.currency ?? regional.currency
  const [values, setValues] = useState({
    name: plan?.name ?? '',
    durationMonths: String(plan?.durationMonths ?? 1),
    price: plan ? String(toMajorUnits(plan.price)) : '',
    discountPercent: String(plan?.discountPercent ?? 0),
    description: plan?.description ?? '',
    benefits: plan?.benefits.join('\n') ?? '',
  })
  const save = useAction((input: PlanInput) => savePlan(input, (major) => toMinorUnits(major, currency), plan?.id), {
    success: (saved) => (plan ? `${saved.name} updated.` : `${saved.name} created.`),
  })
  const set = (key: keyof typeof values, value: string) => setValues((current) => ({ ...current, [key]: value }))
  const errors = save.fieldErrors
  const price = Number(values.price)
  const discount = Number(values.discountPercent)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const saved = await save.run({
      name: values.name,
      durationMonths: Number(values.durationMonths),
      priceMajor: price,
      currency,
      discountPercent: discount,
      description: values.description,
      benefits: values.benefits.split('\n'),
    })
    if (saved.ok) onDone()
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <Input label="Plan name" required value={values.name} onChange={(event) => set('name', event.target.value)} error={errors.name} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Input label="Duration (months)" required type="number" min="1" max="36" value={values.durationMonths} onChange={(event) => set('durationMonths', event.target.value)} error={errors.durationMonths} />
        <Input label={`Price (${currency})`} required type="number" min="0" step="any" inputMode="decimal" value={values.price} onChange={(event) => set('price', event.target.value)} error={errors.price} />
        <Input label="Discount (%)" type="number" min="0" max="90" value={values.discountPercent} onChange={(event) => set('discountPercent', event.target.value)} error={errors.discountPercent} />
      </div>
      {price > 0 && discount > 0 && discount <= 90 && (
        <p className="text-sm text-muted-foreground" aria-live="polite">
          Members pay {formatMoney(applyDiscount({ amountMinor: toMinorUnits(price, currency), currency }, discount))}.
        </p>
      )}
      <Input label="Short description" value={values.description} onChange={(event) => set('description', event.target.value)} />
      <Textarea label="Benefits" rows={4} value={values.benefits} onChange={(event) => set('benefits', event.target.value)} hint="One per line." error={errors.benefits} />
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={save.isBusy}>
          {save.isBusy ? 'Saving…' : plan ? 'Save plan' : 'Create plan'}
        </Button>
      </div>
    </form>
  )
}
