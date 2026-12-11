import { paymentMethodChannel } from '@/config/business'
import { addDays, addMonths, daysBetween } from '@/lib/dates'
import { money } from '@/lib/format'
import type { IsoDate, IsoDateTime, PaymentMethod } from '@/types/common'
import type {
  Announcement,
  AttendanceRecord,
  AutomationRule,
  Expense,
  FitnessGoal,
  Gender,
  Member,
  Membership,
  MembershipPlan,
  NotificationDelivery,
  Payment,
  Trainer,
} from '@/types/gym'
import { MOCK_NOW_HOUR, MOCK_TODAY, MOCK_TZ_OFFSET } from './anchor'
import { createRandom } from './random'

/**
 * Seed data for one gym in Bengaluru, centred on 10 Dec 2026 (see lib/clock.ts).
 *
 * 13 hand-written members tell specific stories (the demo member, people about to expire,
 * a payment awaiting review...). About 90 more are generated with a seeded random
 * generator so analytics have realistic volume. Consistency is built in:
 *   - membership end dates come from the plan duration; renewals follow the previous term
 *   - every payment belongs to a membership and never exceeds what is owed
 *   - attendance only exists while a membership is valid
 *   - salary expenses equal the sum of trainer salaries
 *
 * Only `services/mock-db.ts` may import this file.
 */

const random = createRandom(20261210)
const pick = <T,>(items: readonly T[]): T => items[Math.floor(random.next() * items.length)]
const at = (date: IsoDate, hour: number, minute: number): IsoDateTime =>
  `${date}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00${MOCK_TZ_OFFSET}`
/** Seed amounts are written in rupees; mock-db re-labels them if the business currency differs. */
const inr = (amountMajor: number) => money(amountMajor, 'INR')
const SEED_CREATED = at('2025-11-01', 10, 0)

// --- Trainers ----------------------------------------------------------------

const shifts = (days: number[], start: string, end: string) => days.map((dayOfWeek) => ({ dayOfWeek, start, end }))

export const trainers: Trainer[] = [
  { id: 't01', firstName: 'Deepa', lastName: 'Krishnan', specialties: ['Strength training', 'Weight loss'], bio: 'NSCA-certified coach focused on sustainable fat loss and strength for beginners.', phone: '+91 98450 11201', email: 'deepa@emeraldgym.example', joinedOn: '2024-02-01', monthlySalary: inr(18000), schedule: shifts([1, 2, 3, 4, 5], '06:00', '12:00') },
  { id: 't02', firstName: 'Sameer', lastName: 'Khan', specialties: ['Bodybuilding', 'Nutrition coaching'], bio: 'Former state-level bodybuilder. Hypertrophy programming and meal planning.', phone: '+91 98450 11202', email: 'sameer@emeraldgym.example', joinedOn: '2024-06-15', monthlySalary: inr(16000), schedule: shifts([1, 2, 3, 4, 5, 6], '16:00', '21:00') },
  { id: 't03', firstName: 'Lakshmi', lastName: 'Rao', specialties: ['Yoga', 'Mobility'], bio: 'Yoga teacher (RYT-500). Runs the Saturday mobility class.', phone: '+91 98450 11203', email: 'lakshmi@emeraldgym.example', joinedOn: '2025-01-10', monthlySalary: inr(9000), schedule: [...shifts([2, 4], '07:00', '10:00'), ...shifts([6], '07:30', '11:00')] },
  { id: 't04', firstName: 'Nikhil', lastName: 'Joshi', specialties: ['HIIT', 'Endurance'], bio: 'Marathoner and HIIT coach. Conditioning blocks for runners and cyclists.', phone: '+91 98450 11204', email: 'nikhil@emeraldgym.example', joinedOn: '2025-08-01', monthlySalary: inr(12000), schedule: [...shifts([1, 3, 5], '17:00', '21:00'), ...shifts([0], '07:00', '11:00')] },
]

// --- Plans -------------------------------------------------------------------

