import { paymentMethodChannel } from '@/config/business'
import { usesSupabase } from '@/config/data-source'
import { membershipBalance, type MembershipBalance } from '@/domain/payments'
import { isBlank } from '@/domain/validation'
import { nowIso, today } from '@/lib/clock'
import { getSettings } from '@/store/settings'
import type { Id, IsoDate, Money, PaymentMethod } from '@/types/common'
import type { Member, Membership, MembershipPlan, Payment, PaymentChannel, PaymentStatus } from '@/types/gym'
import { db, mutate, newId, type MockDatabase } from './mock-db'
import { perform, respond, ServiceError } from './mock-latency'
import { callRemote, signedUrls } from './remote/sync'
import { memberFullName } from './shared'

/**
 * Payments: recording, verification and receipts.
 *
 * Settlement rule: money is only "paid" when the owner has confirmed it arrived — cash
 * counted, or the credit seen in the bank / UPI app. A screenshot is never enough.
 * Gateway payments here are SIMULATIONS: no card is charged and no gateway is called.
 */

export interface PaymentRow extends Payment {
  memberName: string
  memberCode: string
  planName: string
}

export interface ListPaymentsOptions {
  memberId?: Id
  status?: PaymentStatus | 'all'
  channel?: PaymentChannel | 'all'
  /** Inclusive local dates, matched on creation date. */
  from?: IsoDate
  to?: IsoDate
  search?: string
  limit?: number
}

function toRow(payment: Payment, data: MockDatabase): PaymentRow {
  const member = data.members.find((item) => item.id === payment.memberId)
  const membership = data.memberships.find((item) => item.id === payment.membershipId)
  const plan = data.membershipPlans.find((item) => item.id === membership?.planId)
  return {
    ...payment,
    memberName: member ? memberFullName(member) : 'Unknown member',
    memberCode: member?.memberCode ?? '',
    planName: plan?.name ?? '—',
  }
}

/** Newest first. */
export function listPayments({ memberId, status = 'all', channel = 'all', from, to, search, limit }: ListPaymentsOptions = {}): Promise<PaymentRow[]> {
  const data = db()
  const query = search?.trim().toLowerCase()
  const rows = data.payments
    .filter((payment) => !memberId || payment.memberId === memberId)
    .filter((payment) => status === 'all' || payment.status === status)
    .filter((payment) => channel === 'all' || payment.channel === channel)
    .filter((payment) => !from || payment.createdAt.slice(0, 10) >= from)
    .filter((payment) => !to || payment.createdAt.slice(0, 10) <= to)
    .map((payment) => toRow(payment, data))
    .filter(
      (row) =>
        !query ||
        row.memberName.toLowerCase().includes(query) ||
        row.memberCode.toLowerCase().includes(query) ||
        row.receiptNumber?.toLowerCase().includes(query) ||
        row.transactionReference.toLowerCase().includes(query),
    )
    .sort((a, b) => (b.paidAt ?? b.createdAt).localeCompare(a.paidAt ?? a.createdAt))
  const page = limit ? rows.slice(0, limit) : rows
  return usesSupabase ? withProofImages(page) : respond(page)
}

/** Real backend: proof screenshots are private files; show them through short-lived signed URLs. */
export async function withProofImages<T extends { proof: Payment['proof'] }>(rows: T[]): Promise<T[]> {
  const paths = rows.flatMap((row) => (row.proof?.storagePath ? [row.proof.storagePath] : []))
  const urls = await signedUrls('payment-proofs', paths)
  return rows.map((row) => (row.proof?.storagePath ? { ...row, proof: { ...row.proof, imageDataUrl: urls.get(row.proof.storagePath) } } : row))
}

export function getPaymentCounts(): Promise<Record<PaymentStatus | 'all', number>> {
  const counts = { all: 0, pending: 0, under_review: 0, paid: 0, rejected: 0, failed: 0 }
  for (const payment of db().payments) {
    counts.all++
    counts[payment.status]++
  }
  return respond(counts)
}

// --- Outstanding balances -------------------------------------------------------------

export interface OutstandingRow {
  membership: Membership
  member: Pick<Member, 'id' | 'memberCode' | 'phone'> & { name: string }
  plan: MembershipPlan | null
  balance: MembershipBalance
}

/** Every term with money still owed, overdue first, then by start date. */
export function listOutstanding(): Promise<OutstandingRow[]> {
  const data = db()
  const onDate = today()
  const rows = data.memberships.flatMap((membership) => {
    const member = data.members.find((item) => item.id === membership.memberId)
    if (!member || member.archivedAt) return []
    const balance = membershipBalance(membership, data.payments, onDate)
    if (balance.due.amountMinor <= 0) return []
    return [{
      membership,
      member: { id: member.id, memberCode: member.memberCode, phone: member.phone, name: memberFullName(member) },
      plan: data.membershipPlans.find((plan) => plan.id === membership.planId) ?? null,
      balance,
    }]
  })
  return respond(rows.sort((a, b) => Number(b.balance.isOverdue) - Number(a.balance.isOverdue) || a.membership.startDate.localeCompare(b.membership.startDate)))
}

