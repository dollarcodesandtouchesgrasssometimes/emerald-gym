import { Banknote, Building2, CheckCircle2, Copy, CreditCard, ImageUp, QrCode, Smartphone, Trash2, Wallet, XCircle } from 'lucide-react'
import { useState, type ChangeEvent, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { AsyncView, Button, ButtonLink, Card, EmptyState, Input, Notice, Skeleton, toast } from '@/components/ui'
import { paymentMethodLabels } from '@/config/business'
import { usesSupabase } from '@/config/data-source'
import { useCurrentMemberId } from '@/features/demo-portal'
import { MemberPageHeader, QrCode as PaymentQr } from '@/features/member-app'
import { useAction } from '@/hooks/useAction'
import { useAsync } from '@/hooks/useAsync'
import { cn } from '@/lib/cn'
import { upiPayUri } from '@/lib/deep-links'
import { formatDate, formatMoney } from '@/lib/format'
import { getPaymentContext, MAX_PROOF_BYTES, payWithGatewaySimulation, submitManualPayment, type ManualPaymentInput, type PaymentContext } from '@/services/member-portal'
import { useSettings } from '@/store/settings'
import type { PaymentMethod } from '@/types/common'
import type { Payment } from '@/types/gym'

type Choice = 'upi' | 'bank_transfer' | 'card' | 'wallet' | 'cash'
const choiceIcons = { upi: QrCode, bank_transfer: Building2, card: CreditCard, wallet: Wallet, cash: Banknote }
const choiceHints: Record<Choice, string> = {
  upi: 'Scan or pay to UPI ID, then share the reference',
  bank_transfer: 'Transfer to the gym account, then share the reference',
  card: 'Simulated online checkout',
  wallet: 'Simulated online checkout',
  cash: 'Pay at the front desk',
}

/** Pay for one membership term: manual transfer (verified by the gym) or a simulated gateway. */
export function MemberPayPage() {
  const memberId = useCurrentMemberId()
  const { membershipId = '' } = useParams()
  const context = useAsync(() => getPaymentContext(memberId, membershipId), [memberId, membershipId])
  return (
    <>
      <MemberPageHeader title="Pay" back={{ to: '/member/payments', label: 'Payments' }} />
      <AsyncView state={context} loading={<Skeleton className="h-[30rem] rounded-2xl" />}>
        {(data) =>
          data ? (
            <PayContent context={data} memberId={memberId} />
          ) : (
            <Card>
              <EmptyState title="Payment not found" description="This membership is not on your account." action={<ButtonLink to="/member/payments">Your payments</ButtonLink>} />
            </Card>
          )
        }
      </AsyncView>
    </>
  )
}

function PayContent({ context, memberId }: { context: PaymentContext; memberId: string }) {
  const { payments } = useSettings()
  const choices = (['upi', 'bank_transfer', 'card', 'wallet', 'cash'] as Choice[]).filter((choice) => payments.enabledMethods[choice])
  const [choice, setChoice] = useState<Choice>(choices[0] ?? 'cash')
  const [result, setResult] = useState<Payment | null>(null)

  if (result) return <GatewayResult payment={result} onRetry={() => setResult(null)} />

  const summary = (
    <Card className="overflow-hidden">
      <div className="bg-linear-135 from-primary/15 to-transparent p-5">
        <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Amount to pay</p>
        <p className="text-4xl font-display font-bold tracking-tight tabular-nums">{formatMoney(context.balance.due)}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {context.plan?.name ?? 'Membership'} · {formatDate(context.membership.startDate)} – {formatDate(context.membership.endDate)}
        </p>
      </div>
    </Card>
  )

  if (context.balance.due.amountMinor === 0) {
    return (
      <div className="space-y-4">
        {summary}
        <Notice title="Nothing to pay">This membership is fully paid.</Notice>
      </div>
    )
  }
  if (context.hasPendingReview) {
    return (
      <div className="space-y-4">
        {summary}
        <Notice tone="warning" title="Payment being verified">
          You already sent {formatMoney(context.balance.underReview)} for this membership. The gym will confirm once the money reaches their account. <Link to="/member/payments" className="font-medium underline">View payments</Link>
        </Notice>
      </div>
    )
  }

  return (
    <div className="grid items-start gap-6 @3xl:grid-cols-[20rem_1fr]">
      <div className="space-y-4 @3xl:sticky @3xl:top-24">
        {summary}
        {context.lastRejection && (
          <Notice tone="danger" title="Your last payment was not approved">
            {context.lastRejection.reason || 'The gym could not verify it.'} Please check the details and try again.
          </Notice>
        )}
      </div>

      <div className="space-y-5">
        <fieldset>
          <legend className="mb-2 text-lg font-bold tracking-tight">How do you want to pay?</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {choices.map((item) => {
              const Icon = choiceIcons[item]
              return (
                <label
                  key={item}
                  className={cn(
                    'flex min-h-16 cursor-pointer items-center gap-3 rounded-2xl border-2 bg-card p-3 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
                    choice === item ? 'border-primary bg-primary/5' : 'hover:border-primary/50',
                  )}
                >
                  <input type="radio" name="method" className="sr-only" checked={choice === item} onChange={() => setChoice(item)} />
                  <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl', choice === item ? 'bg-primary text-primary-foreground' : 'bg-muted')}>
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-semibold">{item === 'cash' ? 'Cash' : paymentMethodLabels[item].replace(' (gateway)', '')}</span>
                    <span className="block text-xs text-muted-foreground">{choiceHints[item]}</span>
                  </span>
                </label>
              )
            })}
          </div>
        </fieldset>

        {(choice === 'upi' || choice === 'bank_transfer') && <ManualPaymentForm key={choice} method={choice} context={context} memberId={memberId} />}
        {(choice === 'card' || choice === 'wallet') && <GatewayCheckout method={choice} context={context} memberId={memberId} onResult={setResult} />}
        {choice === 'cash' && (
          <Card className="p-5">
            <p className="font-semibold">Pay at the front desk</p>
            <p className="mt-1 text-sm text-muted-foreground">Hand {formatMoney(context.balance.due)} to the staff. They record it and your receipt appears here.</p>
          </Card>
        )}
      </div>
    </div>
  )
}

function ManualPaymentForm({ method, context, memberId }: { method: Extract<PaymentMethod, 'upi' | 'bank_transfer'>; context: PaymentContext; memberId: string }) {
  const { payments } = useSettings()
  const navigate = useNavigate()
  const [reference, setReference] = useState('')
  const [proof, setProof] = useState<ManualPaymentInput['proof']>(null)
  const [proofError, setProofError] = useState<string | null>(null)
  const submit = useAction(submitManualPayment, { success: 'Payment details sent. The gym will confirm once the money arrives.' })
  const errors = submit.fieldErrors

  const copy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text)
      toast.success(`${label} copied.`)
    } catch {
      toast.error('Could not copy. Select and copy it by hand.')
    }
  }

  const onFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    setProofError(null)
    if (!file) return
    if (!file.type.startsWith('image/')) return setProofError('Choose an image (PNG, JPG or WebP).')
    if (file.size > MAX_PROOF_BYTES) return setProofError('Keep the image under 2 MB.')
    const reader = new FileReader()
    reader.onload = () => setProof({ fileName: file.name, dataUrl: String(reader.result) })
    reader.onerror = () => setProofError('Could not read that image.')
    reader.readAsDataURL(file)
  }

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    const result = await submit.run(memberId, { membershipId: context.membership.id, method, reference, proof })
    if (result.ok) navigate('/member/payments')
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      <Card className="p-5">
        <Step number={1} title={method === 'upi' ? 'Pay with any UPI app' : 'Transfer to the gym account'} />
        {method === 'upi' ? (
          <div className="mt-4 flex flex-wrap items-center gap-5">
            <PaymentQr
              value={upiPayUri({ upiId: payments.upiId, payeeName: payments.payeeName, amount: context.balance.due, note: `${context.membership.id.slice(0, 8)} renewal` })}
              label={`UPI QR code to pay ${formatMoney(context.balance.due)} to ${payments.payeeName}`}
              className="size-36 shrink-0 rounded-2xl border"
            />
            <dl className="min-w-0 flex-1 space-y-3 text-sm">
              <CopyField label="UPI ID" value={payments.upiId} onCopy={copy} />
              <div>
                <dt className="text-muted-foreground">Payee</dt>
                <dd className="font-semibold">{payments.payeeName}</dd>
              </div>
              <CopyField label="Amount" value={formatMoney(context.balance.due)} onCopy={copy} />
            </dl>
          </div>
        ) : (
          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">Bank</dt>
              <dd className="font-semibold">{payments.bankName}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Account name</dt>
              <dd className="font-semibold">{payments.bankAccountName}</dd>
            </div>
            <CopyField label="Amount" value={formatMoney(context.balance.due)} onCopy={copy} />
            <div>
              <dt className="text-muted-foreground">Account number</dt>
              <dd className="text-muted-foreground">Ask at the front desk (not stored in this demo)</dd>
            </div>
          </dl>
        )}
        <p className="mt-4 text-xs text-muted-foreground">
          {usesSupabase ? 'Scan with any UPI app: the amount is filled in. Check the payee name before you pay.' : 'Demo: the UPI ID is fictional, so do not pay it.'} Never pay anyone who contacts you claiming to be the gym.
        </p>
      </Card>

      <Card className="space-y-4 p-5">
        <Step number={2} title="Tell the gym you paid" />
        <Input
          label={method === 'upi' ? 'UPI transaction reference (UTR)' : 'Bank reference (UTR)'}
          required
          inputMode="text"
          autoComplete="off"
          value={reference}
          onChange={(event) => setReference(event.target.value)}
          error={errors.reference}
          hint="Found in your payment app’s transaction details, usually 12 digits."
        />
        <div>
          <p className="mb-1.5 text-sm font-medium">Screenshot (optional)</p>
          {proof ? (
            <div className="flex items-start gap-3 rounded-xl border p-3">
              <img src={proof.dataUrl} alt="Preview of your payment screenshot" className="h-40 w-auto max-w-[45%] rounded-lg border object-contain" />
              <div className="min-w-0 flex-1 text-sm">
                <p className="truncate font-medium">{proof.fileName}</p>
                <p className="text-muted-foreground">Kept only in this demo session.</p>
                <Button variant="ghost" size="sm" className="mt-2" onClick={() => setProof(null)}>
                  <Trash2 aria-hidden="true" /> Remove
                </Button>
              </div>
            </div>
          ) : (
            <label className="flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed p-4 text-sm text-muted-foreground transition-colors focus-within:ring-2 focus-within:ring-ring hover:border-primary/50 hover:text-foreground">
              <ImageUp className="size-6" aria-hidden="true" />
              <span className="font-medium">Add a screenshot</span>
              <span className="text-xs">PNG, JPG or WebP, up to 2 MB</span>
              <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={onFile} />
            </label>
          )}
          {(proofError || errors.proof) && (
            <p className="mt-1.5 text-sm text-danger" role="alert">
              {proofError ?? errors.proof}
            </p>
          )}
        </div>
        <Notice>A screenshot helps the gym find your payment, but it is not proof on its own. Your membership is marked paid only after the gym sees the money in its account.</Notice>
      </Card>

      <Button type="submit" size="lg" className="w-full" disabled={submit.isBusy}>
        {submit.isBusy ? 'Sending…' : `Submit ${formatMoney(context.balance.due)} for verification`}
      </Button>
    </form>
  )
}