export const membershipPlans: MembershipPlan[] = [
  { id: 'plan-monthly', name: 'Monthly', durationMonths: 1, price: inr(2500), discountPercent: 0, description: 'Flexible month-to-month access.', benefits: ['Gym floor access', 'Locker'], isActive: true, createdAt: SEED_CREATED },
  { id: 'plan-quarterly', name: 'Quarterly', durationMonths: 3, price: inr(6500), discountPercent: 0, description: 'Three months, save 13%.', benefits: ['Gym floor access', 'Locker', '1 trainer consultation'], isActive: true, createdAt: SEED_CREATED },
  { id: 'plan-half-yearly', name: 'Half-yearly', durationMonths: 6, price: inr(12000), discountPercent: 0, description: 'Six months, save 20%.', benefits: ['Gym floor access', 'Locker', 'Monthly trainer check-in', 'Group classes'], isActive: true, createdAt: SEED_CREATED },
  { id: 'plan-annual', name: 'Annual', durationMonths: 12, price: inr(21000), discountPercent: 0, description: 'Best value: a full year, save 30%.', benefits: ['Gym floor access', 'Locker', 'Monthly trainer check-in', 'Group classes', 'Diet plan'], isActive: true, createdAt: SEED_CREATED },
  { id: 'plan-student', name: 'Student Monthly', durationMonths: 1, price: inr(2000), discountPercent: 0, description: 'Discounted monthly plan for students with ID. Retired in October.', benefits: ['Gym floor access'], isActive: false, createdAt: SEED_CREATED },
]
const planById = new Map(membershipPlans.map((plan) => [plan.id, plan]))

// --- Members -----------------------------------------------------------------

type MemberSeed = Omit<Member, 'notes' | 'archivedAt'> & { notes?: string; archivedAt?: IsoDateTime }

