import { paymentMethodChannel } from '@/config/business'
import { daysRemaining, EXPIRING_WITHIN_DAYS, getMembershipStatus } from '@/domain/membership'
import { applyDiscount, membershipBalance, type MembershipBalance } from '@/domain/payments'
import { createErrors, isBlank, isEmail, isPhone, normalizePhone } from '@/domain/validation'
import { localDateOf, nowIso, today } from '@/lib/clock'
import { addDays, addMonths, daysBetween, monthKey } from '@/lib/dates'
import { formatDate, formatMoney } from '@/lib/format'
import { getSettings } from '@/store/settings'
import type { Id, IsoDate, IsoDateTime, Money, PaymentMethod } from '@/types/common'
import type { FitnessGoal, MemberPreferences, Membership, MembershipPlan, MembershipStatus, Payment } from '@/types/gym'
import { usesSupabase } from '@/config/data-source'
import { checkIn } from './attendance'
import { callRemote, remoteGymId, uploadPrivateFile } from './remote/sync'
import { db, dryRun, mutate, newId, type MockDatabase } from './mock-db'
import { perform, respond, ServiceError } from './mock-latency'
import { getReceipt, simulateGatewayPayment, type ReceiptData } from './payments'
import { summarizeMember, type MemberSummary } from './shared'

/**
 * Services for the member portal.
 *
 * Every function takes the signed-in member's id and only reads or changes THAT
 * member's records; anything that belongs to someone else is treated as "not found".
 * This keeps the member UI from exposing other members through normal navigation.
 * It is NOT security: the browser holds the whole mock database. Real protection comes
 * with authentication and database row-level security (backend phase).
 */

// --- Shared helpers ---------------------------------------------------------------

function requireMember(data: MockDatabase, memberId: Id) {
  const member = data.members.find((item) => item.id === memberId)
  if (!member || member.archivedAt) throw new ServiceError('Your member account was not found. Please contact the front desk.')
  return member
}

function ownedMembership(data: MockDatabase, memberId: Id, membershipId: Id): Membership {
  const membership = data.memberships.find((item) => item.id === membershipId && item.memberId === memberId)
  if (!membership) throw new ServiceError('This membership is not on your account.')
  return membership
}

export interface TermView {
  membership: Membership
  plan: MembershipPlan | null
  status: MembershipStatus
  daysRemaining: number
  totalDays: number
  balance: MembershipBalance
}

function toTermView(data: MockDatabase, membership: Membership, onDate: IsoDate): TermView {
  const payments = data.payments.filter((payment) => payment.membershipId === membership.id)
  return {
    membership,
    plan: data.membershipPlans.find((plan) => plan.id === membership.planId) ?? null,
    status: getMembershipStatus(membership, onDate),
    daysRemaining: daysRemaining(membership, onDate),
    totalDays: daysBetween(membership.startDate, membership.endDate) + 1,
    balance: membershipBalance(membership, payments, onDate),
  }
}

/** Price a member pays for a plan today (the plan's standard discount applied). */
export function effectivePrice(plan: MembershipPlan): Money {
  return applyDiscount(plan.price, plan.discountPercent)
}

// --- Alerts -------------------------------------------------------------------------

export interface MemberAlert {
  id: string
  tone: 'info' | 'warning' | 'danger'
  title: string
  body: string
  action: { label: string; to: string } | null
}

