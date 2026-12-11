import { useState, type FormEvent } from 'react'
import { Button, Checkbox, Dialog, Input, Notice, Select, Textarea } from '@/components/ui'
import { paymentMethodChannel, paymentMethodLabels } from '@/config/business'
import { MemberSelect } from '@/features/members'
import { useAction } from '@/hooks/useAction'
import { useAsync } from '@/hooks/useAsync'
import { formatDate, formatMoney, toMajorUnits, toMinorUnits } from '@/lib/format'
import { listPayableMemberships, recordPayment } from '@/services/payments'
import { useSettings } from '@/store/settings'
import type { Id, PaymentMethod } from '@/types/common'

interface RecordPaymentDialogProps {
  open: boolean
  onClose: () => void
  /** Pre-select a member (e.g. from their profile). */
  memberId?: Id
  /** Pre-select a membership term. */
  membershipId?: Id
}

/**
 * Owner records money received at the desk (cash) or by transfer (UPI / bank).
 * Card and wallet go through the gateway simulation instead.
 */
export function RecordPaymentDialog({ open, onClose, memberId, membershipId }: RecordPaymentDialogProps) {
  return (
    <Dialog size="lg" open={open} onClose={onClose} title="Record a payment" description="For cash, UPI or bank transfers you have received.">
      {open && <RecordPaymentForm initialMemberId={memberId ?? ''} initialMembershipId={membershipId ?? ''} onDone={onClose} />}
    </Dialog>
  )
}

function RecordPaymentForm({ initialMemberId, initialMembershipId, onDone }: { initialMemberId: string; initialMembershipId: string; onDone: () => void }) {
  const settings = useSettings()
  const methods = (Object.keys(paymentMethodLabels) as PaymentMethod[]).filter((method) => paymentMethodChannel[method] !== 'gateway' && settings.payments.enabledMethods[method])
  const [memberId, setMemberId] = useState(initialMemberId)
  const [membershipId, setMembershipId] = useState(initialMembershipId)
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<PaymentMethod>(methods[0] ?? 'cash')
  const [reference, setReference] = useState('')
  const [notes, setNotes] = useState('')
  const [verified, setVerified] = useState(false)
  const payable = useAsync(() => (memberId ? listPayableMemberships(memberId) : Promise.resolve([])), [memberId])
  const save = useAction(recordPayment, {
    success: (payment) => (payment.status === 'paid' ? `Payment of ${formatMoney(payment.amount)} recorded. Receipt ${payment.receiptNumber}.` : `Payment saved as "Needs review" until you confirm the money arrived.`),
  })

  const terms = payable.status === 'success' ? payable.data : []
  const selected = terms.find((row) => row.membership.id === membershipId) ?? (terms.length === 1 ? terms[0] : undefined)
  const channel = paymentMethodChannel[method]
  const errors = save.fieldErrors

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!selected) return save.setFieldErrors({ membershipId: 'Choose a membership.' })
    const payment = await save.run(
      { membershipId: selected.membership.id, amountMajor: Number(amount || toMajorUnits(selected.due)), method, reference, settlementVerified: verified, notes },
      (major) => toMinorUnits(major, selected.due.currency),
    )
    if (payment.ok) onDone()
  }

  if (!methods.length) {
    return <Notice tone="warning">No manual payment methods are enabled. Turn on cash, UPI or bank transfer in Settings → Payments.</Notice>
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <MemberSelect value={memberId} onChange={(id) => { setMemberId(id); setMembershipId(''); setAmount('') }} />

      {memberId && payable.status === 'success' && terms.length === 0 && (
        <Notice>Nothing is owed by this member. To collect a renewal, sell a plan from their profile first.</Notice>
      )}
      {terms.length > 0 && (
        <Select
          label="Membership"
          required
          value={selected?.membership.id ?? ''}
          onChange={(event) => { setMembershipId(event.target.value); setAmount('') }}
          placeholder={terms.length > 1 ? 'Choose a membership' : undefined}
          options={terms.map((row) => ({ value: row.membership.id, label: `${row.planName} · from ${formatDate(row.membership.startDate)} · ${formatMoney(row.due)} due` }))}
          error={errors.membershipId}
        />
      )}

      {selected && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label={`Amount (${selected.due.currency})`}
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              value={amount}
              placeholder={String(toMajorUnits(selected.due))}
              onChange={(event) => setAmount(event.target.value)}
              hint={`Balance due ${formatMoney(selected.due)}. Leave empty to collect it all.`}
              error={errors.amount}
            />
            <Select label="Method" value={method} onChange={(event) => { setMethod(event.target.value as PaymentMethod); setVerified(false) }} options={methods.map((value) => ({ value, label: paymentMethodLabels[value] }))} error={errors.method} />
          </div>
          {channel === 'manual_transfer' && (
            <Input label="UPI / bank reference" required value={reference} onChange={(event) => setReference(event.target.value)} hint="The UTR or UPI transaction ID, to match against your statement." error={errors.reference} />
          )}
          <Textarea label="Notes" rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} />
          <Checkbox
            checked={verified}
            onChange={(event) => setVerified(event.target.checked)}
            label={channel === 'cash' ? 'I have received and counted this cash' : 'I confirmed this amount reached our bank / UPI account'}
            description={
              channel === 'cash'
                ? 'Required for cash. A receipt is issued immediately.'
                : 'Check your bank statement or UPI app, not a screenshot. Leave unticked to save it as "Needs review".'
            }
          />
        </>
      )}

      <div className="flex justify-end gap-2 pt-2">
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={!selected || save.isBusy || (channel === 'cash' && !verified)}>
          {save.isBusy ? 'Saving…' : verified ? 'Record as paid' : 'Save for review'}
        </Button>
      </div>
    </form>
  )
}