const namedMembers: MemberSeed[] = [
  { id: 'm01', memberCode: 'EG-1001', firstName: 'Ananya', lastName: 'Iyer', email: 'ananya.iyer@example.com', phone: '+91 98860 20101', gender: 'female', dateOfBirth: '1996-04-18', joinedOn: '2026-03-02', goal: 'lose_weight', trainerId: 't01', emergencyContact: { name: 'Ravi Iyer', phone: '+91 98860 20199' }, notes: 'Demo member for the member portal.' },
  { id: 'm02', memberCode: 'EG-1002', firstName: 'Rohan', lastName: 'Mehta', email: 'rohan.mehta@example.com', phone: '+91 98860 20102', gender: 'male', dateOfBirth: '1991-09-03', joinedOn: '2026-01-15', goal: 'build_muscle', trainerId: 't02', emergencyContact: { name: 'Neha Mehta', phone: '+91 98860 20198' } },
  { id: 'm03', memberCode: 'EG-1003', firstName: 'Priya', lastName: 'Sharma', email: 'priya.sharma@example.com', phone: '+91 98860 20103', gender: 'female', dateOfBirth: '1999-12-22', joinedOn: '2026-09-05', goal: 'general_fitness', trainerId: null, emergencyContact: { name: 'Anil Sharma', phone: '+91 98860 20197' }, notes: 'Renewed on 5 Dec; UPI proof awaiting verification.' },
  { id: 'm04', memberCode: 'EG-1004', firstName: 'Karthik', lastName: 'Reddy', email: 'karthik.reddy@example.com', phone: '+91 98860 20104', gender: 'male', dateOfBirth: '1988-02-11', joinedOn: '2026-06-14', goal: 'build_muscle', trainerId: 't02', emergencyContact: { name: 'Swathi Reddy', phone: '+91 98860 20196' } },
  { id: 'm05', memberCode: 'EG-1005', firstName: 'Sneha', lastName: 'Kulkarni', email: 'sneha.kulkarni@example.com', phone: '+91 98860 20105', gender: 'female', dateOfBirth: '2001-07-30', joinedOn: '2026-11-15', goal: 'improve_endurance', trainerId: 't04', emergencyContact: { name: 'Mohan Kulkarni', phone: '+91 98860 20195' } },
  { id: 'm06', memberCode: 'EG-1006', firstName: 'Arjun', lastName: 'Nair', email: 'arjun.nair@example.com', phone: '+91 98860 20106', gender: 'male', dateOfBirth: '1993-05-14', joinedOn: '2025-12-20', goal: 'improve_endurance', trainerId: 't04', emergencyContact: { name: 'Divya Nair', phone: '+91 98860 20194' }, notes: 'Annual renewal booked from 20 Dec with 10% loyalty discount. Payment outstanding.' },
  { id: 'm07', memberCode: 'EG-1007', firstName: 'Fatima', lastName: 'Sheikh', email: 'fatima.sheikh@example.com', phone: '+91 98860 20107', gender: 'female', dateOfBirth: '1997-01-25', joinedOn: '2026-10-01', goal: 'general_fitness', trainerId: 't03', emergencyContact: { name: 'Imran Sheikh', phone: '+91 98860 20193' } },
  { id: 'm08', memberCode: 'EG-1008', firstName: 'Vikram', lastName: 'Singh', email: 'vikram.singh@example.com', phone: '+91 98860 20108', gender: 'male', dateOfBirth: '1985-10-08', joinedOn: '2026-07-10', goal: 'lose_weight', trainerId: null, emergencyContact: { name: 'Pooja Singh', phone: '+91 98860 20192' } },
  { id: 'm09', memberCode: 'EG-1009', firstName: 'Meera', lastName: 'Pillai', email: 'meera.pillai@example.com', phone: '+91 98860 20109', gender: 'female', dateOfBirth: '1994-03-19', joinedOn: '2026-08-22', goal: 'lose_weight', trainerId: 't01', emergencyContact: { name: 'Suresh Pillai', phone: '+91 98860 20191' } },
  { id: 'm10', memberCode: 'EG-1010', firstName: 'Aditya', lastName: 'Rao', email: 'aditya.rao@example.com', phone: '+91 98860 20110', gender: 'male', dateOfBirth: '2000-11-02', joinedOn: '2026-11-28', goal: 'build_muscle', trainerId: 't02', emergencyContact: { name: 'Geetha Rao', phone: '+91 98860 20190' } },
  { id: 'm11', memberCode: 'EG-1011', firstName: 'Kavya', lastName: 'Menon', email: 'kavya.menon@example.com', phone: '+91 98860 20111', gender: 'female', dateOfBirth: '1998-06-06', joinedOn: '2026-11-25', goal: 'general_fitness', trainerId: null, emergencyContact: { name: 'Ajay Menon', phone: '+91 98860 20189' } },
  { id: 'm12', memberCode: 'EG-1012', firstName: 'Rahul', lastName: 'Desai', email: 'rahul.desai@example.com', phone: '+91 98860 20112', gender: 'male', dateOfBirth: '1990-08-27', joinedOn: '2026-04-05', goal: 'improve_endurance', trainerId: 't03', emergencyContact: { name: 'Sonal Desai', phone: '+91 98860 20188' } },
  { id: 'm13', memberCode: 'EG-1013', firstName: 'Sanjay', lastName: 'Gupta', email: 'sanjay.gupta@example.com', phone: '+91 98860 20113', gender: 'male', dateOfBirth: '1982-12-01', joinedOn: '2026-01-04', goal: 'general_fitness', trainerId: null, emergencyContact: { name: 'Rekha Gupta', phone: '+91 98860 20187' }, notes: 'Moved to Pune in October.', archivedAt: at('2026-10-15', 11, 20) },
]