function buildAlerts(data: MockDatabase, memberId: Id): MemberAlert[] {
  const onDate = today()
  const terms = data.memberships.filter((term) => term.memberId === memberId)
  const views = terms.map((term) => toTermView(data, term, onDate))
  const current = views.find((view) => view.membership.startDate <= onDate && onDate <= view.membership.endDate) ?? null
  const upcoming = views.filter((view) => view.membership.startDate > onDate).sort((a, b) => a.membership.startDate.localeCompare(b.membership.startDate))[0] ?? null
  const alerts: MemberAlert[] = []

  if (!current && !upcoming) {
    alerts.push({
      id: 'no-membership',
      tone: 'danger',
      title: terms.length ? 'Your membership has ended' : 'No active membership',
      body: terms.length ? 'Renew to keep checking in at the gym.' : 'Choose a plan to start training.',
      action: { label: 'Choose a plan', to: '/member/membership#renew' },
    })
  } else if (current && current.status === 'expiring' && !upcoming) {
    alerts.push({
      id: `expiring-${current.membership.id}`,
      tone: 'warning',
      title: current.daysRemaining === 1 ? 'Your membership ends today' : `Your membership ends in ${current.daysRemaining} days`,
      body: `${current.plan?.name ?? 'Your plan'} is valid until ${formatDate(current.membership.endDate)}. Renew now so check-in keeps working.`,
      action: { label: 'Renew membership', to: '/member/membership#renew' },
    })
  }

  for (const view of views) {
    if (view.balance.due.amountMinor <= 0) continue
    const pendingReview = view.balance.underReview.amountMinor > 0
    if (pendingReview) {
      alerts.push({
        id: `review-${view.membership.id}`,
        tone: 'info',
        title: 'Payment being verified',
        body: `The gym is checking your ${formatMoney(view.balance.underReview)} transfer. Your receipt appears once it is confirmed.`,
        action: { label: 'View payments', to: '/member/payments' },
      })
      continue
    }
    const rejected = data.payments
      .filter((payment) => payment.membershipId === view.membership.id && payment.status === 'rejected')
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
    const isUpcoming = view.membership.startDate > onDate
    alerts.push({
      id: `due-${view.membership.id}`,
      tone: isUpcoming ? 'info' : 'danger',
      title: rejected ? 'Payment not approved' : isUpcoming ? 'Renewal awaiting payment' : 'Payment due',
      body: rejected
        ? `${rejected.review?.reason || 'The gym could not verify your transfer.'} ${formatMoney(view.balance.due)} is still due.`
        : `${formatMoney(view.balance.due)} for ${view.plan?.name ?? 'your plan'} (${formatDate(view.membership.startDate)} – ${formatDate(view.membership.endDate)}).`,
      action: { label: 'Pay now', to: `/member/payments/pay/${view.membership.id}` },
    })
  }
  return alerts
}

// --- Membership --------------------------------------------------------------------

export interface MembershipOverview {
  member: MemberSummary
  current: TermView | null
  upcoming: TermView | null
  /** Every term, newest first. */
  history: TermView[]
  /** Plans the member can buy today. */
  plans: MembershipPlan[]
  /** Where a renewal would start if bought now. */
  renewalStartDate: IsoDate
  alerts: MemberAlert[]
}

function renewalStart(terms: Membership[], onDate: IsoDate): IsoDate {
  const latestEnd = terms.reduce<IsoDate | null>((latest, term) => (!latest || term.endDate > latest ? term.endDate : latest), null)
  return latestEnd && latestEnd >= onDate ? addDays(latestEnd, 1) : onDate
}

export async function getMembershipOverview(memberId: Id): Promise<MembershipOverview> {
  const data = db()
  const member = requireMember(data, memberId)
  const onDate = today()
  const terms = data.memberships.filter((term) => term.memberId === memberId)
  const history = terms.map((term) => toTermView(data, term, onDate)).sort((a, b) => b.membership.startDate.localeCompare(a.membership.startDate))
  const current = history.find((view) => view.membership.startDate <= onDate && onDate <= view.membership.endDate) ?? null
  const upcoming = [...history].reverse().find((view) => view.membership.startDate > onDate) ?? null
  // A booked-but-unpaid renewal can still be changed, so its start date is the renewal start.
  const renewalTerms = upcoming && isChangeable(data, upcoming.membership) ? terms.filter((term) => term.id !== upcoming.membership.id) : terms
  return respond({
    member: summarizeMember(member, data),
    current,
    upcoming,
    history,
    plans: data.membershipPlans.filter((plan) => plan.isActive).sort((a, b) => a.durationMonths - b.durationMonths),
    renewalStartDate: renewalStart(renewalTerms, onDate),
    alerts: buildAlerts(data, memberId),
  })
}