function Step({ number, title }: { number: number; title: string }) {
  return (
    <h3 className="flex items-center gap-2 font-bold">
      <span className="grid size-7 place-items-center rounded-full bg-primary text-sm text-primary-foreground" aria-hidden="true">
        {number}
      </span>
      <span>
        <span className="sr-only">Step {number}: </span>
        {title}
      </span>
    </h3>
  )
}

function CopyField({ label, value, onCopy }: { label: string; value: string; onCopy: (text: string, label: string) => void }) {
  return (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="flex items-center gap-1">
        <span className="font-mono font-semibold break-all">{value}</span>
        <Button variant="ghost" size="icon" className="size-9" onClick={() => onCopy(value, label)} aria-label={`Copy ${label}`}>
          <Copy aria-hidden="true" />
        </Button>
      </dd>
    </div>
  )
}

function GatewayCheckout({ method, context, memberId, onResult }: { method: 'card' | 'wallet'; context: PaymentContext; memberId: string; onResult: (payment: Payment) => void }) {
  const [outcome, setOutcome] = useState<'success' | 'failure'>('success')
  const pay = useAction(payWithGatewaySimulation)
  return (
    <Card className="space-y-4 border-dashed border-info/50 p-5">
      <div className="flex items-start gap-3">
        <Smartphone className="mt-0.5 size-5 shrink-0 text-info" aria-hidden="true" />
        <div>
          <p className="font-bold">Demo checkout</p>
          <p className="text-sm text-muted-foreground">No payment gateway is connected. Nothing is charged and no card or wallet details are collected. Pick the outcome you want to test.</p>
        </div>
      </div>
      <fieldset className="grid gap-2 sm:grid-cols-2">
        <legend className="sr-only">Simulated outcome</legend>
        {(
          [
            ['success', 'Payment succeeds', CheckCircle2],
            ['failure', 'Card declined', XCircle],
          ] as const
        ).map(([value, label, Icon]) => (
          <label key={value} className={cn('flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border-2 p-3 text-sm font-semibold has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring', outcome === value ? 'border-primary bg-primary/5' : '')}>
            <input type="radio" name="outcome" className="sr-only" checked={outcome === value} onChange={() => setOutcome(value)} />
            <Icon className={cn('size-5', value === 'success' ? 'text-success' : 'text-danger')} aria-hidden="true" />
            {label}
          </label>
        ))}
      </fieldset>
      <Button
        size="lg"
        className="w-full"
        disabled={pay.isBusy}
        onClick={async () => {
          const result = await pay.run(memberId, context.membership.id, method, outcome)
          if (result.ok) onResult(result.value)
        }}
      >
        {pay.isBusy ? 'Processing (simulated)…' : `Pay ${formatMoney(context.balance.due)} · simulation`}
      </Button>
    </Card>
  )
}