const FEMALE_NAMES = ['Aishwarya', 'Bhavana', 'Deepika', 'Divya', 'Gayathri', 'Harini', 'Ishita', 'Jyoti', 'Kirti', 'Lavanya', 'Madhuri', 'Nandini', 'Pooja', 'Radhika', 'Riya', 'Sakshi', 'Shreya', 'Tanvi', 'Vidya', 'Zara']
const MALE_NAMES = ['Abhishek', 'Akash', 'Amit', 'Anand', 'Bharath', 'Dev', 'Ganesh', 'Harsh', 'Irfan', 'Jatin', 'Kiran', 'Manoj', 'Naveen', 'Pranav', 'Rajesh', 'Sachin', 'Siddharth', 'Tarun', 'Varun', 'Yash']
const LAST_NAMES = ['Agarwal', 'Bhat', 'Chopra', 'Das', 'Fernandes', 'Ghosh', 'Hegde', 'Jain', 'Kamath', 'Kapoor', 'Malhotra', 'Mishra', 'Murthy', 'Patel', 'Prasad', 'Qureshi', 'Saxena', 'Shetty', 'Srinivasan', 'Thomas', 'Verma', 'Yadav']
const GOALS: FitnessGoal[] = ['lose_weight', 'build_muscle', 'improve_endurance', 'general_fitness']

const GENERATED_MEMBERS = 150
const generatedMembers: MemberSeed[] = Array.from({ length: GENERATED_MEMBERS }, (_, index) => {
  const gender: Gender = random.chance(0.45) ? 'female' : 'male'
  const firstName = pick(gender === 'female' ? FEMALE_NAMES : MALE_NAMES)
  const lastName = pick(LAST_NAMES)
  // Joins spread over the last year, weighted towards recent months (the gym is growing).
  const daysAgo = Math.floor(365 * random.next() ** 1.4) + 2
  const number = 1014 + index
  const handle = `${firstName}.${lastName}${number}`.toLowerCase()
  return {
    id: `g${String(index + 1).padStart(3, '0')}`,
    memberCode: `EG-${number}`,
    firstName,
    lastName,
    email: `${handle}@example.com`,
    phone: `+91 9${random.int(700000000, 999999999)}`,
    gender,
    dateOfBirth: addDays('2003-01-01', -random.int(0, 365 * 28)),
    joinedOn: addDays(MOCK_TODAY, -daysAgo),
    goal: pick(GOALS),
    trainerId: random.chance(0.4) ? pick(trainers).id : null,
    emergencyContact: { name: `${pick(gender === 'female' ? MALE_NAMES : FEMALE_NAMES)} ${lastName}`, phone: `+91 9${random.int(700000000, 999999999)}` },
  }
})

export const members: Member[] = [...namedMembers, ...generatedMembers].map((member) => ({
  ...member,
  notes: member.notes ?? '',
  archivedAt: member.archivedAt ?? null,
}))

// --- Memberships -------------------------------------------------------------

function term(id: string, memberId: string, planId: string, startDate: IsoDate, kind: Membership['kind'], discountPercent = 0): Membership {
  const plan = planById.get(planId)
  if (!plan) throw new Error(`Unknown plan ${planId}`)
  return {
    id,
    memberId,
    planId,
    startDate,
    endDate: addDays(addMonths(startDate, plan.durationMonths), -1),
    price: { amountMinor: Math.round(plan.price.amountMinor * (1 - discountPercent / 100)), currency: plan.price.currency },
    kind,
    createdAt: at(kind === 'renewal' ? addDays(startDate, -random.int(0, 3)) : startDate, 10, random.int(0, 59)),
  }
}

let membershipCounter = 0
const nextMembershipId = () => `ms${String(++membershipCounter).padStart(3, '0')}`
const chain = (memberId: string, planId: string, starts: IsoDate[], lastDiscount = 0) =>
  starts.map((start, index) => term(nextMembershipId(), memberId, planId, start, index === 0 ? 'new' : 'renewal', index === starts.length - 1 ? lastDiscount : 0))

const namedMemberships: Membership[] = [
  ...chain('m01', 'plan-quarterly', ['2026-03-02', '2026-06-02', '2026-09-02', '2026-12-02']),
  ...chain('m02', 'plan-annual', ['2026-01-15']),
  ...chain('m03', 'plan-monthly', ['2026-09-05', '2026-10-05', '2026-11-05', '2026-12-05']),
  ...chain('m04', 'plan-half-yearly', ['2026-06-14']),
  ...chain('m05', 'plan-monthly', ['2026-11-15']),
  ...chain('m06', 'plan-annual', ['2025-12-20', '2026-12-20'], 10),
  ...chain('m07', 'plan-quarterly', ['2026-10-01']),
  ...chain('m08', 'plan-monthly', ['2026-07-10', '2026-08-10']),
  ...chain('m09', 'plan-half-yearly', ['2026-08-22']),
  ...chain('m10', 'plan-quarterly', ['2026-11-28']),
  ...chain('m11', 'plan-monthly', ['2026-11-25']),
  ...chain('m12', 'plan-annual', ['2026-04-05'], 5),
  ...chain('m13', 'plan-student', ['2026-01-04', '2026-02-04', '2026-03-04']),
]