/** An upcoming term with no confirmed or pending money can still be changed or cancelled. */
function isChangeable(data: MockDatabase, membership: Membership): boolean {
  return (
    membership.startDate > today() &&
    !data.payments.some((payment) => payment.membershipId === membership.id && (payment.status === 'paid' || payment.status === 'under_review' || payment.status === 'pending'))
  )
}

/**
 * Books the next term on the chosen plan, waiting for payment. If an unpaid renewal is
 * already booked, it is switched to the new plan instead of creating a second one.
 * The gym sees it as an outstanding balance until it is paid.
 */
export function requestRenewal(memberId: Id, planId: Id): Promise<Membership> {
  const action = () => {
    const data = db()
    requireMember(data, memberId)
    const plan = data.membershipPlans.find((item) => item.id === planId)
    if (!plan || !plan.isActive) throw new ServiceError('This plan is no longer available. Please choose another.')
    const onDate = today()
    const terms = data.memberships.filter((term) => term.memberId === memberId)
    const booked = terms.filter((term) => term.startDate > onDate)
    const changeable = booked.find((term) => isChangeable(data, term))
    if (booked.length && !changeable) throw new ServiceError('Your next membership is already booked and paid (or being verified).')

    return mutate((draft) => {
      const price = effectivePrice(plan)
      if (changeable) {
        const term = draft.memberships.find((item) => item.id === changeable.id)!
        term.planId = plan.id
        term.price = price
        term.endDate = addDays(addMonths(term.startDate, plan.durationMonths), -1)
        return term
      }
      const startDate = renewalStart(terms, onDate)
      const membership: Membership = {
        id: newId('ms'),
        memberId,
        planId: plan.id,
        startDate,
        endDate: addDays(addMonths(startDate, plan.durationMonths), -1),
        price,
        kind: terms.length ? 'renewal' : 'new',
        createdAt: nowIso(),
      }
      draft.memberships.push(membership)
      return membership
    })
  }
  // Real backend: the request_renewal function books (or switches) the term in one transaction.
  if (usesSupabase) return callRemote((sb) => sb.rpc('request_renewal', { p_plan_id: planId }), action).then((row: { id: Id }) => loaded(db().memberships, row.id))
  return perform(action)
}

/** A row the database just returned, from the freshly loaded data. */
function loaded<T extends { id: Id }>(rows: T[], id: Id): T {
  const row = rows.find((item) => item.id === id)
  if (!row) throw new ServiceError('Saved, but the new record could not be loaded. Refresh the page.')
  return row
}

/** Cancels a booked renewal that has not been paid. */
export function cancelRenewal(memberId: Id, membershipId: Id): Promise<void> {
  const action = () => {
    const data = db()
    const membership = ownedMembership(data, memberId, membershipId)
    if (!isChangeable(data, membership)) throw new ServiceError('Only an unpaid renewal that has not started can be cancelled. Contact the front desk for anything else.')
    mutate((draft) => {
      draft.memberships = draft.memberships.filter((item) => item.id !== membershipId)
      draft.payments = draft.payments.filter((item) => item.membershipId !== membershipId)
    })
  }
  if (usesSupabase) return callRemote((sb) => sb.rpc('cancel_renewal', { p_membership_id: membershipId }), action).then(() => undefined)
  return perform(action)
}

// --- Payments ----------------------------------------------------------------------

export interface MemberPaymentRow {
  payment: Payment
  planName: string
  term: { startDate: IsoDate; endDate: IsoDate } | null
}