function GatewayResult({ payment, onRetry }: { payment: Payment; onRetry: () => void }) {
  const ok = payment.status === 'paid'
  return (
    <Card className="mx-auto max-w-lg p-8 text-center motion-safe:animate-rise">
      <span className={cn('mx-auto grid size-16 place-items-center rounded-full motion-safe:animate-pop', ok ? 'bg-success/15 text-success' : 'bg-danger/15 text-danger')}>
        {ok ? <CheckCircle2 className="size-9" aria-hidden="true" /> : <XCircle className="size-9" aria-hidden="true" />}
      </span>
      <h2 className="mt-4 text-2xl font-display font-bold tracking-tight" role="status">
        {ok ? 'Payment successful' : 'Payment declined'}
      </h2>
      <p className="mt-1 text-muted-foreground">{ok ? `${formatMoney(payment.amount)} · receipt ${payment.receiptNumber}` : 'Your card was not charged.'}</p>
      <p className="mt-3 inline-flex rounded-full border border-dashed border-info/50 px-3 py-1 text-xs font-semibold text-info">Demo transaction — no money moved</p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        {ok ? (
          <>
            <ButtonLink to={`/member/payments/${payment.id}/receipt`}>View receipt</ButtonLink>
            <ButtonLink to="/member/membership" variant="secondary">
              Membership
            </ButtonLink>
          </>
        ) : (
          <>
            <Button onClick={onRetry}>Try again</Button>
            <ButtonLink to="/member/payments" variant="secondary">
              Payments
            </ButtonLink>
          </>
        )}
      </div>
    </Card>
  )
}