const PLAN_MIX = ['plan-monthly', 'plan-monthly', 'plan-monthly', 'plan-quarterly', 'plan-quarterly', 'plan-quarterly', 'plan-half-yearly', 'plan-half-yearly', 'plan-annual']

/** Generated members renew term after term until they churn (25% chance per renewal). */
const generatedMemberships: Membership[] = generatedMembers.flatMap((member) => {
  let planId = pick(PLAN_MIX)
  const terms: Membership[] = []
  let start = member.joinedOn
  while (start <= MOCK_TODAY) {
    const membership = term(nextMembershipId(), member.id, planId, start, terms.length === 0 ? 'new' : 'renewal')
    terms.push(membership)
    if (membership.endDate >= MOCK_TODAY || !random.chance(0.75)) break
    start = addDays(membership.endDate, 1)
    if (random.chance(0.15)) planId = pick(PLAN_MIX)
  }
  return terms
})

export const memberships: Membership[] = [...namedMemberships, ...generatedMemberships]

// --- Payments ----------------------------------------------------------------

const GENERATED_METHODS: PaymentMethod[] = ['upi', 'upi', 'upi', 'cash', 'cash', 'card', 'bank_transfer']
const NAMED_METHODS: Record<string, PaymentMethod> = { m01: 'upi', m02: 'bank_transfer', m04: 'cash', m05: 'upi', m07: 'card', m09: 'upi', m10: 'card', m11: 'cash', m12: 'bank_transfer', m08: 'cash', m13: 'upi', m06: 'upi' }

const paymentDrafts: Omit<Payment, 'id' | 'receiptNumber'>[] = []

for (const membership of memberships) {
  if (membership.startDate > MOCK_TODAY) continue // Future renewals (Arjun) are still unpaid.
  if (membership.memberId === 'm03' && membership.startDate === '2026-12-05') continue // Custom below.
  // About 4% of recent generated terms are still unpaid, so outstanding balances exist.
  if (membership.memberId.startsWith('g') && daysBetween(membership.startDate, MOCK_TODAY) < 40 && random.chance(0.12)) continue

  const method = NAMED_METHODS[membership.memberId] ?? pick(GENERATED_METHODS)
  const channel = paymentMethodChannel[method]
  const paidDate = membership.startDate > MOCK_TODAY ? MOCK_TODAY : membership.startDate
  const paidAt = at(paidDate, random.int(7, 20), random.int(0, 59))
  const reference = channel === 'cash' ? '' : channel === 'gateway' ? `pay_DEMO${random.int(100000, 999999)}` : `${random.int(100000000000, 999999999999)}`
  paymentDrafts.push({
    memberId: membership.memberId,
    membershipId: membership.id,
    amount: membership.price,
    method,
    channel,
    status: 'paid',
    createdAt: paidAt,
    paidAt,
    transactionReference: reference,
    recordedBy: channel === 'gateway' ? 'gateway' : channel === 'manual_transfer' && random.chance(0.5) ? 'member' : 'owner',
    proof: channel === 'manual_transfer' ? { fileName: `upi-${reference.slice(-6)}.png`, uploadedAt: paidAt, claimedReference: reference, isMock: true } : null,
    review: channel === 'manual_transfer' ? { decision: 'approved', reviewedAt: paidAt, settlementVerified: true, reason: '' } : null,
    isSimulation: channel === 'gateway',
    notes: '',
  })
}

