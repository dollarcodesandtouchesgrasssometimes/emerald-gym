import type { Id, IsoDate, IsoDateTime, Money, PaymentMethod } from './common'

/** Business-side domain model: members, plans, money, attendance, staff, communication. */

export type Gender = 'female' | 'male' | 'other' | 'undisclosed'
export type FitnessGoal = 'lose_weight' | 'build_muscle' | 'improve_endurance' | 'general_fitness'

export interface Member {
  id: Id
  /** Human-friendly number printed on the membership card, e.g. 'EG-1001'. */
  memberCode: string
  firstName: string
  lastName: string
  email: string
  phone: string
  gender: Gender
  dateOfBirth: IsoDate
  joinedOn: IsoDate
  goal: FitnessGoal
  /** Assigned personal trainer, if any. */
  trainerId: Id | null
  emergencyContact: { name: string; phone: string }
  notes: string
  /** Archived members are hidden from daily lists but keep their history. */
  archivedAt: IsoDateTime | null
  /** When the owner invited the member to the app (real backend only). */
  appInvitedAt?: IsoDateTime | null
  /** The member's consent for their trainer to read their fitness logs (real backend only). */
  shareFitnessWithTrainer?: boolean
}

export interface MembershipPlan {
  id: Id
  name: string
  durationMonths: number
  /** List price before discount. */
  price: Money
  /** Standard discount applied to new sales of this plan, 0-100. */
  discountPercent: number
  description: string
  benefits: string[]
  /** Inactive plans keep existing memberships valid but cannot be sold. */
  isActive: boolean
  createdAt: IsoDateTime
}

/** Derived from dates, never stored, so it can never be out of date. */
export type MembershipStatus = 'active' | 'expiring' | 'expired' | 'upcoming'

export interface Membership {
  id: Id
  memberId: Id
  planId: Id
  startDate: IsoDate
  /** Last valid day (inclusive). */
  endDate: IsoDate
  /** Agreed price for this term, after any discount. What the member owes. */
  price: Money
  /** 'new' for a first membership, 'renewal' when it follows another term. */
  kind: 'new' | 'renewal'
  createdAt: IsoDateTime
}

/**
 * How money reaches the gym:
 *  - cash: handed over at the desk
 *  - manual_transfer: UPI / QR / bank transfer, verified by the owner against a proof
 *  - gateway: online card / wallet payment (simulated until a gateway is integrated)
 */
export type PaymentChannel = 'cash' | 'manual_transfer' | 'gateway'

/**
 * A payment transaction against a membership.
 *  - pending: gateway payment still processing
 *  - under_review: proof submitted, waiting for the owner to verify the money arrived
 *  - paid: money confirmed received
 *  - rejected: proof rejected; the amount is still owed
 *  - failed: gateway payment failed; the amount is still owed
 */
export type PaymentStatus = 'pending' | 'under_review' | 'paid' | 'rejected' | 'failed'

export interface PaymentProof {
  fileName: string
  uploadedAt: IsoDateTime
  /** Transaction reference the payer typed (UPI ref, bank UTR). Not verified. */
  claimedReference: string
  /** Seed proofs are drawn by the app (true); member uploads in the demo are real images kept in memory (false). */
  isMock: boolean
  /**
   * Preview of an image the member picked, as a data URL. Demo only: it lives in the
   * in-memory mock database and disappears on reload. Real uploads need file storage.
   */
  imageDataUrl?: string
  /** Private storage path of the uploaded image (real backend only). */
  storagePath?: string | null
}

export interface PaymentReview {
  decision: 'approved' | 'rejected'
  reviewedAt: IsoDateTime
  /** Owner ticked "I verified the money in the account / cash drawer". Required to approve. */
  settlementVerified: boolean
  reason: string
}