// --- Creating payments -----------------------------------------------------------------

function nextReceiptNumber(data: MockDatabase): string {
  const highest = data.payments.reduce((max, payment) => Math.max(max, Number(payment.receiptNumber?.replace(/\D/g, '') ?? 0)), 0)
  return `EG-R-${String(highest + 1).padStart(5, '0')}`
}

interface PaymentDraftInput {
  membership: Membership
  amount: Money
  method: PaymentMethod
  reference: string
  /** Owner confirms the money was received (cash counted / credit seen). */
  settlementVerified: boolean
  notes: string
}

/**
 * Builds an owner-recorded payment (used inside `mutate`). Verified -> paid with a
 * receipt. Unverified manual transfer -> under review. Cash must be verified.
 */
export function createPaymentRecord(draft: MockDatabase, input: PaymentDraftInput): Payment {
  const channel = paymentMethodChannel[input.method]
  if (channel === 'gateway') throw new ServiceError('Card and wallet payments go through the payment gateway simulation, not manual recording.')
  if (channel === 'cash' && !input.settlementVerified) throw new ServiceError('Confirm you have received the cash before recording it.')
  const createdAt = nowIso()
  const isPaid = input.settlementVerified
  return {
    id: newId('pay'),
    memberId: input.membership.memberId,
    membershipId: input.membership.id,
    amount: input.amount,
    method: input.method,
    channel,
    status: isPaid ? 'paid' : 'under_review',
    createdAt,
    paidAt: isPaid ? createdAt : null,
    receiptNumber: isPaid ? nextReceiptNumber(draft) : null,
    transactionReference: input.reference.trim(),
    recordedBy: 'owner',
    proof: null,
    review: channel === 'manual_transfer' && isPaid ? { decision: 'approved', reviewedAt: createdAt, settlementVerified: true, reason: 'Recorded by owner' } : null,
    isSimulation: false,
    notes: input.notes.trim(),
  }
}

export interface RecordPaymentInput {
  membershipId: Id
  /** Major units, as typed. */
  amountMajor: number
  method: PaymentMethod
  reference: string
  settlementVerified: boolean
  notes: string
}

export function recordPayment(input: RecordPaymentInput, toMinor: (major: number) => number): Promise<Payment> {
  const action = () => {
    const data = db()
    const membership = data.memberships.find((item) => item.id === input.membershipId)
    if (!membership) throw new ServiceError('Choose the membership this payment is for.', { membershipId: 'Choose a membership.' })
    if (!getSettings().payments.enabledMethods[input.method]) throw new ServiceError('This payment method is turned off in Settings.', { method: 'Method disabled.' })
    const balance = membershipBalance(membership, data.payments, today())
    const amountMinor = toMinor(input.amountMajor)
    if (!Number.isFinite(input.amountMajor) || amountMinor <= 0) throw new ServiceError('Enter an amount above zero.', { amount: 'Enter an amount above zero.' })
    if (amountMinor > balance.due.amountMinor) throw new ServiceError('The amount is more than what is owed for this membership.', { amount: 'More than the balance due.' })
    if (paymentMethodChannel[input.method] === 'manual_transfer' && isBlank(input.reference)) {
      throw new ServiceError('Enter the UPI / bank reference so the payment can be traced.', { reference: 'Enter the transaction reference.' })
    }
    return mutate((draft) => {
      const payment = createPaymentRecord(draft, { membership, amount: { amountMinor, currency: membership.price.currency }, method: input.method, reference: input.reference, settlementVerified: input.settlementVerified, notes: input.notes })
      draft.payments.push(payment)
      return payment
    })
  }
  if (usesSupabase) {
    // The database re-checks the balance, issues the receipt number and writes the review in one transaction.
    return callRemote(
      (sb) =>
        sb.rpc('record_payment', {
          p_membership_id: input.membershipId,
          p_amount_minor: toMinor(input.amountMajor),
          p_method: input.method,
          p_reference: input.reference.trim(),
          p_settlement_verified: input.settlementVerified,
          p_notes: input.notes.trim(),
        }),
      action,
    ).then((row: { id: Id }) => loadedPayment(row.id))
  }
  return perform(action)
}

function loadedPayment(id: Id): Payment {
  const payment = db().payments.find((item) => item.id === id)
  if (!payment) throw new ServiceError('Saved, but the payment could not be loaded. Refresh the page.')
  return payment
}

// --- Review of submitted proofs ---------------------------------------------------------