// Priya's December renewal: first proof rejected (wrong amount), second awaiting review.
const priyaRenewal = memberships.find((membership) => membership.memberId === 'm03' && membership.startDate === '2026-12-05')
if (priyaRenewal) {
  paymentDrafts.push(
    {
      memberId: 'm03', membershipId: priyaRenewal.id, amount: inr(2000), method: 'upi', channel: 'manual_transfer', status: 'rejected',
      createdAt: at('2026-12-06', 9, 12), paidAt: null, transactionReference: '634190228871', recordedBy: 'member',
      proof: { fileName: 'IMG_20261206_0910.png', uploadedAt: at('2026-12-06', 9, 12), claimedReference: '634190228871', isMock: true },
      review: { decision: 'rejected', reviewedAt: at('2026-12-06', 18, 40), settlementVerified: false, reason: 'Amount is lower than the plan price and no matching credit was found in the bank statement.' },
      isSimulation: false, notes: '',
    },
    {
      memberId: 'm03', membershipId: priyaRenewal.id, amount: priyaRenewal.price, method: 'upi', channel: 'manual_transfer', status: 'under_review',
      createdAt: at('2026-12-09', 20, 5), paidAt: null, transactionReference: '634312874410', recordedBy: 'member',
      proof: { fileName: 'IMG_20261209_2004.png', uploadedAt: at('2026-12-09', 20, 5), claimedReference: '634312874410', isMock: true },
      review: null, isSimulation: false, notes: '',
    },
  )
}

// Two more fresh manual submissions so the review queue is realistic.
for (const memberId of ['g004', 'g011']) {
  const latest = memberships.filter((membership) => membership.memberId === memberId).at(-1)
  const alreadyPaid = paymentDrafts.some((payment) => payment.membershipId === latest?.id)
  if (!latest || alreadyPaid) continue
  const created = at(addDays(MOCK_TODAY, -random.int(0, 2)), random.int(8, 17), random.int(0, 59))
  const reference = `${random.int(100000000000, 999999999999)}`
  paymentDrafts.push({
    memberId, membershipId: latest.id, amount: latest.price, method: 'bank_transfer', channel: 'manual_transfer', status: 'under_review',
    createdAt: created, paidAt: null, transactionReference: reference, recordedBy: 'member',
    proof: { fileName: `NEFT-${reference.slice(-5)}.jpg`, uploadedAt: created, claimedReference: reference, isMock: true },
    review: null, isSimulation: false, notes: '',
  })
}

let receiptCounter = 0
export const payments: Payment[] = paymentDrafts
  .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  .map((draft, index) => ({
    ...draft,
    id: `pay${String(index + 1).padStart(4, '0')}`,
    receiptNumber: draft.status === 'paid' ? `EG-R-${String(++receiptCounter).padStart(5, '0')}` : null,
  }))

// --- Attendance (generated, last 90 days) ------------------------------------

const NAMED_LIKELIHOOD: Record<string, number> = { m01: 0.7, m02: 0.8, m03: 0.4, m04: 0.6, m05: 0.55, m06: 0.65, m07: 0.5, m08: 0.3, m09: 0.6, m10: 0.75, m11: 0.5, m12: 0.45, m13: 0.4 }
const ATTENDANCE_DAYS = 90