export interface Payment {
  id: Id
  memberId: Id
  membershipId: Id
  amount: Money
  method: PaymentMethod
  channel: PaymentChannel
  status: PaymentStatus
  /** When it was created (recorded, submitted or started). */
  createdAt: IsoDateTime
  /** When the money was confirmed. Null until paid. */
  paidAt: IsoDateTime | null
  /** Receipt number, assigned once paid. */
  receiptNumber: string | null
  /** Bank / UPI / gateway reference, if any. */
  transactionReference: string
  recordedBy: 'owner' | 'member' | 'gateway'
  proof: PaymentProof | null
  review: PaymentReview | null
  /** True for gateway payments made in demo mode. */
  isSimulation: boolean
  notes: string
}

export type CheckInMethod = 'manual' | 'qr'

export interface AttendanceRecord {
  id: Id
  memberId: Id
  checkInAt: IsoDateTime
  checkOutAt: IsoDateTime | null
  method: CheckInMethod
}

export interface TrainerShift {
  /** 0 = Sunday ... 6 = Saturday. */
  dayOfWeek: number
  /** 'HH:MM' 24-hour, gym local time. */
  start: string
  end: string
}

export interface Trainer {
  id: Id
  firstName: string
  lastName: string
  specialties: string[]
  bio: string
  phone: string
  email: string
  joinedOn: IsoDate
  monthlySalary: Money
  schedule: TrainerShift[]
  /** True when the signed-in user may not see pay (members); monthlySalary is then a placeholder. */
  salaryHidden?: boolean
}

export type ExpenseCategory = 'rent' | 'salaries' | 'utilities' | 'equipment' | 'maintenance' | 'marketing' | 'other'

export interface Expense {
  id: Id
  category: ExpenseCategory
  description: string
  amount: Money
  spentOn: IsoDate
  method: PaymentMethod
}

export type AnnouncementAudience = 'all' | 'active_members' | 'expiring_members' | 'trainers'
export type NotificationChannel = 'in_app' | 'push' | 'whatsapp'

export interface Announcement {
  id: Id
  title: string
  body: string
  audience: AnnouncementAudience
  channels: NotificationChannel[]
  status: 'draft' | 'published'
  createdAt: IsoDateTime
  publishedAt: IsoDateTime | null
  isPinned: boolean
}

export type AutomationKind = 'membership_expiry' | 'overdue_payment' | 'inactive_member' | 'welcome' | 'periodic_report'

export interface AutomationRule {
  id: Id
  kind: AutomationKind
  name: string
  isEnabled: boolean
  /** Expiry: days before end date. Overdue: days after due. Inactive: days without a visit. Ignored for welcome/report. */
  offsetDays: number
  /** Periodic report frequency. */
  frequency: 'daily' | 'weekly' | 'monthly'
  channels: NotificationChannel[]
  /** Message with placeholders such as {firstName}, {planName}, {endDate}, {amount}. */
  messageTemplate: string
  lastRunAt: IsoDateTime | null
}

/**
 * One send of a message on one channel to a group of recipients. While no messaging
 * backend exists every delivery is simulated: in-app messages are "simulated", channels
 * without an integration are "not_connected", and channels switched off are "disabled".
 */
export interface NotificationDelivery {
  id: Id
  source: { kind: 'announcement' | 'automation'; id: Id; label: string }
  /** How many people the message was addressed to (the owner counts as one for reports). */
  recipientCount: number
  channel: NotificationChannel
  status: 'simulated' | 'not_connected' | 'disabled'
  message: string
  createdAt: IsoDateTime
}

/** An in-app message an automation sent to one member (real backend: member_notifications). */
export interface MemberNotification {
  id: Id
  memberId: Id
  kind: AutomationKind
  title: string
  body: string
  href: string | null
  createdAt: IsoDateTime
}

/** What a member wants to be reminded about. Missing means "yes" for every option. */
export interface MemberPreferences {
  membershipReminders: boolean
  activityReminders: boolean
  announcements: boolean
}
