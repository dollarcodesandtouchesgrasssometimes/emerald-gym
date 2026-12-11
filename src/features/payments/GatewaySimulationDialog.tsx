import { useState } from 'react'
import { Button, Dialog, Notice, Select } from '@/components/ui'
import { paymentMethodLabels } from '@/config/business'
import { MemberSelect } from '@/features/members'
import { useAction } from '@/hooks/useAction'
import { useAsync } from '@/hooks/useAsync'
import { formatDate, formatMoney } from '@/lib/format'
import { listPayableMemberships, simulateGatewayPayment } from '@/services/payments'
import { useSettings } from '@/store/settings'

/**
 * SIMULATED online payment. No gateway is connected and no card is charged: the tester
 * picks the outcome, so both the success and failure flows can be demonstrated.
 */
export function GatewaySimulationDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog size="lg" open={open} onClose={onClose} title="Simulate a gateway payment" description="Demo only: no payment gateway is connected.">
      {open && <GatewayForm onDone={onClose} />}
    </Dialog>
  )
}

function GatewayForm({ onDone }: { onDone: () => void }) {
  const { payments } = useSettings()
  const methods = (['card', 'wallet'] as const).filter((method) => payments.enabledMethods[method])
  const [memberId, setMemberId] = useState('')
  const [membershipId, setMembershipId] = useState('')
  const [method, setMethod] = useState<'card' | 'wallet'>(methods[0] ?? 'card')
  const payable = useAsync(() => (memberId ? listPayableMemberships(memberId) : Promise.resolve([])), [memberId])
  const terms = payable.status === 'success' ? payable.data : []
  const selected = terms.find((row) => row.membership.id === membershipId) ?? (terms.length === 1 ? terms[0] : undefined)
  const simulate = useAction(simulateGatewayPayment, {
    success: (payment) => (payment.status === 'paid' ? `Simulated payment succeeded. Receipt ${payment.receiptNumber}. No money moved.` : 'Simulated payment failed (declined). The balance is still due.'),
  })

  const run = async (outcome: 'success' | 'failure') => {
    if (selected && (await simulate.run(selected.membership.id, method, outcome)).ok) onDone()
  }

  return (
    <div className="space-y-4">
      <Notice tone="simulation" title="Simulation">
        Card and wallet payments need a payment gateway integration (a later phase). This creates a record marked “Simulation” so the flow can be tested.
      </Notice>
      {!methods.length && <Notice tone="warning">Card and wallet are both turned off in Settings → Payments.</Notice>}
      <MemberSelect value={memberId} onChange={(id) => { setMemberId(id); setMembershipId('') }} />
      {memberId && payable.status === 'success' && !terms.length && <Notice>Nothing is owed by this member.</Notice>}
      {terms.length > 0 && (
        <Select
          label="Membership"
          value={selected?.membership.id ?? ''}
          onChange={(event) => setMembershipId(event.target.value)}
          placeholder={terms.length > 1 ? 'Choose a membership' : undefined}
          options={terms.map((row) => ({ value: row.membership.id, label: `${row.planName} · from ${formatDate(row.membership.startDate)} · ${formatMoney(row.due)} due` }))}
        />
      )}
      {methods.length > 0 && <Select label="Method" value={method} onChange={(event) => setMethod(event.target.value as 'card' | 'wallet')} options={methods.map((value) => ({ value, label: paymentMethodLabels[value] }))} />}
      <div className="flex flex-wrap justify-end gap-2 pt-2">
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button variant="secondary" disabled={!selected || !methods.length || simulate.isBusy} onClick={() => run('failure')}>
          Simulate decline
        </Button>
        <Button disabled={!selected || !methods.length || simulate.isBusy} onClick={() => run('success')}>
          {simulate.isBusy ? 'Processing…' : `Simulate success${selected ? ` · ${formatMoney(selected.due)}` : ''}`}
        </Button>
      </div>
    </div>
  )
}