function generateAttendance(): AttendanceRecord[] {
  const records: AttendanceRecord[] = []
  const habits = new Map(
    members.map((member) => [
      member.id,
      { likelihood: NAMED_LIKELIHOOD[member.id] ?? 0.25 + random.next() * 0.5, isMorning: random.chance(0.55), usesQr: random.chance(0.35) },
    ]),
  )
  const termsByMember = new Map<string, Membership[]>()
  for (const membership of memberships) termsByMember.set(membership.memberId, [...(termsByMember.get(membership.memberId) ?? []), membership])

  for (let offset = -(ATTENDANCE_DAYS - 1); offset <= 0; offset++) {
    const date = addDays(MOCK_TODAY, offset)
    const isSunday = new Date(`${date}T00:00:00Z`).getUTCDay() === 0
    for (const member of members) {
      const habit = habits.get(member.id)
      if (!habit) continue
      const valid = termsByMember.get(member.id)?.some((membership) => membership.startDate <= date && date <= membership.endDate)
      if (!valid || (member.archivedAt && date > member.archivedAt.slice(0, 10))) continue
      if (!random.chance(habit.likelihood * (isSunday ? 0.35 : 1))) continue

      const hour = habit.isMorning ? random.int(5, 9) : random.int(16, 20)
      const minute = random.int(0, 59)
      if (offset === 0 && hour >= MOCK_NOW_HOUR) continue
      const sessionMinutes = random.int(40, 100)
      const outTotal = hour * 60 + minute + sessionMinutes
      const stillInside = offset === 0 && outTotal >= MOCK_NOW_HOUR * 60
      records.push({
        id: `att-${date}-${member.id}`,
        memberId: member.id,
        checkInAt: at(date, hour, minute),
        checkOutAt: stillInside ? null : at(date, Math.floor(outTotal / 60), outTotal % 60),
        method: habit.usesQr ? 'qr' : 'manual',
      })
    }
  }
  return records
}

export const attendance: AttendanceRecord[] = generateAttendance()

// --- Expenses (12 months) ----------------------------------------------------

const salaryTotal = trainers.reduce((sum, trainer) => sum + trainer.monthlySalary.amountMinor, 0)
const monthName = (date: IsoDate) => new Intl.DateTimeFormat('en-GB', { month: 'long', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))

function generateExpenses(): Expense[] {
  const expenses: Expense[] = []
  let counter = 0
  const add = (expense: Omit<Expense, 'id'>) => expenses.push({ id: `exp${String(++counter).padStart(3, '0')}`, ...expense })
  for (let monthsAgo = 11; monthsAgo >= 0; monthsAgo--) {
    const first = addMonths(`${MOCK_TODAY.slice(0, 7)}-01`, -monthsAgo)
    const previous = addMonths(first, -1)
    const isCurrentMonth = monthsAgo === 0
    add({ category: 'rent', description: `Premises rent — ${monthName(first)}`, amount: inr(32000), spentOn: first, method: 'bank_transfer' })
    add({ category: 'salaries', description: `Trainer salaries — ${monthName(previous)}`, amount: { amountMinor: salaryTotal, currency: trainers[0].monthlySalary.currency }, spentOn: first, method: 'bank_transfer' })
    add({ category: 'salaries', description: `Front desk & cleaning staff — ${monthName(previous)}`, amount: inr(15000), spentOn: addDays(first, 1), method: 'bank_transfer' })
    add({ category: 'utilities', description: `Electricity — ${monthName(previous)}`, amount: inr(6000 + random.int(0, 30) * 100), spentOn: addDays(first, 6), method: 'upi' })
    add({ category: 'utilities', description: `Internet & phone — ${monthName(previous)}`, amount: inr(1800), spentOn: addDays(first, 4), method: 'upi' })
    if (isCurrentMonth) continue
    if (random.chance(0.6)) add({ category: 'maintenance', description: pick(['Treadmill belt replacement', 'AC servicing', 'Cable machine repair', 'Plumbing repair', 'Mirror replacement']), amount: inr(random.int(15, 90) * 100), spentOn: addDays(first, random.int(8, 25)), method: pick(['cash', 'upi'] as PaymentMethod[]) })
    if (random.chance(0.5)) add({ category: 'marketing', description: pick(['Instagram ads', 'Flyers and standees', 'Google Ads', 'Referral rewards']), amount: inr(random.int(30, 120) * 100), spentOn: addDays(first, random.int(10, 25)), method: 'card' })
    add({ category: 'other', description: pick(['Cleaning supplies', 'Drinking water cans', 'Towels and sanitiser', 'Stationery']), amount: inr(random.int(12, 35) * 100), spentOn: addDays(first, random.int(12, 26)), method: 'cash' })
  }
  add({ category: 'equipment', description: 'Dumbbell set 2.5–25 kg', amount: inr(64000), spentOn: '2026-11-12', method: 'card' })
  add({ category: 'equipment', description: 'Two spin bikes', amount: inr(48000), spentOn: '2026-06-18', method: 'card' })
  return expenses
}