export function approvePayment(paymentId: Id, { settlementVerified, note }: { settlementVerified: boolean; note: string }): Promise<Payment> {
  const action = () => {
    if (!settlementVerified) {
      throw new ServiceError('Confirm that you checked the money actually reached your account. A screenshot alone is not proof of payment.')
    }
    return mutate((draft) => {
      const payment = draft.payments.find((item) => item.id === paymentId)
      if (!payment) throw new ServiceError('This payment no longer exists.')
      if (payment.status !== 'under_review') throw new ServiceError('Only payments waiting for review can be approved.')
      const membership = draft.memberships.find((item) => item.id === payment.membershipId)
      if (membership) {
        const due = membershipBalance(membership, draft.payments, today()).due.amountMinor
        if (payment.amount.amountMinor > due) throw new ServiceError('Approving this would collect more than is owed for the membership. Reject it instead.')
      }
      const reviewedAt = nowIso()
      payment.status = 'paid'
      payment.paidAt = reviewedAt
      payment.receiptNumber = nextReceiptNumber(draft)
      payment.review = { decision: 'approved', reviewedAt, settlementVerified: true, reason: note.trim() }
      return payment
    })
  }
  if (usesSupabase) {
    return callRemote((sb) => sb.rpc('approve_payment', { p_payment_id: paymentId, p_settlement_verified: settlementVerified, p_note: note.trim() }), action).then(
      (row: { id: Id }) => loadedPayment(row.id),
    )
  }
  return perform(action)
}

export function rejectPayment(paymentId: Id, reason: string): Promise<Payment> {
  const action = () => {
    if (isBlank(reason)) throw new ServiceError('Give a reason so the member knows what to fix.', { reason: 'Enter a reason.' })
    return mutate((draft) => {
      const payment = draft.payments.find((item) => item.id === paymentId)
      if (!payment) throw new ServiceError('This payment no longer exists.')
      if (payment.status !== 'under_review') throw new ServiceError('Only payments waiting for review can be rejected.')
      payment.status = 'rejected'
      payment.review = { decision: 'rejected', reviewedAt: nowIso(), settlementVerified: false, reason: reason.trim() }
      return payment
    })
  }
  if (usesSupabase) {
    return callRemote((sb) => sb.rpc('reject_payment', { p_payment_id: paymentId, p_reason: reason.trim() }), action).then((row: { id: Id }) => loadedPayment(row.id))
  }
  return perform(action)
}

// --- Gateway simulation -----------------------------------------------------------------

/**
 * SIMULATION of an online card / wallet payment. Nothing is charged. The outcome is
 * chosen by the person testing, so both success and failure flows can be tried.
 */
export function simulateGatewayPayment(membershipId: Id, method: 'card' | 'wallet', outcome: 'success' | 'failure'): Promise<Payment> {
  // A real gateway needs a server function and webhook; never fake a settled payment in the real database.
  if (usesSupabase) return Promise.reject(new ServiceError('Online payment is not connected yet.'))
  return perform(() => {
    const data = db()
    const membership = data.memberships.find((item) => item.id === membershipId)
    if (!membership) throw new ServiceError('Choose the membership this payment is for.')
    const due = membershipBalance(membership, data.payments, today()).due
    if (due.amountMinor <= 0) throw new ServiceError('Nothing is owed on this membership.')
    return mutate((draft) => {
      const createdAt = nowIso()
      const payment: Payment = {
        id: newId('pay'),
        memberId: membership.memberId,
        membershipId,
        amount: due,
        method,
        channel: 'gateway',
        status: outcome === 'success' ? 'paid' : 'failed',
        createdAt,
        paidAt: outcome === 'success' ? createdAt : null,
        receiptNumber: outcome === 'success' ? nextReceiptNumber(draft) : null,
        transactionReference: `sim_${crypto.randomUUID().slice(0, 12)}`,
        recordedBy: 'gateway',
        proof: null,
        review: null,
        isSimulation: true,
        notes: outcome === 'success' ? 'Simulated gateway payment — no money moved.' : 'Simulated decline: card declined by issuer.',
      }
      draft.payments.push(payment)
      return payment
    })
  }, 900)
}

// --- Receipts -------------------------------------------------------------------------

export interface ReceiptData {
  payment: PaymentRow
  member: Member | null
  membership: Membership | null
  plan: MembershipPlan | null
  balanceAfter: Money | null
}

export function getReceipt(paymentId: Id): Promise<ReceiptData | null> {
  const data = db()
  const payment = data.payments.find((item) => item.id === paymentId)
  if (!payment) return respond(null)
  const membership = data.memberships.find((item) => item.id === payment.membershipId) ?? null
  return respond({
    payment: toRow(payment, data),
    member: data.members.find((item) => item.id === payment.memberId) ?? null,
    membership,
    plan: data.membershipPlans.find((item) => item.id === membership?.planId) ?? null,
    balanceAfter: membership ? membershipBalance(membership, data.payments, today()).due : null,
  })
}

/** Memberships a payment can be recorded against: anything with a balance due. */
export function listPayableMemberships(memberId: Id): Promise<{ membership: Membership; planName: string; due: Money }[]> {
  const data = db()
  return respond(
    data.memberships
      .filter((membership) => membership.memberId === memberId)
      .map((membership) => ({
        membership,
        planName: data.membershipPlans.find((plan) => plan.id === membership.planId)?.name ?? 'Plan',
        due: membershipBalance(membership, data.payments, today()).due,
      }))
      .filter((row) => row.due.amountMinor > 0)
      .sort((a, b) => a.membership.startDate.localeCompare(b.membership.startDate)),
  )
}