export async function listMemberPayments(memberId: Id): Promise<MemberPaymentRow[]> {
  const data = db()
  requireMember(data, memberId)
  return respond(
    data.payments
      .filter((payment) => payment.memberId === memberId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((payment) => {
        const membership = data.memberships.find((item) => item.id === payment.membershipId)
        return {
          payment,
          planName: data.membershipPlans.find((plan) => plan.id === membership?.planId)?.name ?? 'Membership',
          term: membership ? { startDate: membership.startDate, endDate: membership.endDate } : null,
        }
      }),
  )
}

export interface MemberDue extends TermView {
  hasPendingReview: boolean
}

/** Terms with money still owed (including booked renewals), oldest first. */
export async function listMemberDues(memberId: Id): Promise<MemberDue[]> {
  const data = db()
  requireMember(data, memberId)
  const onDate = today()
  return respond(
    data.memberships
      .filter((term) => term.memberId === memberId)
      .map((term) => toTermView(data, term, onDate))
      .filter((view) => view.balance.due.amountMinor > 0)
      .sort((a, b) => a.membership.startDate.localeCompare(b.membership.startDate))
      .map((view) => ({ ...view, hasPendingReview: view.balance.underReview.amountMinor > 0 })),
  )
}

export interface PaymentContext extends TermView {
  hasPendingReview: boolean
  lastRejection: { reason: string; at: IsoDateTime } | null
}

/** What the pay screen needs for one of the member's terms. Null if it is not theirs. */
export async function getPaymentContext(memberId: Id, membershipId: Id): Promise<PaymentContext | null> {
  const data = db()
  const membership = data.memberships.find((item) => item.id === membershipId && item.memberId === memberId)
  if (!membership) return respond(null)
  const view = toTermView(data, membership, today())
  const rejected = data.payments
    .filter((payment) => payment.membershipId === membershipId && payment.status === 'rejected')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
  return respond({
    ...view,
    hasPendingReview: view.balance.underReview.amountMinor > 0,
    lastRejection: rejected?.review ? { reason: rejected.review.reason, at: rejected.review.reviewedAt } : null,
  })
}

export const MAX_PROOF_BYTES = 2 * 1024 * 1024
const REFERENCE_PATTERN = /^[A-Za-z0-9-]{6,35}$/

export interface ManualPaymentInput {
  membershipId: Id
  method: Extract<PaymentMethod, 'upi' | 'bank_transfer'>
  reference: string
  proof: { fileName: string; dataUrl: string } | null
}

/**
 * The member says they paid by UPI / bank transfer. This creates an UNVERIFIED payment
 * (under review). It counts as paid only after the owner confirms the money arrived.
 */
export function submitManualPayment(memberId: Id, input: ManualPaymentInput): Promise<Payment> {
  const action = () => {
    const data = db()
    requireMember(data, memberId)
    const membership = ownedMembership(data, memberId, input.membershipId)
    const settings = getSettings()
    if (paymentMethodChannel[input.method] !== 'manual_transfer' || !settings.payments.enabledMethods[input.method]) {
      throw new ServiceError('This payment method is not available. Choose another.')
    }
    const balance = membershipBalance(membership, data.payments, today())
    if (balance.due.amountMinor <= 0) throw new ServiceError('Nothing is owed on this membership.')
    if (balance.underReview.amountMinor > 0) throw new ServiceError('A payment for this membership is already being verified. Please wait for the gym to confirm it.')
    const reference = input.reference.replace(/\s/g, '')
    const check = createErrors()
    if (isBlank(reference)) check.add('reference', 'Enter the transaction reference from your UPI or bank app.')
    else if (!REFERENCE_PATTERN.test(reference)) check.add('reference', 'Use 6–35 letters or digits, as shown in your payment app.')
    if (data.payments.some((payment) => payment.transactionReference.toUpperCase() === reference.toUpperCase() && payment.status !== 'rejected')) {
      check.add('reference', 'This reference was already used for another payment.')
    }
    if (input.proof && !input.proof.dataUrl.startsWith('data:image/')) check.add('proof', 'Upload an image file.')
    if (!check.ok) throw new ServiceError('Please fix the highlighted fields.', check.errors)

    return mutate((draft) => {
      const createdAt = nowIso()
      const payment: Payment = {
        id: newId('pay'),
        memberId,
        membershipId: membership.id,
        amount: balance.due,
        method: input.method,
        channel: 'manual_transfer',
        status: 'under_review',
        createdAt,
        paidAt: null,
        receiptNumber: null,
        transactionReference: reference,
        recordedBy: 'member',
        proof: input.proof
          ? { fileName: input.proof.fileName, uploadedAt: createdAt, claimedReference: reference, isMock: false, imageDataUrl: input.proof.dataUrl }
          : null,
        review: null,
        isSimulation: false,
        notes: 'Submitted by the member from the app.',
      }
      draft.payments.push(payment)
      return payment
    })
  }
  if (usesSupabase) return submitManualPaymentRemote(memberId, input, action)
  return perform(action)
}

/** Real backend: upload the proof to private storage, then let the database record the claim. */
async function submitManualPaymentRemote(memberId: Id, input: ManualPaymentInput, validate: () => unknown): Promise<Payment> {
  dryRun(validate)
  const reference = input.reference.replace(/\s/g, '')
  let proofPath: string | null = null
  if (input.proof) {
    const extension = input.proof.dataUrl.slice('data:image/'.length).split(/[;+]/)[0] || 'jpg'
    proofPath = `${remoteGymId()}/${memberId}/${crypto.randomUUID()}.${extension}`
    await uploadPrivateFile('payment-proofs', proofPath, input.proof.dataUrl)
  }
  // shortcut: if the database refuses the claim, the uploaded image stays (the app may not
  // delete proofs, they are evidence); clean up unreferenced proofs with a scheduled job later.
  const row = await callRemote((sb) =>
    sb.rpc('submit_manual_payment', {
      p_membership_id: input.membershipId,
      p_method: input.method,
      p_reference: reference,
      p_proof_path: proofPath,
      p_proof_file_name: input.proof?.fileName ?? '',
    }),
  )
  return loaded(db().payments, (row as { id: Id }).id)
}

/** SIMULATED gateway checkout for the member's own membership. Nothing is charged. */
export async function payWithGatewaySimulation(memberId: Id, membershipId: Id, method: 'card' | 'wallet', outcome: 'success' | 'failure'): Promise<Payment> {
  if (usesSupabase) throw new ServiceError('Online payment is not connected yet. Pay by UPI or bank transfer, or at the front desk.')
  const data = db()
  requireMember(data, memberId)
  ownedMembership(data, memberId, membershipId)
  if (!getSettings().payments.enabledMethods[method]) throw new ServiceError('Online payment is turned off by the gym.')
  return simulateGatewayPayment(membershipId, method, outcome)
}

/** Receipt for one of the member's own payments; null for anyone else's. */
export async function getMemberReceipt(memberId: Id, paymentId: Id): Promise<ReceiptData | null> {
  const owner = db().payments.find((payment) => payment.id === paymentId)?.memberId
  if (owner !== memberId) return respond(null)
  return getReceipt(paymentId)
}

// --- Attendance --------------------------------------------------------------------

export interface AttendanceDay {
  date: IsoDate
  visits: number
  minutes: number
}

export interface MemberAttendance {
  month: string
  days: AttendanceDay[]
  visits: number
  previousMonthVisits: number
  averageMinutes: number | null
  /** Consecutive weeks (ending this week or last) with at least one visit. */
  weekStreak: number
  records: { id: Id; checkInAt: IsoDateTime; checkOutAt: IsoDateTime | null; method: 'manual' | 'qr'; minutes: number | null }[]
  isInside: boolean
  canCheckIn: { ok: boolean; reason: string }
  /** Earliest month with records, for the month picker. */
  firstMonth: string
  qrEnabled: boolean
}

export async function getMemberAttendance(memberId: Id, month: string): Promise<MemberAttendance> {
  const data = db()
  requireMember(data, memberId)
  const onDate = today()
  const mine = data.attendance.filter((record) => record.memberId === memberId)
  const minutesOf = (record: { checkInAt: string; checkOutAt: string | null }) =>
    record.checkOutAt ? Math.round((Date.parse(record.checkOutAt) - Date.parse(record.checkInAt)) / 60000) : null
  const inMonth = mine.filter((record) => monthKey(localDateOf(record.checkInAt)) === month).sort((a, b) => b.checkInAt.localeCompare(a.checkInAt))
  const first = `${month}-01`
  const lastDay = addDays(addMonths(first, 1), -1)
  const days: AttendanceDay[] = []
  for (let date = first; date <= lastDay; date = addDays(date, 1)) {
    const visits = inMonth.filter((record) => localDateOf(record.checkInAt) === date)
    days.push({ date, visits: visits.length, minutes: visits.reduce((sum, record) => sum + (minutesOf(record) ?? 0), 0) })
  }
  const completed = inMonth.map(minutesOf).filter((value): value is number => value !== null)
  const previous = monthKey(addMonths(first, -1))

  const visitDates = new Set(mine.map((record) => localDateOf(record.checkInAt)))
  const weekHasVisit = (end: IsoDate) => Array.from({ length: 7 }, (_, index) => addDays(end, -index)).some((date) => visitDates.has(date))
  let weekStreak = 0
  let cursor = onDate
  if (!weekHasVisit(cursor)) cursor = addDays(cursor, -7)
  while (weekHasVisit(cursor) && weekStreak < 104) {
    weekStreak += 1
    cursor = addDays(cursor, -7)
  }

  const isInside = mine.some((record) => record.checkOutAt === null && localDateOf(record.checkInAt) === onDate)
  const covering = data.memberships.some((term) => term.memberId === memberId && term.startDate <= onDate && onDate <= term.endDate)
  const settings = getSettings().checkIn
  const canCheckIn = isInside
    ? { ok: false, reason: 'You are checked in.' }
    : !covering && settings.requireActiveMembership
      ? { ok: false, reason: 'You need an active membership to check in.' }
      : { ok: true, reason: '' }

  return respond({
    month,
    days,
    visits: inMonth.length,
    previousMonthVisits: mine.filter((record) => monthKey(localDateOf(record.checkInAt)) === previous).length,
    averageMinutes: completed.length ? Math.round(completed.reduce((sum, value) => sum + value, 0) / completed.length) : null,
    weekStreak,
    records: inMonth.map((record) => ({ id: record.id, checkInAt: record.checkInAt, checkOutAt: record.checkOutAt, method: record.method, minutes: minutesOf(record) })),
    isInside,
    canCheckIn,
    firstMonth: mine.reduce((earliest, record) => {
      const key = monthKey(localDateOf(record.checkInAt))
      return key < earliest ? key : earliest
    }, monthKey(onDate)),
    qrEnabled: settings.qrEnabled,
  })
}

/** SIMULATED self check-in: stands in for scanning the gym's door QR code. */
export function selfCheckIn(memberId: Id) {
  // Real QR check-in needs a signed, expiring code verified by a server function (not built yet).
  if (usesSupabase) return Promise.reject(new ServiceError('Check in at the front desk. App check-in is not available yet.'))
  if (!getSettings().checkIn.qrEnabled) return Promise.reject(new ServiceError('QR check-in is turned off by the gym. Check in at the front desk.'))
  return checkIn(memberId, 'qr')
}

// --- Water --------------------------------------------------------------------------


// --- Inbox -------------------------------------------------------------------------

export interface InboxItem {
  id: string
  kind: 'announcement' | 'payment' | 'membership' | 'welcome'
  tone: 'info' | 'success' | 'warning' | 'danger'
  title: string
  body: string
  createdAt: IsoDateTime
  href: string | null
  isPinned: boolean
  read: boolean
}

/** Anything older than this when the demo starts counts as already read. */
const INBOX_SEEN_DAYS = 5

function buildInbox(data: MockDatabase, memberId: Id): InboxItem[] {
  const member = requireMember(data, memberId)
  const onDate = today()
  const terms = data.memberships.filter((term) => term.memberId === memberId)
  const covering = terms.find((term) => term.startDate <= onDate && onDate <= term.endDate)
  const isExpiring = covering ? getMembershipStatus(covering, onDate) === 'expiring' : false
  const items: Omit<InboxItem, 'read'>[] = []

  const prefs = notificationPreferencesOf(data, memberId)
  for (const announcement of data.announcements) {
    if (announcement.status !== 'published' || !announcement.publishedAt) continue
    if (!prefs.announcements && !announcement.isPinned) continue
    const applies = announcement.audience === 'all' || (announcement.audience === 'active_members' && covering) || (announcement.audience === 'expiring_members' && isExpiring)
    if (!applies || !announcement.channels.includes('in_app')) continue
    items.push({ id: `ann:${announcement.id}`, kind: 'announcement', tone: 'info', title: announcement.title, body: announcement.body, createdAt: announcement.publishedAt, href: null, isPinned: announcement.isPinned })
  }

  for (const payment of data.payments.filter((item) => item.memberId === memberId)) {
    const amount = formatMoney(payment.amount)
    if (payment.status === 'paid' && payment.paidAt) {
      items.push({ id: `paid:${payment.id}`, kind: 'payment', tone: 'success', title: 'Payment received', body: `${amount} confirmed${payment.isSimulation ? ' (simulated online payment)' : ''}. Receipt ${payment.receiptNumber ?? ''} is ready.`, createdAt: payment.paidAt, href: `/member/payments/${payment.id}/receipt`, isPinned: false })
    } else if (payment.status === 'rejected' && payment.review) {
      items.push({ id: `rejected:${payment.id}`, kind: 'payment', tone: 'danger', title: 'Payment not approved', body: `${amount}: ${payment.review.reason || 'the gym could not verify this transfer.'}`, createdAt: payment.review.reviewedAt, href: `/member/payments/pay/${payment.membershipId}`, isPinned: false })
    } else if (payment.status === 'under_review') {
      items.push({ id: `review:${payment.id}`, kind: 'payment', tone: 'info', title: 'Payment submitted', body: `We received your ${amount} transfer details. The gym will confirm once the money arrives.`, createdAt: payment.createdAt, href: '/member/payments', isPinned: false })
    } else if (payment.status === 'failed') {
      items.push({ id: `failed:${payment.id}`, kind: 'payment', tone: 'danger', title: 'Online payment failed', body: `${amount} was not charged (simulated). You can try again.`, createdAt: payment.createdAt, href: `/member/payments/pay/${payment.membershipId}`, isPinned: false })
    }
  }

  if (covering && isExpiring && !terms.some((term) => term.startDate > onDate)) {
    items.push({ id: `expiring:${covering.id}`, kind: 'membership', tone: 'warning', title: 'Membership ending soon', body: `Your membership ends on ${formatDate(covering.endDate)}. Renew to keep training without a break.`, createdAt: `${addDays(covering.endDate, -EXPIRING_WITHIN_DAYS)}T09:00:00+05:30`, href: '/member/membership#renew', isPinned: false })
  }
  // Messages sent by automations (real backend).
  const automationTone = { membership_expiry: 'warning', overdue_payment: 'warning', inactive_member: 'info', welcome: 'info', periodic_report: 'info' } as const
  const sent = data.memberNotifications.filter((item) => item.memberId === memberId)
  for (const item of sent) {
    items.push({ id: `notif:${item.id}`, kind: item.kind === 'overdue_payment' ? 'payment' : item.kind === 'welcome' ? 'welcome' : 'membership', tone: automationTone[item.kind], title: item.title, body: item.body, createdAt: item.createdAt, href: item.href, isPinned: false })
  }
  if (!sent.some((item) => item.kind === 'welcome')) items.push({ id: `welcome:${member.id}`, kind: 'welcome', tone: 'info', title: `Welcome to ${getSettings().profile.displayName}`, body: 'Your membership card, payments and visits are all in this app.', createdAt: `${member.joinedOn}T09:00:00+05:30`, href: '/member/card', isPinned: false })
  return items
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((item) => ({ ...item, read: (data.inboxReads[memberId] ?? []).includes(item.id) || localDateOf(item.createdAt) < addDays(onDate, -INBOX_SEEN_DAYS) }))
}

export async function getMemberInbox(memberId: Id): Promise<{ items: InboxItem[]; unread: number }> {
  const items = buildInbox(db(), memberId)
  return respond({ items, unread: items.filter((item) => !item.read).length }, 60)
}

export function markInboxRead(memberId: Id, ids: string[] | 'all'): Promise<void> {
  return perform(() => {
    const data = db()
    const toMark = ids === 'all' ? buildInbox(data, memberId).map((item) => item.id) : ids
    mutate((draft) => {
      draft.inboxReads[memberId] = [...new Set([...(draft.inboxReads[memberId] ?? []), ...toMark])]
    })
  }, 60)
}

// --- Notification preferences ---------------------------------------------------------

const DEFAULT_PREFERENCES: MemberPreferences = { membershipReminders: true, activityReminders: true, announcements: true }

function notificationPreferencesOf(data: MockDatabase, memberId: Id): MemberPreferences {
  return { ...DEFAULT_PREFERENCES, ...data.memberPreferences[memberId] }
}

export function getNotificationPreferences(memberId: Id): Promise<MemberPreferences> {
  return respond(notificationPreferencesOf(db(), memberId), 60)
}

/** In-app reminders the automations send. Payment receipts and pinned notices always show. */
export function saveNotificationPreferences(memberId: Id, preferences: MemberPreferences): Promise<MemberPreferences> {
  return perform(() => {
    requireMember(db(), memberId)
    return mutate((draft) => {
      draft.memberPreferences = { ...draft.memberPreferences, [memberId]: { ...preferences } }
      return draft.memberPreferences[memberId]
    })
  }, 60)
}

// --- Profile -----------------------------------------------------------------------

export interface MemberContactInput {
  email: string
  phone: string
  emergencyName: string
  emergencyPhone: string
  goal: FitnessGoal
}

/** Members can update how to reach them and their goal. Name and date of birth change at the desk. */
export function updateMemberContact(memberId: Id, input: MemberContactInput): Promise<void> {
  const action = () => {
    const data = db()
    requireMember(data, memberId)
    const check = createErrors()
    const email = input.email.trim().toLowerCase()
    if (!isEmail(email)) check.add('email', 'Enter a valid email address.')
    else if (data.members.some((member) => member.id !== memberId && member.email.toLowerCase() === email)) check.add('email', 'This email is already used by another account.')
    if (!isPhone(input.phone)) check.add('phone', 'Enter a valid phone number.')
    if (isBlank(input.emergencyName)) check.add('emergencyName', 'Enter an emergency contact.')
    if (!isPhone(input.emergencyPhone)) check.add('emergencyPhone', 'Enter a valid phone number.')
    else if (normalizePhone(input.emergencyPhone) === normalizePhone(input.phone)) check.add('emergencyPhone', 'Use someone else’s number.')
    if (!check.ok) throw new ServiceError('Please fix the highlighted fields.', check.errors)
    mutate((draft) => {
      const member = draft.members.find((item) => item.id === memberId)!
      member.email = email
      member.phone = input.phone.trim()
      member.emergencyContact = { name: input.emergencyName.trim(), phone: input.emergencyPhone.trim() }
      member.goal = input.goal
    })
  }
  if (usesSupabase) {
    // Members cannot write their own member row; these functions change only the allowed fields.
    return callRemote(async (sb) => {
      const contact = await sb.rpc('update_my_contact', {
        p_email: input.email.trim().toLowerCase(),
        p_phone: input.phone.trim(),
        p_emergency_name: input.emergencyName.trim(),
        p_emergency_phone: input.emergencyPhone.trim(),
      })
      return contact.error ? contact : sb.rpc('update_my_goal', { p_goal: input.goal })
    }, action).then(() => undefined)
  }
  return perform(action)
}

/** Real backend: the member's consent for their assigned trainer to read their fitness logs. */
export function setFitnessSharing(share: boolean): Promise<boolean> {
  if (!usesSupabase) return Promise.reject(new ServiceError('Trainer sharing is part of the real backend.'))
  return callRemote((sb) => sb.rpc('set_fitness_sharing', { p_share: share })).then(() => share)
}