export const expenses: Expense[] = generateExpenses()

// --- Announcements -----------------------------------------------------------

export const announcements: Announcement[] = [
  { id: 'ann01', title: 'Christmas week timings', body: 'The gym will open 7 am to 7 pm from 24 to 26 December. Regular hours resume on 27 December.', audience: 'all', channels: ['in_app', 'whatsapp'], status: 'published', createdAt: at('2026-12-09', 9, 40), publishedAt: at('2026-12-09', 10, 0), isPinned: true },
  { id: 'ann02', title: 'New dumbbell rack is here', body: 'We have added a full 2.5–25 kg dumbbell set in the free-weights area.', audience: 'active_members', channels: ['in_app'], status: 'published', createdAt: at('2026-11-14', 9, 0), publishedAt: at('2026-11-14', 9, 30), isPinned: false },
  { id: 'ann03', title: 'Renew before your plan ends', body: 'Renew in the week before your plan ends to keep your locker and streak.', audience: 'expiring_members', channels: ['in_app', 'push'], status: 'published', createdAt: at('2026-12-05', 7, 45), publishedAt: at('2026-12-05', 8, 0), isPinned: false },
  { id: 'ann04', title: 'Saturday mobility class', body: 'Join Lakshmi for a 45-minute mobility session every Saturday at 8 am.', audience: 'all', channels: ['in_app'], status: 'published', createdAt: at('2026-11-28', 17, 30), publishedAt: at('2026-11-28', 18, 0), isPinned: false },
  { id: 'ann05', title: 'New Year transformation challenge', body: 'A 6-week challenge starts 5 January. Free body composition scan for everyone who signs up at the desk.', audience: 'active_members', channels: ['in_app', 'whatsapp', 'push'], status: 'draft', createdAt: at('2026-12-10', 11, 15), publishedAt: null, isPinned: false },
]

// --- Automations -------------------------------------------------------------

export const automationRules: AutomationRule[] = [
  { id: 'auto-expiry', kind: 'membership_expiry', name: 'Membership expiry reminder', isEnabled: true, offsetDays: 5, frequency: 'weekly', channels: ['in_app', 'whatsapp'], messageTemplate: 'Hi {firstName}, your {planName} plan ends on {endDate}. Renew at the desk or in the app to keep training without a break.', lastRunAt: at('2026-12-10', 8, 0) },
  { id: 'auto-overdue', kind: 'overdue_payment', name: 'Overdue payment reminder', isEnabled: true, offsetDays: 3, frequency: 'weekly', channels: ['in_app', 'whatsapp'], messageTemplate: 'Hi {firstName}, a payment of {amount} for your membership is pending. Please pay at the desk or share your UPI reference.', lastRunAt: at('2026-12-10', 8, 0) },
  { id: 'auto-welcome', kind: 'welcome', name: 'Welcome message', isEnabled: true, offsetDays: 0, frequency: 'weekly', channels: ['in_app', 'push'], messageTemplate: 'Welcome to {gymName}, {firstName}! Your {planName} plan starts today. Ask the front desk for a free orientation session.', lastRunAt: null },
  { id: 'auto-report', kind: 'periodic_report', name: 'Owner business report', isEnabled: false, offsetDays: 0, frequency: 'weekly', channels: ['in_app'], messageTemplate: 'Weekly summary: {activeMembers} active members, {revenue} revenue, {checkIns} check-ins.', lastRunAt: null },
]

export const deliveries: NotificationDelivery[] = [
  ...(['in_app', 'whatsapp'] as const).map((channel, index) => ({
    id: `dl-seed-${index + 1}`,
    source: { kind: 'announcement' as const, id: 'ann01', label: 'Christmas week timings' },
    recipientCount: members.filter((member) => !member.archivedAt && member.joinedOn <= '2026-12-09').length,
    channel,
    status: channel === 'in_app' ? ('simulated' as const) : ('not_connected' as const),
    message: 'The gym will open 7 am to 7 pm from 24 to 26 December.',
    createdAt: at('2026-12-09', 10, 0),
  })),
]
