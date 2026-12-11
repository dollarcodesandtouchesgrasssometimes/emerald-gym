import { useState, type FormEvent } from 'react'
import { Button, Checkbox, Dialog, Input, Notice, Select } from '@/components/ui'
import { paymentMethodChannel, paymentMethodLabels } from '@/config/business'
import { applyDiscount } from '@/domain/payments'
import { useAction } from '@/hooks/useAction'
import { useAsync } from '@/hooks/useAsync'
import { addDays, addMonths } from '@/lib/dates'
import { formatDate, formatMoney } from '@/lib/format'
import { assignMembership, listMembershipPlans, suggestedStartDate } from '@/services/memberships'
import { useSettings } from '@/store/settings'
import type { Id, PaymentMethod } from '@/types/common'

/**
 * Sell a plan to a member (first membership or renewal). Optionally collect the payment
 * in the same step; otherwise the term shows as an outstanding balance.
 */
export function AssignMembershipDialog({ open, onClose, memberId, memberName }: { open: boolean; onClose: () => void; memberId: Id; memberName: string }) {
  return (
    <Dialog size="lg" open={open} onClose={onClose} title="Assign membership" description={memberName}>
      {open && <AssignForm memberId={memberId} onDone={onClose} />}
    </Dialog>
  )
}

function AssignForm({ memberId, onDone }: { memberId: Id; onDone: () => void }) {
  const settings = useSettings()
  const plans = useAsync(listMembershipPlans)
  const activePlans = plans.status === 'success' ? plans.data.filter((plan) => plan.isActive) : []
  const [planId, setPlanId] = useState('')
  const [startDate, setStartDate] = useState(() => suggestedStartDate(memberId))
  const [discount, setDiscount] = useState<string | null>(null)
  const [collect, setCollect] = useState(false)
  const manualMethods = (Object.keys(paymentMethodLabels) as PaymentMethod[]).filter((method) => paymentMethodChannel[method] !== 'gateway' && settings.payments.enabledMethods[method])
  const [method, setMethod] = useState<PaymentMethod>(manualMethods[0] ?? 'cash')
  const [reference, setReference] = useState('')
  const [verified, setVerified] = useState(false)
  const assign = useAction(assignMembership, { success: 'Membership assigned.' })

  const plan = activePlans.find((item) => item.id === planId)
  const discountPercent = discount === null ? (plan?.discountPercent ?? 0) : Number(discount)
  const price = plan ? applyDiscount(plan.price, Number.isFinite(discountPercent) ? discountPercent : 0) : null
  const endDate = plan && startDate ? addDays(addMonths(startDate, plan.durationMonths), -1) : null
  const errors = assign.fieldErrors
  const channel = paymentMethodChannel[method]

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const result = await assign.run({
      memberId,
      planId,
      startDate,
      discountPercent,
      payment: collect ? { method, reference, settlementVerified: verified } : null,
    })
    if (result.ok) onDone()
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <Select
        label="Plan"
        required
        value={planId}
        onChange={(event) => { setPlanId(event.target.value); setDiscount(null) }}
        placeholder="Choose a plan"
        options={activePlans.map((item) => ({ value: item.id, label: `${item.name} · ${item.durationMonths} mo · ${formatMoney(applyDiscount(item.price, item.discountPercent))}` }))}
        error={errors.planId}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Start date" type="date" required value={startDate} onChange={(event) => setStartDate(event.target.value)} error={errors.startDate} hint={endDate ? `Valid until ${formatDate(endDate)}` : undefined} />
        <Input label="Discount (%)" type="number" min="0" max="90" value={discount ?? String(plan?.discountPercent ?? 0)} onChange={(event) => setDiscount(event.target.value)} error={errors.discountPercent} hint={price ? `Price ${formatMoney(price)}` : undefined} />
      </div>

      <Checkbox checked={collect} onChange={(event) => setCollect(event.target.checked)} label="Collect payment now" description="Otherwise the full price shows as an outstanding balance." />
      {collect && (
        <div className="space-y-4 rounded-lg border p-4">
          {!manualMethods.length && <Notice tone="warning">No manual payment methods are enabled in Settings.</Notice>}
          <Select label="Method" value={method} onChange={(event) => { setMethod(event.target.value as PaymentMethod); setVerified(false) }} options={manualMethods.map((value) => ({ value, label: paymentMethodLabels[value] }))} />
          {channel === 'manual_transfer' && <Input label="UPI / bank reference" value={reference} onChange={(event) => setReference(event.target.value)} />}
          <Checkbox
            checked={verified}
            onChange={(event) => setVerified(event.target.checked)}
            label={channel === 'cash' ? 'I have received and counted this cash' : 'I confirmed this amount reached our account'}
            description={channel === 'cash' ? 'Required for cash.' : 'Leave unticked to save the payment as "Needs review".'}
          />
        </div>
      )}

      <div className="flex justify-end gap-2 pt-2">
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={!plan || assign.isBusy || (collect && channel === 'cash' && !verified)}>
          {assign.isBusy ? 'Saving…' : 'Assign membership'}
        </Button>
      </div>
    </form>
  )
}
